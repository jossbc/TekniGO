import LoadingState from './LoadingState'
import { useEffect, useState } from "react";
import type { User } from "firebase/auth";
import { CheckCircle2, Clock3, Power } from "lucide-react";
import { api, errorMessage } from "../lib/api";
import { Button } from "./ui";

export type AvailabilityData = {
  usuario_id: string;
  disponible: boolean;
  estado_verificacion: string;
  puede_recibir_contrataciones: boolean;
};

export function AvailabilityToggle({ user }: { user: User }) {
  const [data, setData] = useState<AvailabilityData | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError("");
    api<AvailabilityData>("/technicians/me/availability", user)
      .then((res) => {
        if (active) {
          setData(res);
          setError("");
        }
      })
      .catch((err) => {
        if (active) setError(errorMessage(err));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [user, attempt]);

  async function toggleAvailability() {
    if (!data) return;
    const nextState = !data.disponible;
    setSaving(true);
    setError("");
    setMessage("");

    try {
      const updated = await api<AvailabilityData>("/technicians/me/availability", user, { disponible: nextState }, "PATCH");
      setData(updated);
      setMessage(updated.disponible ? "Estado actualizado a Disponible para recibir solicitudes." : "Estado actualizado a No disponible. No recibirás nuevas contrataciones.");
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setSaving(false);
    }
  }

  if (loading) return <section className="account-card"><LoadingState message="Consultando tu disponibilidad." /></section>;

  if (!data) return (
    <section className="account-card">
      <h2>Estado de disponibilidad</h2>
      <p className="alert" role="alert">{error}</p>
      <Button type="button" className="button-outline" style={{ width: "fit-content" }}
        onClick={() => setAttempt(value => value + 1)}>Reintentar</Button>
    </section>
  );

  const isAvailable = data.disponible;

  return (
    <section className="account-card" aria-labelledby="availability-heading">
      <div className="card-header-row">
        <div className="card-title-group">
          <span className="step-icon">
            <Power size={18} />
          </span>
          <div>
            <h2 id="availability-heading">
              Estado de disponibilidad
            </h2>
            <p className="card-subtitle">Recepción de nuevas contrataciones</p>
          </div>
        </div>
        <span
          className="status-pill"
          style={{
            background: isAvailable ? "#dcfce7" : "#f1f5f9",
            color: isAvailable ? "#166534" : "#475569",
            fontWeight: 700,
          }}
        >
          {isAvailable ? <CheckCircle2 size={14} /> : <Clock3 size={14} />}
          {loading ? "Cargando…" : isAvailable ? "Disponible" : "No disponible"}
        </span>
      </div>

      <p>
        {isAvailable
          ? "Tu perfil aparece como Disponible. Los clientes pueden enviarte solicitudes si tu cuenta está verificada."
          : "Actualmente estás como No disponible. No podrás recibir nuevas contrataciones ni postulaciones mientras esté desactivado."}
      </p>

      {error && (
        <div className="alert" role="alert" style={{ marginTop: "0.75rem" }}>
          {error}
        </div>
      )}

      {message && (
        <div className="success-alert" role="status" style={{ marginTop: "0.75rem" }}>
          <CheckCircle2 size={18} />
          <span>{message}</span>
        </div>
      )}

      <div className="card-footer-link">
        <Button type="button" onClick={toggleAvailability} disabled={loading || saving || !data} className={isAvailable ? "button-danger" : "button-success"}>
          {saving ? "Guardando estado…" : isAvailable ? "Cambiar a No disponible" : "Cambiar a Disponible"}
        </Button>
      </div>
    </section>
  );
}
