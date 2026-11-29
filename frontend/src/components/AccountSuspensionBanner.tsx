import { useEffect, useState } from "react";
import type { User } from "firebase/auth";
import { ShieldBan, Clock3 } from "lucide-react";
import { api } from "../lib/api";
import {
  SUSPENSION_CAUSE_LABELS,
  formatModerationDate,
  type AccountOperationalState,
} from "../lib/adminSuspensions";

export default function AccountSuspensionBanner({ user }: { user: User }) {
  const [restrictions, setRestrictions] = useState<AccountOperationalState | null>(null);

  useEffect(() => {
    let active = true;
    api<AccountOperationalState>("/users/me/account-restrictions", user)
      .then((data) => {
        if (active) setRestrictions(data);
      })
      .catch(() => {
        /* silencioso para no bloquear la carga de cuenta */
      });
    return () => {
      active = false;
    };
  }, [user]);

  if (!restrictions?.suspendido_por_conducta || !restrictions.suspension_activa) {
    return null;
  }

  const susp = restrictions.suspension_activa;
  const isDefinitive = susp.tipo === "DEFINITIVA";
  const causeLabel = SUSPENSION_CAUSE_LABELS[susp.causa] || susp.causa;

  return (
    <section
      role="alert"
      aria-label={isDefinitive ? "Cuenta suspendida definitivamente" : "Cuenta suspendida temporalmente"}
      style={{
        background: isDefinitive ? "#7f1d1d" : "#fef2f2",
        color: isDefinitive ? "#ffffff" : "#991b1b",
        border: isDefinitive ? "2px solid #450a0a" : "2px solid #fca5a5",
        borderRadius: "14px",
        padding: isDefinitive ? "20px 22px" : "16px 18px",
        boxShadow: isDefinitive ? "0 10px 24px -8px rgba(127, 29, 29, 0.45)" : "none",
        display: "flex",
        flexDirection: "column",
        gap: "10px",
      }}
    >
      <div style={{ display: "flex", alignItems: "center", gap: "10px", flexWrap: "wrap" }}>
        <ShieldBan size={isDefinitive ? 26 : 22} aria-hidden="true" />
        <h2 style={{ margin: 0, fontSize: isDefinitive ? "1.2rem" : "1.05rem", color: "inherit" }}>
          {isDefinitive
            ? "Tu cuenta ha sido suspendida de manera definitiva"
            : "Tu cuenta se encuentra suspendida temporalmente"}
        </h2>
      </div>

      <p style={{ margin: 0, fontSize: "0.94rem", lineHeight: 1.5, opacity: isDefinitive ? 0.96 : 1 }}>
        {isDefinitive
          ? "Por decisión administrativa, el acceso operativo de esta cuenta fue revocado de forma permanente. No puedes crear contrataciones, aceptar trabajos, postular a licitaciones ni modificar roles."
          : "Mientras la suspensión siga vigente no podrás crear contrataciones, aceptar trabajos ni postular a licitaciones."}
      </p>

      <div
        style={{
          background: isDefinitive ? "rgba(255, 255, 255, 0.12)" : "#ffffff",
          border: isDefinitive ? "1px solid rgba(255, 255, 255, 0.22)" : "1px solid #fecaca",
          borderRadius: "10px",
          padding: "10px 14px",
          fontSize: "0.86rem",
          display: "flex",
          flexDirection: "column",
          gap: "4px",
        }}
      >
        <div>
          <strong>Causa:</strong> {causeLabel}
        </div>
        <div>
          <strong>Motivo administrativo:</strong> {susp.motivo}
        </div>
        {!isDefinitive && susp.vence_en && (
          <div style={{ display: "flex", alignItems: "center", gap: "6px", marginTop: "2px" }}>
            <Clock3 size={14} aria-hidden="true" />
            <span>
              <strong>Vigencia hasta (Tegucigalpa):</strong> {formatModerationDate(susp.vence_en)}
            </span>
          </div>
        )}
      </div>
    </section>
  );
}