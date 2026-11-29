import { useEffect, useState } from "react";
import type { User } from "firebase/auth";
import { AlertTriangle, CheckCircle2, ShieldAlert } from "lucide-react";
import { api } from "../lib/api";

interface MyFaultsSummary {
  umbral_reincidencia: number;
  total_faltas_no_justificadas: number;
  total_faltas_excluidas_justificadas: number;
  faltas_ciclo_actual?: number;
  suspensiones_previas?: number;
  alerta_tercera_reincidencia_activa: boolean;
  alerta_ciclo_actual_activa?: boolean;
}

export default function MyFaultsBanner({ user }: { user: User }) {
  const [summary, setSummary] = useState<MyFaultsSummary | null>(null);

  useEffect(() => {
    let active = true;
    api<MyFaultsSummary>("/users/me/faults", user)
      .then((data) => {
        if (active) setSummary(data);
      })
      .catch(() => {
        /* silencioso para no interrumpir el panel principal */
      });
    return () => {
      active = false;
    };
  }, [user]);

  if (!summary) return null;

  const threshold = summary.umbral_reincidencia || 3;
  const prevSuspensions = summary.suspensiones_previas ?? 0;
  const count = summary.faltas_ciclo_actual ?? summary.total_faltas_no_justificadas;
  const historicalTotal = summary.total_faltas_no_justificadas;
  const reached =
    summary.alerta_ciclo_actual_activa ?? (summary.alerta_tercera_reincidencia_activa || count >= threshold);
  const isWarning = !reached && (count > 0 || prevSuspensions > 0);

  const palette = reached
    ? { bg: "#fef2f2", border: "#fecaca", text: "#991b1b", pillBg: "#dc2626", pillText: "#fff" }
    : isWarning
      ? { bg: "#fffbeb", border: "#fde68a", text: "#92400e", pillBg: "#d97706", pillText: "#fff" }
      : { bg: "#f0fdf4", border: "#bbf7d0", text: "#166534", pillBg: "#16a34a", pillText: "#fff" };

  return (
    <section
      aria-label="Resumen de incumplimientos"
      role={reached ? "alert" : "status"}
      style={{
        background: palette.bg,
        border: `1px solid ${palette.border}`,
        borderRadius: "12px",
        padding: "14px 16px",
        color: palette.text,
        display: "flex",
        flexDirection: "column",
        gap: "6px",
      }}
    >
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "10px", flexWrap: "wrap" }}>
        <div style={{ display: "flex", alignItems: "center", gap: "8px", fontWeight: 700, fontSize: "14px" }}>
          {reached ? (
            <ShieldAlert size={18} />
          ) : isWarning ? (
            <AlertTriangle size={18} />
          ) : (
            <CheckCircle2 size={18} />
          )}
          <span>Historial de incumplimientos</span>
        </div>
        <span
          style={{
            background: palette.pillBg,
            color: palette.pillText,
            padding: "3px 10px",
            borderRadius: "999px",
            fontSize: "12px",
            fontWeight: 700,
          }}
        >
          {count} / {threshold} {prevSuspensions > 0 ? "en ciclo actual" : "faltas acumuladas"}
        </span>
      </div>

      {reached ? (
        <p style={{ margin: 0, fontSize: "13px", lineHeight: 1.45 }}>
          <strong>Notificación de reincidencia:</strong> alcanzaste el límite de {threshold} incumplimientos no justificados
          {prevSuspensions > 0
            ? " tras una suspensión previa. Tu cuenta pasó a revisión administrativa para evaluación de posible suspensión definitiva."
            : ". Tu cuenta fue enviada a revisión administrativa (no se aplica suspensión automática)."}
        </p>
      ) : count > 0 ? (
        <p style={{ margin: 0, fontSize: "13px", lineHeight: 1.45 }}>
          Llevas {count} de {threshold} faltas computables{prevSuspensions > 0 ? " desde tu última suspensión" : ""}. Al acumular {threshold}{" "}
          incumplimientos no justificados se generará una notificación y revisión administrativa
          {prevSuspensions > 0 ? " (con riesgo de suspensión definitiva)." : "."}
        </p>
      ) : prevSuspensions > 0 ? (
        <p style={{ margin: 0, fontSize: "13px", lineHeight: 1.45 }}>
          No registras faltas nuevas en el ciclo actual. Mantén un buen historial: una nueva reincidencia podrá derivar en suspensión definitiva.
        </p>
      ) : (
        <p style={{ margin: 0, fontSize: "13px", lineHeight: 1.45 }}>
          No registras incumplimientos no justificados. Mantén un buen historial para evitar restricciones operativas.
        </p>
      )}

      {prevSuspensions > 0 && (
        <small style={{ fontSize: "12px", opacity: 0.92 }}>
          Sanciones previas: {prevSuspensions} suspensión{prevSuspensions === 1 ? "" : "es"} · Historial total de faltas: {historicalTotal}
        </small>
      )}

      {summary.total_faltas_excluidas_justificadas > 0 && (
        <small style={{ fontSize: "12px", opacity: 0.9 }}>
          Justificaciones aprobadas (excluidas del cómputo): {summary.total_faltas_excluidas_justificadas}
        </small>
      )}
    </section>
  );
}