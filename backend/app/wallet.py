"""Consultas financieras y registro del efectivo recibido fuera de la plataforma."""
from decimal import Decimal
from typing import Annotated
import uuid

from fastapi import APIRouter, Depends, HTTPException, Query, Response
from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session

from app.database import get_db
from app.financial_settlement import calculate_payment_split, record_ledger_entry_once, to_money
from app.identity_documents import _require_admin
from app.models import (
    CommissionSettlementAudit, DirectRequest, FinancialLedgerEntry, OpenRequest, OperationalSettings,
    PayoutLedgerEntry, TechnicianProfile, User, UserRole, format_tegucigalpa_iso,
)
from app.payment_lifecycle_bridge import retained_digital_balance_for_technician
from app.payouts import available_balance, reserved_balance
from app.security import get_current_user
from app.service_reception import _canonical_state, _find_locked_request
from app.settlements import outstanding_debt

router = APIRouter(tags=["Billetera y cobros en efectivo"])
REQUEST_MODELS = {"DIRECTA": DirectRequest, "ABIERTA": OpenRequest}


def _account(db: Session, uid: str, *, lock: bool = False) -> User:
    query = select(User).where(User.firebase_uid == uid)
    if lock:
        query = query.with_for_update().execution_options(populate_existing=True)
    account = db.scalar(query)
    if account is None:
        raise HTTPException(403, "Se requiere una cuenta de TekniGO.")
    return account


def _closure_split(record) -> dict | None:
    tracking = record.seguimiento_recepcion or {}
    event = tracking.get("evento_cierre") or {}
    effect = tracking.get("efecto_financiero") or {}
    if effect.get("reparto_medios"):
        return effect["reparto_medios"]
    if event.get("tasa_comision") is not None:
        return calculate_payment_split(record, commission_rate=Decimal(str(event["tasa_comision"]))).to_dict()
    return None


def _cash_key(modalidad: str, request_id: str) -> str:
    return f"COBRO-EFECTIVO:{modalidad}:{request_id}"


def _cash_view(
    request_id: str, modalidad: str, split: dict, movement: FinancialLedgerEntry | None,
    cliente_nombre: str | None,
) -> dict:
    cash_total = to_money(split["cobrado_efectivo"])
    cash_adjustment = min(cash_total, max(to_money(split["monto_ajuste"]), Decimal("0.00")))
    return {
        "solicitud_id": request_id,
        "cliente_nombre": cliente_nombre,
        "modalidad": modalidad,
        "efectivo": split["cobrado_efectivo"],
        "digital": split["cobrado_digital"],
        "comision": split["monto_comision"],
        "efectivo_base": str(cash_total - cash_adjustment),
        "efectivo_ajuste": str(cash_adjustment),
        "registrado_en": format_tegucigalpa_iso(movement.creado_en) if movement else None,
    }


def register_cash_collection(db: Session, uid: str, request_id: str) -> dict:
    modalidad, record = _find_locked_request(db, _request_uuid(request_id))
    user = _account(db, uid, lock=True)
    if not any(role.rol == "TECNICO" for role in user.roles) or record.tecnico_id not in {uid, str(user.id)}:
        raise HTTPException(403, "Solo el técnico seleccionado puede registrar este cobro.")
    if _canonical_state(record.estado) != "COMPLETADA":
        raise HTTPException(409, "Solo puedes registrar el cobro de un servicio completado.")
    split = _closure_split(record)
    if split is None or to_money(split["cobrado_efectivo"]) <= 0:
        raise HTTPException(409, "El servicio no tiene un componente en efectivo registrado al cierre.")

    movement, repeated = record_ledger_entry_once(
        db,
        clave_idempotencia=_cash_key(modalidad, str(record.id)),
        modalidad=modalidad,
        solicitud_id=str(record.id),
        tipo_movimiento="COBRO_EFECTIVO",
        monto_base=Decimal(split["monto_base"]),
        monto_ajuste=Decimal(split["monto_ajuste"]),
        monto_total=Decimal(split["cobrado_efectivo"]),
        tasa_comision=Decimal(split["tasa_comision"]),
        monto_comision=Decimal(split["monto_comision"]),
        metodo_pago="efectivo",
        referencia_pasarela=None,
        detalle={
            **split, "tecnico_id": uid, "custodiado_por_plataforma": False,
            "saldo_disponible_resultante": str(available_balance(db, user)),
        },
    )
    client_name = db.scalar(select(User.nombre_completo).where(User.firebase_uid == record.cliente_id))
    result = _cash_view(str(record.id), modalidad, split, movement, client_name)
    db.commit()
    return {**result, "reintento_idempotente": repeated}


def cash_history(db: Session, user: User) -> list[dict]:
    services = []
    identities = (user.firebase_uid, str(user.id))
    for modalidad, model in REQUEST_MODELS.items():
        records = db.execute(select(model, User.nombre_completo).outerjoin(
            User, User.firebase_uid == model.cliente_id,
        ).where(
            model.tecnico_id.in_(identities), func.upper(func.trim(model.estado)) == "COMPLETADA",
            model.seguimiento_recepcion.is_not(None),
        ))
        for record, client_name in records:
            split = _closure_split(record)
            if split and to_money(split["cobrado_efectivo"]) > 0:
                services.append((modalidad, str(record.id), split, client_name))
    keys = [_cash_key(mode, request_id) for mode, request_id, _, _ in services]
    movements = {movement.clave_idempotencia: movement for movement in db.scalars(
        select(FinancialLedgerEntry).where(FinancialLedgerEntry.clave_idempotencia.in_(keys))
    )} if keys else {}
    return sorted(
        [_cash_view(request_id, mode, split, movements.get(_cash_key(mode, request_id)), client_name)
         for mode, request_id, split, client_name in services],
        key=lambda item: item["registrado_en"] or "",
        reverse=True,
    )


def _ledger_client_names(db: Session, entries: list[FinancialLedgerEntry]) -> dict[tuple[str, str], str]:
    names = {}
    for mode, model in REQUEST_MODELS.items():
        request_ids = {entry.solicitud_id for entry in entries if entry.modalidad == mode}
        if request_ids:
            for request_id, client_name in db.execute(
                select(model.id, User.nombre_completo)
                .join(User, User.firebase_uid == model.cliente_id)
                .where(model.id.in_(request_ids))
            ):
                names[mode, str(request_id)] = client_name
    return names


@router.get("/users/me/cash-collections")
def my_cash_collections(response: Response, claims=Depends(get_current_user), db: Session = Depends(get_db)):
    response.headers["Cache-Control"] = "no-store, private"
    user = _account(db, claims["uid"])
    if not any(role.rol == "TECNICO" for role in user.roles):
        raise HTTPException(403, "Se requiere el rol técnico.")
    return {"cobros": cash_history(db, user)}


@router.get("/admin/technicians/{technician_id}/cash-collections")
def admin_cash_collections(technician_id: str, response: Response, claims=Depends(get_current_user), db: Session = Depends(get_db)):
    response.headers["Cache-Control"] = "no-store, private"
    admin = _account(db, claims["uid"])
    if not any(role.rol == "ADMIN" for role in admin.roles):
        raise HTTPException(403, "Se requiere el rol administrador.")
    return {"cobros": cash_history(db, _account(db, technician_id))}


@router.get("/admin/cash-collections")
def recent_admin_cash_collections(response: Response, claims=Depends(get_current_user), db: Session = Depends(get_db)):
    response.headers["Cache-Control"] = "no-store, private"
    admin = _account(db, claims["uid"])
    if not any(role.rol == "ADMIN" for role in admin.roles):
        raise HTTPException(403, "Se requiere el rol administrador.")
    movements = list(db.scalars(select(FinancialLedgerEntry).where(
        FinancialLedgerEntry.tipo_movimiento == "COBRO_EFECTIVO",
    ).order_by(FinancialLedgerEntry.creado_en.desc(), FinancialLedgerEntry.id.desc()).limit(100)))
    names = _ledger_client_names(db, movements)
    return {"cobros": [{
        **_cash_view(movement.solicitud_id, movement.modalidad, movement.detalle, movement,
                     names.get((movement.modalidad, movement.solicitud_id))),
        "tecnico_uid": movement.detalle["tecnico_id"],
    } for movement in movements]}


@router.post("/users/me/cash-collections/{request_id}")
def confirm_cash_collection(request_id: str, response: Response, claims=Depends(get_current_user), db: Session = Depends(get_db)):
    response.headers["Cache-Control"] = "no-store, private"
    return register_cash_collection(db, claims["uid"], request_id)


def _request_uuid(value: str) -> str:
    try:
        return str(uuid.UUID(value))
    except ValueError:
        raise HTTPException(404, "No se encontró la solicitud.") from None


def wallet_summary(db: Session, user: User) -> dict:
    return {
        "saldo_disponible": str(available_balance(db, user)),
        "saldo_retenido_servicios": str(retained_digital_balance_for_technician(db, user)),
        "comisiones_pendientes": str(outstanding_debt(db, user)),
    }


def wallet_overview(db: Session, user: User, *, include_movements: bool = True) -> dict:
    profile = db.get(TechnicianProfile, user.id)
    settings = db.get(OperationalSettings, 1)
    collections = cash_history(db, user)
    return {
        **wallet_summary(db, user),
        "saldo_reservado": str(reserved_balance(db, user)),
        "efectivo_recibido": str(sum((Decimal(row["efectivo"]) for row in collections if row["registrado_en"]), Decimal("0.00"))),
        "restriccion_financiera": bool(profile and profile.restriccion_financiera),
        "servicios_efectivo_sin_liquidar": int(profile.servicios_efectivo_sin_liquidar or 0) if profile else 0,
        "limite_deuda": str(settings.limite_deuda) if settings and settings.limite_deuda is not None else None,
        "limite_sin_liquidar": settings.limite_sin_liquidar if settings else 5,
        "movimientos": wallet_movements(db, user) if include_movements else [],
    }


def wallet_movements(db: Session, user: User) -> list[dict]:
    rows = []
    entries = list(db.scalars(select(FinancialLedgerEntry).where(
        FinancialLedgerEntry.tipo_movimiento.in_(("CIERRE_SERVICIO", "COBRO_EFECTIVO")),
        FinancialLedgerEntry.detalle["tecnico_id"].as_string().in_((user.firebase_uid, str(user.id))),
    )))
    names = _ledger_client_names(db, entries)
    for entry in entries:
        closed = entry.tipo_movimiento == "CIERRE_SERVICIO"
        rows.append({
            "id": entry.id,
            "fecha": format_tegucigalpa_iso(entry.creado_en),
            "servicio": entry.solicitud_id,
            "cliente_nombre": names.get((entry.modalidad, entry.solicitud_id)),
            "concepto": "Cierre de servicio" if closed else "Efectivo recibido fuera de la plataforma",
            "debito": entry.detalle.get("compensacion_saldo_disponible", "0.00") if closed else "0.00",
            "credito": entry.detalle["credito_digital_tecnico"] if closed else "0.00",
            "saldo": entry.detalle.get("saldo_disponible_resultante"),
            "deuda_generada": entry.detalle.get("deuda_generada", "0.00") if closed else "0.00",
            "deuda_liquidada": "0.00",
            "deuda_resultante": None,
        })
    for entry in db.scalars(select(PayoutLedgerEntry).where(PayoutLedgerEntry.tecnico_id == user.id)):
        reserve = entry.tipo_movimiento == "RESERVA_DESEMBOLSO"
        released = entry.tipo_movimiento == "LIBERACION_RESERVA"
        rows.append({
            "id": str(entry.id),
            "fecha": format_tegucigalpa_iso(entry.creado_en),
            "servicio": None,
            "concepto": {
                "RESERVA_DESEMBOLSO": "Reserva para retiro", "DEBITO_DESEMBOLSO": "Retiro pagado",
                "LIBERACION_RESERVA": "Liberación de reserva",
            }[entry.tipo_movimiento],
            "debito": str(entry.importe) if reserve else "0.00",
            "credito": str(entry.importe) if released else "0.00",
            "saldo": str(entry.saldo_libre_resultante),
            "deuda_generada": "0.00",
            "deuda_liquidada": "0.00",
            "deuda_resultante": None,
        })
    for entry in db.scalars(select(CommissionSettlementAudit).where(
        CommissionSettlementAudit.tecnico_id == user.id, CommissionSettlementAudit.importe_aplicado > 0,
    )):
        rows.append({
            "id": str(entry.id), "fecha": format_tegucigalpa_iso(entry.creado_en), "servicio": None,
            "concepto": "Liquidación de comisiones", "debito": "0.00", "credito": "0.00", "saldo": None,
            "deuda_generada": "0.00", "deuda_liquidada": str(entry.importe_aplicado),
            "deuda_resultante": str(entry.deuda_posterior),
        })
    return sorted(rows, key=lambda row: (row["fecha"] or "", row["id"]), reverse=True)


@router.get("/users/me/wallet")
def my_wallet(
    response: Response, claims=Depends(get_current_user), db: Session = Depends(get_db),
    include_movements: bool = True,
):
    response.headers["Cache-Control"] = "no-store, private"
    user = _account(db, claims["uid"])
    if not any(role.rol == "TECNICO" for role in user.roles):
        raise HTTPException(403, "Se requiere el rol técnico.")
    return wallet_overview(db, user, include_movements=include_movements)


@router.get("/users/me/wallet/summary")
def my_wallet_summary(response: Response, claims=Depends(get_current_user), db: Session = Depends(get_db)):
    response.headers["Cache-Control"] = "no-store, private"
    user = _account(db, claims["uid"])
    if not any(role.rol == "TECNICO" for role in user.roles):
        raise HTTPException(403, "Se requiere el rol técnico.")
    return wallet_summary(db, user)


@router.get("/admin/technicians/{technician_uid}/wallet")
def admin_wallet(technician_uid: str, response: Response, claims=Depends(get_current_user), db: Session = Depends(get_db)):
    response.headers["Cache-Control"] = "no-store, private"
    _require_admin(claims, db)
    technician = _account(db, technician_uid)
    return {"titular": technician.nombre_completo, **wallet_overview(db, technician)}


@router.get("/admin/wallet/technicians")
def find_wallet_technicians(
    response: Response,
    q: Annotated[str, Query(min_length=2, max_length=150)],
    claims=Depends(get_current_user),
    db: Session = Depends(get_db),
):
    _require_admin(claims, db)
    response.headers["Cache-Control"] = "no-store, private"
    term = " ".join(q.split()).lower()
    if len(term) < 2:
        raise HTTPException(422, "Escribe al menos dos caracteres para buscar.")
    rows = db.execute(
        select(User.firebase_uid, User.nombre_completo)
        .join(UserRole, UserRole.usuario_id == User.id)
        .where(UserRole.rol == "TECNICO", or_(
            func.lower(User.nombre_completo).contains(term, autoescape=True),
            func.lower(User.firebase_uid) == term,
        ))
        .order_by(User.nombre_completo, User.firebase_uid)
        .limit(20)
    )
    return [{"uid": uid, "nombre": name} for uid, name in rows]


@router.get("/users/me/service-receipts/{request_id}")
def service_receipt(request_id: str, response: Response, claims=Depends(get_current_user), db: Session = Depends(get_db)):
    response.headers["Cache-Control"] = "no-store, private"
    request_id = _request_uuid(request_id)
    user = _account(db, claims["uid"])
    identities = {user.firebase_uid, str(user.id)}
    for modalidad, model in REQUEST_MODELS.items():
        record = db.get(model, request_id)
        if record is None:
            continue
        if not identities.intersection((record.cliente_id, record.tecnico_id)) and not any(
            role.rol == "ADMIN" for role in user.roles
        ):
            break
        split = _closure_split(record)
        if _canonical_state(record.estado) != "COMPLETADA" or split is None:
            break
        return {
            "solicitud_id": request_id,
            "modalidad": modalidad,
            "fecha_cierre": (record.seguimiento_recepcion or {}).get("fecha_cierre"),
            "referencia_pasarela_base": getattr(record, "referencia_pasarela", None),
            "referencia_pasarela_ajuste": getattr(record, "referencia_pasarela_ajuste", None),
            **{field: split[field] for field in (
                "moneda", "monto_base", "monto_ajuste", "monto_total", "metodo_pago_base",
                "metodo_pago_ajuste", "cobrado_digital", "cobrado_efectivo", "tasa_comision",
                "monto_comision", "monto_neto_tecnico",
            )},
        }
    raise HTTPException(404, "No se encontró el comprobante de este servicio.")
