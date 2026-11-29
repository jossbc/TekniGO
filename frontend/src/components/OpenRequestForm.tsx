import { useEffect, useMemo, useState } from "react";
import type { User } from "firebase/auth";
import { Link } from "react-router-dom";
import { Calculator, CheckCircle2, Eye, Info, Lock, MapPin, ShieldAlert } from "lucide-react";
import { Button } from "./ui";
import { api, errorMessage } from "../lib/api";
import { formatLempiras, formatUnitLabel } from "../lib/clientRequests";
import { PaymentMethodSelector } from "./PaymentMethodSelector";
import {
  fetchCoverageZonesCatalog,
  fetchSpecialtiesForOpenRequest,
  fetchSuggestedRangeForSpecialty,
  publishOpenRequestApi,
  type PublishedOpenRequestResponse,
  type SpecialtyOption,
  type SuggestedRangeResponse,
  type SuggestedRangeUnitItem,
  type TechnicianCoverageZoneItem,
} from "../lib/openRequests";
import {
  getHondurasDepartamentos,
  getMunicipiosByDepartamento,
  getSectorsForMunicipio,
} from "../data/hondurasSectors";

type HiringEligibility = {
  puede_contratar: boolean;
  identidad_verificada: boolean;
  correo_verificado: boolean;
  telefono_verificado: boolean;
  motivos: string[];
};

export default function OpenRequestForm({
  user,
  initialSpecialties,
  initialEligibility,
  onPublished,
}: {
  user: User;
  initialSpecialties?: SpecialtyOption[];
  initialEligibility?: HiringEligibility | null;
  onPublished?: (created: PublishedOpenRequestResponse) => void;
}) {
  const [specialties, setSpecialties] = useState<SpecialtyOption[]>(initialSpecialties || []);
  const [eligibility, setEligibility] = useState<HiringEligibility | null>(
    initialEligibility !== undefined ? initialEligibility : null,
  );
  const [loadingInit, setLoadingInit] = useState(
    initialSpecialties === undefined || initialEligibility === undefined,
  );

  const [especialidadId, setEspecialidadId] = useState(initialSpecialties?.[0]?.id || "");
  const [descripcion, setDescripcion] = useState("");
  const [municipio, setMunicipio] = useState("");
  const [sectorPreset, setSectorPreset] = useState("");
  const [direccionExacta, setDireccionExacta] = useState("");
  const [fechaHora, setFechaHora] = useState("");
  const [metodoPago, setMetodoPago] = useState<"efectivo" | "tarjeta">("efectivo");
  const [presupuesto, setPresupuesto] = useState("");

  const [suggestedRange, setSuggestedRange] = useState<SuggestedRangeResponse | null>(null);
  const [loadingRange, setLoadingRange] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [created, setCreated] = useState<PublishedOpenRequestResponse | null>(null);

  const [departamento, setDepartamento] = useState("");
  const [customSector, setCustomSector] = useState("");
  const [coverageCatalog, setCoverageCatalog] = useState<TechnicianCoverageZoneItem[]>([]);
  const [selectedEstimatorUnit, setSelectedEstimatorUnit] = useState("");
  const [estimatorQuantity, setEstimatorQuantity] = useState("1");

  const sector = (sectorPreset === "__OTRO__" ? customSector : sectorPreset).trim();

  useEffect(() => {
    if (initialSpecialties !== undefined && initialEligibility !== undefined) return;
    let active = true;
    setLoadingInit(true);
    Promise.all([
      initialSpecialties !== undefined
        ? Promise.resolve(initialSpecialties)
        : fetchSpecialtiesForOpenRequest(user),
      initialEligibility !== undefined
        ? Promise.resolve(initialEligibility)
        : api<HiringEligibility>("/users/me/hiring-eligibility", user).catch(() => null),
    ])
      .then(([loadedSpecialties, loadedEligibility]) => {
        if (!active) return;
        setSpecialties(loadedSpecialties);
        if (!especialidadId && loadedSpecialties.length > 0) {
          setEspecialidadId(loadedSpecialties[0].id);
        }
        setEligibility(loadedEligibility);
      })
      .catch((err) => {
        if (active) setError(errorMessage(err));
      })
      .finally(() => {
        if (active) setLoadingInit(false);
      });
    return () => {
      active = false;
    };
  }, [user, initialSpecialties, initialEligibility]);

  const availableRangeUnits = useMemo<SuggestedRangeUnitItem[]>(() => {
    if (!suggestedRange?.tiene_referencia) return [];
    if (suggestedRange.unidades && suggestedRange.unidades.length > 0) {
      return suggestedRange.unidades;
    }
    if (
      suggestedRange.unidad_cobro &&
      suggestedRange.tarifa_promedio !== null &&
      suggestedRange.rango_sugerido_min !== null &&
      suggestedRange.rango_sugerido_max !== null
    ) {
      return [
        {
          unidad_cobro: suggestedRange.unidad_cobro,
          tarifa_promedio: suggestedRange.tarifa_promedio,
          tarifa_minima: suggestedRange.tarifa_minima,
          tarifa_maxima: suggestedRange.tarifa_maxima,
          rango_sugerido_min: suggestedRange.rango_sugerido_min,
          rango_sugerido_max: suggestedRange.rango_sugerido_max,
          cantidad_servicios: suggestedRange.servicios_comparables,
          origen_tarifa: suggestedRange.origen_tarifa,
        },
      ];
    }
    return [];
  }, [suggestedRange]);

  const activeRangeUnit = useMemo<SuggestedRangeUnitItem | null>(() => {
    if (availableRangeUnits.length === 0) return null;
    return (
      availableRangeUnits.find((item) => item.unidad_cobro === selectedEstimatorUnit) ||
      availableRangeUnits[0]
    );
  }, [availableRangeUnits, selectedEstimatorUnit]);

  const isMultipliableUnit =
    activeRangeUnit?.unidad_cobro === "POR_HORA" || activeRangeUnit?.unidad_cobro === "POR_DIA";

  const parsedEstimatorQty = useMemo(() => {
    if (!isMultipliableUnit) return 1;
    const raw = Number(estimatorQuantity);
    if (!Number.isFinite(raw) || raw <= 0) return 1;
    return Math.min(raw, 365);
  }, [isMultipliableUnit, estimatorQuantity]);

  const estimatedTotal = useMemo(() => {
    if (!activeRangeUnit) return null;
    const factor = parsedEstimatorQty;
    const round2 = (n: number) => Math.round(n * 100) / 100;
    return {
      min: round2(activeRangeUnit.rango_sugerido_min * factor),
      avg: round2(activeRangeUnit.tarifa_promedio * factor),
      max: round2(activeRangeUnit.rango_sugerido_max * factor),
    };
  }, [activeRangeUnit, parsedEstimatorQty]);

  useEffect(() => {
    let active = true;
    if (!especialidadId) {
      setSuggestedRange(null);
      setSelectedEstimatorUnit("");
      setEstimatorQuantity("1");
      fetchCoverageZonesCatalog(user).then((zones) => {
        if (active) setCoverageCatalog(zones);
      });
      return;
    }
    setLoadingRange(true);
    Promise.all([
      fetchSuggestedRangeForSpecialty(user, especialidadId),
      fetchCoverageZonesCatalog(user, { especialidad_id: especialidadId }),
    ])
      .then(([range, zones]) => {
        if (!active) return;
        setSuggestedRange(range);
        setSelectedEstimatorUnit(range?.unidades?.[0]?.unidad_cobro || range?.unidad_cobro || "");
        setEstimatorQuantity("1");
        setCoverageCatalog(zones);
      })
      .finally(() => {
        if (active) setLoadingRange(false);
      });
    return () => {
      active = false;
    };
  }, [user, especialidadId]);

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    if (submitting) return;
    setError("");

    if (!especialidadId) {
      setError("Selecciona la especialidad requerida para tu solicitud.");
      return;
    }
    if (descripcion.trim().length < 10) {
      setError("Describe el trabajo con al menos 10 caracteres.");
      return;
    }
    if (!municipio.trim() || !sector.trim()) {
      setError("Completa el municipio y el sector de ubicación general.");
      return;
    }
    if (direccionExacta.trim().length < 5) {
      setError("Ingresa la dirección exacta privada con al menos 5 caracteres.");
      return;
    }
    if (!fechaHora) {
      setError("Selecciona la fecha y hora futura en que necesitas el servicio.");
      return;
    }
    const parsedDate = new Date(fechaHora);
    if (Number.isNaN(parsedDate.getTime()) || parsedDate.getTime() <= Date.now()) {
      setError("La fecha y hora programadas deben ser futuras.");
      return;
    }
    const numericAmount = Number(presupuesto);
    if (!presupuesto || Number.isNaN(numericAmount) || numericAmount <= 0) {
      setError("Ingresa un monto ofrecido mayor que cero.");
      return;
    }

    setSubmitting(true);
    try {
      const response = await publishOpenRequestApi(user, {
        especialidad_id: especialidadId,
        descripcion: descripcion.trim(),
        municipio: municipio.trim(),
        sector: sector.trim(),
        direccion_exacta: direccionExacta.trim(),
        fecha_hora: parsedDate.toISOString(),
        metodo_pago: metodoPago,
        presupuesto: numericAmount,
      });
      setCreated(response);
      onPublished?.(response);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setSubmitting(false);
    }
  }

  function resetFormForAnother() {
    setCreated(null);
    setDescripcion("");
    setDireccionExacta("");
    setFechaHora("");
    setPresupuesto("");
    setError("");
  }

  if (loadingInit) {
    return <p role="status">Comprobando requisitos y catálogo de especialidades…</p>;
  }

  if (created) {
    return (
      <section className="account-card open-request-confirmation" role="status" aria-live="polite">
        <div className="open-request-confirmation-head">
          <span className="step-icon">
            <CheckCircle2 size={24} />
          </span>
          <div>
            <span className="request-modality-badge request-modality-abierta">Modalidad Abierta</span>{" "}
            <span className="request-status-badge request-status-aceptada">{created.estado}</span>
            <h2>Solicitud abierta publicada correctamente</h2>
          </div>
        </div>

        <p>
          Tu oferta quedó registrada en estado <strong>Publicada</strong> y sin técnico adjudicado. Los técnicos
          verificados y disponibles de la especialidad y zona compatibles ya pueden ver el municipio y sector para
          enviarte propuestas.
        </p>

        <dl className="open-request-confirmation-details">
          <div>
            <dt>Especialidad</dt>
            <dd>{created.especialidad?.nombre || "Seleccionada"}</dd>
          </div>
          <div>
            <dt>Ubicación visible a postulantes</dt>
            <dd>
              {created.municipio}, {created.sector}
            </dd>
          </div>
          <div>
            <dt>Fecha y hora programada</dt>
            <dd>
              {created.fecha_hora
                ? new Date(created.fecha_hora).toLocaleString("es-HN", {
                    dateStyle: "medium",
                    timeStyle: "short",
                  })
                : "Registrada"}
            </dd>
          </div>
          <div>
            <dt>Presupuesto ofrecido</dt>
            <dd>{formatLempiras(created.presupuesto)}</dd>
          </div>
        </dl>

        <div className="logout-row" style={{ marginTop: 20, gap: 12, flexWrap: "wrap" }}>
          <Link className="button" to={`/mis-solicitudes/${encodeURIComponent(created.id)}`}>
            Ver seguimiento de esta solicitud
          </Link>
          <Button type="button" className="button-outline" onClick={resetFormForAnother}>
            Publicar otra solicitud abierta
          </Button>
        </div>
      </section>
    );
  }

  return (
    <section className="account-card open-request-form-card">
      {eligibility && !eligibility.puede_contratar && (
        <div className="alert open-request-eligibility-alert" role="alert">
          <ShieldAlert size={20} />
          <div>
            <strong>Debes completar tu verificación antes de publicar una solicitud abierta:</strong>
            <ul>
              {eligibility.motivos.map((motivo, idx) => (
                <li key={idx}>{motivo}</li>
              ))}
            </ul>
            <Link to="/cliente">Ir a mi cuenta para completar la verificación</Link>
          </div>
        </div>
      )}

      {error && (
        <div className="alert" role="alert">
          {error}
        </div>
      )}

      <form className="open-request-form" onSubmit={handleSubmit} noValidate>
        {/* Bloque 1: Especialidad y descripción del trabajo */}
        <fieldset className="open-request-fieldset">
          <legend>1. Qué trabajo necesitas</legend>

          <div className="field">
            <label htmlFor="open-req-specialty">Especialidad requerida</label>
            <select
              id="open-req-specialty"
              required
              value={especialidadId}
              onChange={(event) => setEspecialidadId(event.target.value)}
            >
              <option value="">Selecciona una especialidad</option>
              {specialties.map((spec) => (
                <option key={spec.id} value={spec.id}>
                  {spec.nombre}
                </option>
              ))}
            </select>
          </div>

          <div className="field">
            <label htmlFor="open-req-description">Descripción detallada del trabajo</label>
            <textarea
              id="open-req-description"
              required
              rows={4}
              value={descripcion}
              onChange={(event) => setDescripcion(event.target.value)}
              placeholder="Explica qué necesitas reparar o instalar, materiales disponibles y cualquier detalle importante..."
            />
          </div>
        </fieldset>

        {/* Bloque 2 (ST-02 / CA-03): Ubicación parcial visible a técnicos elegibles */}
        <fieldset className="open-request-fieldset open-request-location-public">
          <legend>
            <Eye size={16} aria-hidden="true" /> 2. Ubicación general (visible para técnicos elegibles)
          </legend>
          <p className="open-request-privacy-note">
            <MapPin size={15} aria-hidden="true" />
            <span>
              Selecciona tu departamento, municipio y sector usando el mismo catálogo de zonas de cobertura de los técnicos. Los postulantes verán <strong>únicamente el municipio y el sector</strong> antes de adjudicar.
            </span>
          </p>

          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fit, minmax(210px, 1fr))",
              gap: "14px",
            }}
          >
            <div className="field">
              <label htmlFor="open-req-departamento">Departamento</label>
              <select
                id="open-req-departamento"
                required
                value={departamento}
                onChange={(event) => {
                  setDepartamento(event.target.value);
                  setMunicipio("");
                  setSectorPreset("");
                  setCustomSector("");
                }}
              >
                <option value="">Selecciona un departamento</option>
                {getHondurasDepartamentos().map((depto) => (
                  <option key={depto} value={depto}>
                    {depto}
                  </option>
                ))}
              </select>
            </div>

            <div className="field">
              <label htmlFor="open-req-municipio">Municipio</label>
              <select
                id="open-req-municipio"
                required
                disabled={!departamento}
                value={municipio}
                onChange={(event) => {
                  setMunicipio(event.target.value);
                  setSectorPreset("");
                  setCustomSector("");
                }}
              >
                <option value="">
                  {departamento ? "Selecciona un municipio" : "Primero elige un departamento"}
                </option>
                {getMunicipiosByDepartamento(departamento).map((mun) => (
                  <option key={mun} value={mun}>
                    {mun}
                  </option>
                ))}
              </select>
            </div>

            <div className="field">
              <label htmlFor="open-req-sector">Sector o colonia</label>
              <select
                id="open-req-sector"
                required
                disabled={!municipio}
                value={sectorPreset}
                onChange={(event) => setSectorPreset(event.target.value)}
              >
                <option value="">
                  {municipio ? "Selecciona un sector o colonia" : "Primero elige un municipio"}
                </option>
                {getSectorsForMunicipio(municipio, coverageCatalog).map((item) => (
                  <option key={item.sector} value={item.sector}>
                    {item.sector}
                    {item.hasTechnicianCoverage ? " (Con cobertura de técnicos)" : ""}
                  </option>
                ))}
                <option value="__OTRO__">Otro (escribir sector manualmente)...</option>
              </select>

              {sectorPreset === "__OTRO__" && (
                <input
                  id="open-req-sector-custom"
                  type="text"
                  required
                  value={customSector}
                  onChange={(event) => {
                    const sinNumero = event.target.value.replace(/^\d+/, "");
                    const capitalizado = sinNumero
                      ? sinNumero.charAt(0).toUpperCase() + sinNumero.slice(1)
                      : "";
                    setCustomSector(capitalizado);
                  }}
                  placeholder="Escribe el nombre del sector o colonia..."
                  style={{ marginTop: 8 }}
                />
              )}
            </div>
          </div>
        </fieldset>

        {/* Bloque 3 (ST-02 / CA-01 / CA-03): Dirección exacta privada separada */}
        <fieldset className="open-request-fieldset open-request-location-private">
          <legend>
            <Lock size={16} aria-hidden="true" /> 3. Dirección exacta privada (oculta hasta adjudicar)
          </legend>
          <p className="open-request-privacy-note open-request-privacy-note-locked">
            <Lock size={15} aria-hidden="true" />
            <span>
              <strong>Dato privado:</strong> ningún técnico postulante tendrá acceso a tu dirección exacta ni a tu teléfono mientras la solicitud esté publicada. Solo se compartirá con el técnico que tú selecciones.
            </span>
          </p>

          <div className="field">
            <label htmlFor="open-req-direccion-privada">Dirección exacta y referencias de llegada</label>
            <textarea
              id="open-req-direccion-privada"
              required
              rows={2}
              value={direccionExacta}
              onChange={(event) => setDireccionExacta(event.target.value)}
              placeholder="Bloque, número de casa, color de portón o punto de referencia exacto..."
            />
          </div>
        </fieldset>

        {/* Bloque 4: Fecha futura, método de pago, rango sugerido y monto ofrecido */}
        <fieldset className="open-request-fieldset">
          <legend>4. Programación y presupuesto ofrecido</legend>

          <div className="open-request-two-cols">
            <div className="field">
              <label htmlFor="open-req-fecha">Fecha y hora requerida</label>
              <input
                id="open-req-fecha"
                type="datetime-local"
                required
                value={fechaHora}
                onChange={(event) => setFechaHora(event.target.value)}
              />
            </div>

            <div className="field">
              <label htmlFor="open-req-metodo-pago">Método de pago</label>
              <PaymentMethodSelector
                value={metodoPago}
                onChange={setMetodoPago}
                montoBase={presupuesto ? Number(presupuesto) : null}
                showSummary={Boolean(presupuesto)}
                disabled={submitting}
                idPrefix="open-req-metodo-pago"
              />
            </div>
          </div>

          {/* CA-05 y CA-06: Referencia de rango sugerido y estimador rápido que no sustituye el monto del cliente */}
          {especialidadId && (
            <div
              className="open-request-suggested-range"
              role="status"
              aria-live="polite"
              style={{
                background: "#f8fafc",
                border: "1px solid #cbd5e1",
                borderRadius: 12,
                padding: "0.95rem 1.05rem",
                margin: "0.75rem 0 1rem",
                display: "flex",
                gap: "0.75rem",
                alignItems: "flex-start",
              }}
            >
              <Info size={18} aria-hidden="true" style={{ color: "var(--blue)", flexShrink: 0, marginTop: 2 }} />
              <div style={{ flex: 1, minWidth: 0 }}>
                <strong style={{ display: "block", marginBottom: 4, color: "var(--navy)" }}>
                  Referencia de tarifas y estimador aproximado
                </strong>
                {loadingRange ? (
                  <p style={{ margin: 0, fontSize: "0.9rem", color: "var(--muted)" }}>
                    Consultando tarifas promedio de servicios activos en esta especialidad…
                  </p>
                ) : suggestedRange && suggestedRange.tiene_referencia && activeRangeUnit && estimatedTotal ? (
                  <div style={{ display: "flex", flexDirection: "column", gap: "0.7rem" }}>
                    <p style={{ margin: 0, fontSize: "0.88rem", color: "var(--muted)" }}>
                      Referencia calculada por especialidad y unidad de cobro ({suggestedRange.regla_calculo || "Tarifa promedio ± 15%"}). El monto final siempre lo defines tú.
                    </p>

                    {/* Desglose por cada unidad disponible */}
                    <div
                      style={{
                        display: "grid",
                        gridTemplateColumns: "repeat(auto-fit, minmax(175px, 1fr))",
                        gap: "0.55rem",
                      }}
                    >
                      {availableRangeUnits.map((unitItem) => {
                        const isSelected = unitItem.unidad_cobro === activeRangeUnit.unidad_cobro;
                        const originLabel =
                          unitItem.origen_tarifa === "CONFIGURADA"
                            ? "Tarifa configurada"
                            : `${unitItem.cantidad_servicios} ${unitItem.cantidad_servicios === 1 ? "servicio activo" : "servicios activos"}`;
                        return (
                          <button
                            key={unitItem.unidad_cobro}
                            type="button"
                            onClick={() => {
                              setSelectedEstimatorUnit(unitItem.unidad_cobro);
                              setEstimatorQuantity("1");
                            }}
                            style={{
                              textAlign: "left",
                              padding: "0.65rem 0.75rem",
                              borderRadius: 10,
                              cursor: "pointer",
                              border: isSelected ? "2px solid #2563eb" : "1px solid #cbd5e1",
                              background: isSelected ? "#eff6ff" : "#ffffff",
                              color: "var(--navy)",
                              display: "flex",
                              flexDirection: "column",
                              gap: 2,
                            }}
                          >
                            <span
                              style={{
                                fontSize: "0.78rem",
                                fontWeight: 700,
                                textTransform: "capitalize",
                                color: isSelected ? "#1d4ed8" : "#475569",
                              }}
                            >
                              {formatUnitLabel(unitItem.unidad_cobro)}
                            </span>
                            <strong style={{ fontSize: "0.94rem" }}>
                              {formatLempiras(unitItem.rango_sugerido_min)} – {formatLempiras(unitItem.rango_sugerido_max)}
                            </strong>
                            <span style={{ fontSize: "0.76rem", color: "var(--muted)" }}>
                              Prom. {formatLempiras(unitItem.tarifa_promedio)} · {originLabel}
                            </span>
                          </button>
                        );
                      })}
                    </div>

                    {/* Estimador rápido opcional */}
                    <div
                      style={{
                        background: "#ffffff",
                        border: "1px solid #e2e8f0",
                        borderRadius: 10,
                        padding: "0.75rem 0.85rem",
                        display: "flex",
                        flexDirection: "column",
                        gap: "0.6rem",
                      }}
                    >
                      <div
                        style={{
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "space-between",
                          flexWrap: "wrap",
                          gap: "0.65rem",
                        }}
                      >
                        <div style={{ display: "inline-flex", alignItems: "center", gap: 6, fontSize: "0.86rem", fontWeight: 700 }}>
                          <Calculator size={15} aria-hidden="true" color="var(--blue)" />
                          <span>
                            Estimado {formatUnitLabel(activeRangeUnit.unidad_cobro)}
                            {isMultipliableUnit && parsedEstimatorQty !== 1
                              ? ` (× ${parsedEstimatorQty} ${activeRangeUnit.unidad_cobro === "POR_HORA" ? "horas" : "días"})`
                              : ""}
                          </span>
                        </div>

                        {isMultipliableUnit && (
                          <label
                            htmlFor="open-req-estimator-qty"
                            style={{
                              display: "inline-flex",
                              alignItems: "center",
                              gap: 6,
                              fontSize: "0.82rem",
                              fontWeight: 600,
                              color: "#334155",
                            }}
                          >
                            <span>
                              {activeRangeUnit.unidad_cobro === "POR_HORA" ? "Horas estimadas:" : "Días estimados:"}
                            </span>
                            <input
                              id="open-req-estimator-qty"
                              type="number"
                              min={activeRangeUnit.unidad_cobro === "POR_HORA" ? "0.5" : "1"}
                              max="365"
                              step={activeRangeUnit.unidad_cobro === "POR_HORA" ? "0.5" : "1"}
                              value={estimatorQuantity}
                              onChange={(event) => setEstimatorQuantity(event.target.value)}
                              style={{
                                width: 76,
                                padding: "4px 8px",
                                borderRadius: 6,
                                border: "1px solid #cbd5e1",
                                fontSize: "0.86rem",
                                fontWeight: 600,
                              }}
                            />
                          </label>
                        )}
                      </div>

                      <div
                        style={{
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "space-between",
                          flexWrap: "wrap",
                          gap: "0.6rem",
                        }}
                      >
                        <div style={{ fontSize: "0.9rem" }}>
                          Rango sugerido:{" "}
                          <strong style={{ color: "var(--navy)" }}>
                            {formatLempiras(estimatedTotal.min)} – {formatLempiras(estimatedTotal.max)}
                          </strong>{" "}
                          <span style={{ color: "var(--muted)", fontSize: "0.84rem" }}>
                            (promedio {formatLempiras(estimatedTotal.avg)})
                          </span>
                        </div>

                        <div style={{ display: "flex", flexWrap: "wrap", gap: "0.4rem" }}>
                          <button
                            type="button"
                            onClick={() => setPresupuesto(estimatedTotal.avg.toFixed(2))}
                            style={{
                              padding: "5px 10px",
                              borderRadius: 8,
                              border: "1px solid #2563eb",
                              background: "#2563eb",
                              color: "#ffffff",
                              fontSize: "0.8rem",
                              fontWeight: 600,
                              cursor: "pointer",
                            }}
                          >
                            Usar aproximado ({formatLempiras(estimatedTotal.avg)})
                          </button>
                          <button
                            type="button"
                            onClick={() => setPresupuesto(estimatedTotal.min.toFixed(2))}
                            style={{
                              padding: "5px 9px",
                              borderRadius: 8,
                              border: "1px solid #cbd5e1",
                              background: "#f8fafc",
                              color: "#334155",
                              fontSize: "0.78rem",
                              fontWeight: 600,
                              cursor: "pointer",
                            }}
                          >
                            Mín. {formatLempiras(estimatedTotal.min)}
                          </button>
                          <button
                            type="button"
                            onClick={() => setPresupuesto(estimatedTotal.max.toFixed(2))}
                            style={{
                              padding: "5px 9px",
                              borderRadius: 8,
                              border: "1px solid #cbd5e1",
                              background: "#f8fafc",
                              color: "#334155",
                              fontSize: "0.78rem",
                              fontWeight: 600,
                              cursor: "pointer",
                            }}
                          >
                            Máx. {formatLempiras(estimatedTotal.max)}
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>
                ) : (
                  <p style={{ margin: 0, fontSize: "0.88rem", color: "var(--muted)" }}>
                    {suggestedRange?.mensaje ||
                      "Aún no hay suficientes tarifas comparables registradas en esta especialidad (servicios activos de técnicos o tarifas sugeridas por administración) para mostrar un rango. Puedes definir libremente el monto que deseas ofrecer."}
                  </p>
                )}
              </div>
            </div>
          )}

          <div className="field">
            <label htmlFor="open-req-presupuesto">Monto ofrecido (Lempiras)</label>
            <input
              id="open-req-presupuesto"
              type="number"
              min="1"
              step="0.01"
              required
              value={presupuesto}
              onChange={(event) => setPresupuesto(event.target.value)}
              placeholder="Ej. 850.00"
            />
          </div>
        </fieldset>

        <div className="open-request-actions">
          <Button
            type="submit"
            disabled={submitting || Boolean(eligibility && !eligibility.puede_contratar)}
          >
            {submitting ? "Publicando solicitud…" : "Publicar solicitud abierta"}
          </Button>
        </div>
      </form>
    </section>
  );
}
