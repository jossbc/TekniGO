import TechnicianCertificates from "./components/TechnicianCertificates";
import DeleteAccount from "./components/DeleteAccount";
import LoadingState from "./components/LoadingState";
import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { signOut, type User } from "firebase/auth";
import { ArrowLeft, ArrowUpRight, CheckCircle2, CircleAlert, Clock3, Image as ImageIcon, Lock, MessageSquare, Star, ThumbsUp } from "lucide-react";
import { auth } from "./lib/firebase";
import { api, errorMessage, type Profile } from "./lib/api";
import {
  getUserPublicReviews,
  getUserReputation,
  formatReviewDate,
  type ReputationSummary,
  type UserPublicReviewsResponse,
} from "./lib/reviews";
import RoleReputationSummary from "./components/RoleReputationSummary";
import { Button, Field } from "./components/ui";
import SpecialtySelector from "./components/SpecialtySelector";
import ServiceManager from "./components/ServiceManager";
import CoverageZoneSelector from "./CoverageZoneSelector";
import { AvailabilityToggle } from "./components/AvailabilityToggle";
import { normalizeEmail, normalizeHonduranPhone, PHONE_HINT } from "./lib/validation";

type ProfileChanges = { telefono?: string; correo?: string };
type Errors = { telefono?: string; correo?: string };

export type TechnicianRequirement = {
  codigo: string;
  nombre: string;
  aprobado: boolean;
  vigente: boolean;
  estado: "APROBADO" | "PENDIENTE" | "FALTANTE" | "RECHAZADO" | "VENCIDO" | "INVALIDADO" | string;
  fecha_emision?: string | null;
  fecha_vencimiento?: string | null;
  motivo?: string | null;
};

export type TechnicianActivationStatus = {
  usuario_id: string;
  estado_verificacion: string;
  tecnico_verificado: boolean;
  telefono_verificado: boolean;
  disponible: boolean;
  suspendido: boolean;
  restriccion_financiera: boolean;
  estado_certificacion: string;
  calificacion_promedio: number | null;
  puede_recibir_contrataciones: boolean;
  habilitado_operativamente: boolean;
  motivo_restriccion?: string | null;
  observaciones_verificacion?: string | null;
  requisitos: TechnicianRequirement[];
  requisitos_pendientes: TechnicianRequirement[];
  motivos_bloqueo: string[];
};

const ROLE_LABELS: Record<string, string> = { CLIENTE: "Cliente", TECNICO: "Técnico" };
const IDENTITY_STATUS_LABELS: Record<string, string> = {
  PENDIENTE: "Pendiente de verificación",
  EN_REVISION: "En revisión administrativa",
  VERIFICADO: "Verificado",
  RECHAZADO: "Rechazado (requiere reenvío)",
};
const TECH_VERIFICATION_LABELS: Record<string, string> = {
  NO_VERIFICADO: "Documentación pendiente",
  PENDIENTE: "Pendiente de completar requisitos",
  EN_REVISION: "En revisión administrativa",
  VERIFICADO: "Técnico Verificado",
  RECHAZADO: "Rechazado (requiere corrección)",
  RESTRINGIDO: "Restringido por requisito vencido o inválido",
};
const CERTIFICATION_LABELS: Record<string, string> = {
  NO_CERTIFICADO: "Sin certificación registrada",
  EN_REVISION: "Certificación en revisión",
  CERTIFICADO: "Técnico Certificado",
};

const grid = { display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 340px), 1fr))", gap: "2.25rem 3rem" };

const formGrid = { ...grid, gap: "0 3rem" };
const cardTitle = { margin: "0 0 1.25rem", fontSize: "1.6rem" };
const inputStyle = { fontSize: "1rem", minHeight: 52 };
const lockedStyle = { ...inputStyle, background: "#f3f4f6", color: "#6b7280", cursor: "not-allowed" };
const redBorder = { borderColor: "#b91c1c" };

function formatPhone(value: string) {
  const match = /^\+504(\d{4})(\d{4})$/.exec(value);
  return match ? `+504 ${match[1]}-${match[2]}` : value;
}

function formatDni(value: string) {
  const match = /^(\d{4})(\d{4})(\d{5})$/.exec(value);
  return match ? `${match[1]}-${match[2]}-${match[3]}` : value;
}

function check(fn: (value: string) => string, value: string) {
  try {
    fn(value);
    return "";
  } catch (err) {
    return (err as Error).message;
  }
}

function fieldFromServer(message: string): Errors | null {
  const text = message.toLowerCase();
  if (text.startsWith("no pudimos")) return null;
  const phone = text.includes("teléfono");
  const mail = text.includes("correo");
  if (phone && !mail) return { telefono: message };
  if (mail && !phone) return { correo: message };
  return null;
}

function Item({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div>
      <div style={{ fontWeight: 600, fontSize: "1rem" }}>{label}</div>
      <div style={{ fontSize: "1.3rem", marginTop: 6, overflowWrap: "anywhere" }}>{children}</div>
    </div>
  );
}

function FieldError({ message }: { message?: string }) {
  if (!message) return null;
  return (
    <p role="alert" style={{ color: "#b91c1c", fontWeight: 600, fontSize: "0.85rem", display: "flex", alignItems: "center", gap: 6, margin: "-10px 0 16px" }}>
      <CircleAlert size={15} /> {message}
    </p>
  );
}

export default function ProfilePage({ user, onName }: { user: User; onName?: (name: string) => void }) {
  const [profile, setProfile] = useState<Profile | null>(null);
  const [identityStatus, setIdentityStatus] = useState<string>("PENDIENTE");
  const [techActivation, setTechActivation] = useState<TechnicianActivationStatus | null>(null);
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [errors, setErrors] = useState<Errors>({});
  const [reviewsData, setReviewsData] = useState<UserPublicReviewsResponse | null>(null);
  const [clientReputation, setClientReputation] = useState<ReputationSummary | null>(null);
  const [techReputation, setTechReputation] = useState<ReputationSummary | null>(null);
  const [loadingReviews, setLoadingReviews] = useState(false);

  useEffect(() => {
    let active = true;
    Promise.all([api<Profile>("/users/me/personal", user), api<{ estado_identidad: string; documentos: unknown[] }>("/users/me/identity-documents", user).catch(() => null)])
      .then(([value, docsInfo]) => {
        if (!active) return;
        setProfile(value);
        setIdentityStatus(docsInfo ? docsInfo.estado_identidad : value.estado_identidad);
        onName?.(value.nombre_completo);

        const hasClientRole = Boolean(value.roles?.some((r) => String(r).toUpperCase().includes("CLIENTE")));
        const hasTechRole = Boolean(value.roles?.some((r) => String(r).toUpperCase().includes("TECNICO")));

        // Fetch user public reviews and role-separated reputation
        if (value.id) {
          setLoadingReviews(true);
          Promise.all([
            getUserPublicReviews(user, value.id),
            hasClientRole ? getUserReputation(user, value.id, "CLIENTE").catch(() => null) : Promise.resolve(null),
            hasTechRole ? getUserReputation(user, value.id, "TECNICO").catch(() => null) : Promise.resolve(null),
          ])
            .then(([fullRes, clientRep, techRep]) => {
              if (!active) return;
              setReviewsData(fullRes);
              setClientReputation(clientRep);
              setTechReputation(techRep);
            })
            .catch(() => {})
            .finally(() => {
              if (active) setLoadingReviews(false);
            });
        }

        if (hasTechRole) {
          api<TechnicianActivationStatus>("/technicians/me/activation-status", user)
            .then((activation) => {
              if (active) setTechActivation(activation);
            })
            .catch(() => {});
        }
      })
      .catch((err) => {
        if (active) setError(errorMessage(err));
      });
    return () => {
      active = false;
    };
  }, [user, onName]);

  function validateField(name: "telefono" | "correo", value: string) {
    const message = check(name === "telefono" ? normalizeHonduranPhone : normalizeEmail, value);
    setErrors((prev) => ({ ...prev, [name]: message || undefined }));
  }

  function startEditing() {
    setNotice("");
    setError("");
    setErrors({});
    setEditing(true);
  }

  function cancelEditing() {
    setError("");
    setErrors({});
    setEditing(false);
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!profile) return;
    const form = new FormData(event.currentTarget);
    const telefonoRaw = String(form.get("telefono") || "");
    const correoRaw = String(form.get("correo") || "");

    setError("");
    setNotice("");
    const next: Errors = {
      telefono: check(normalizeHonduranPhone, telefonoRaw) || undefined,
      correo: check(normalizeEmail, correoRaw) || undefined,
    };
    setErrors(next);
    if (next.telefono || next.correo) return;

    const telefono = normalizeHonduranPhone(telefonoRaw);
    const correo = normalizeEmail(correoRaw);
    const changes: ProfileChanges = {};
    if (telefono !== profile.telefono) changes.telefono = telefono;
    if (correo !== profile.email.toLowerCase()) changes.correo = correo;
    if (!changes.telefono && !changes.correo) {
      setNotice("No hiciste ningún cambio");
      setEditing(false);
      return;
    }

    setBusy(true);
    try {
      const updated = await api<Profile>("/users/me", user, changes, "PATCH");
      setProfile(updated);
      setEditing(false);
      setNotice("Cambios guardados correctamente");
      window.scrollTo({ top: 0, behavior: "smooth" });
      if (changes.telefono && updated.roles.includes("TECNICO")) {
        api<TechnicianActivationStatus>("/technicians/me/activation-status", user)
          .then(setTechActivation)
          .catch(() => {});
      }
      if (changes.correo) {
        // Firebase puede invalidar la sesión al cambiar el correo.
        try {
          await user.reload();
          await user.getIdToken(true);
        } catch {
          if (auth) await signOut(auth);
        }
      }
    } catch (err) {
      const message = errorMessage(err);
      const routed = fieldFromServer(message);
      if (routed) setErrors(routed);
      else setError(message);
    } finally {
      setBusy(false);
    }
  }

  if (!profile && !error)
    return (
      <main className="account">
        <LoadingState message="Cargando tu perfil." />
      </main>
    );

  const isClient = Boolean(profile?.roles?.some((r) => String(r).toUpperCase().includes("CLIENTE")));
  const isTechnician = Boolean(profile?.roles?.some((r) => String(r).toUpperCase().includes("TECNICO")));

  return (
    <main className="account profile-page" style={{ margin: "0 auto 90px" }}>
      <p style={{ margin: "0 0 1rem" }}>
        <Link to="/mi-cuenta" className="link" style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
          <ArrowLeft size={16} /> Volver a mi cuenta
        </Link>
      </p>

      {notice && (
        <div className="success-alert" role="status">
          <CheckCircle2 size={20} />
          <span>{notice}</span>
        </div>
      )}
      {error && (
        <div className="alert" role="alert">
          {error}
        </div>
      )}

      <h1 style={{ marginTop: 0 }}>{editing ? "Editar perfil" : "Mi perfil"}</h1>
      {!notice && <p>{editing ? "Puedes cambiar tu correo y tu teléfono." : "Revisa los datos que tienes registrados en TekniGO."}</p>}

      {profile && !editing && (
        <div style={{ display: "grid", gap: "1.5rem" }}>
          <section className="account-card profile-card">
            <div className="profile-card-header">
              <h2>Datos personales</h2>
              <Button type="button" className={`profile-action ${notice ? "button-outline" : ""}`} onClick={startEditing}>
                Editar perfil
              </Button>
            </div>
            <div style={grid}>
              <Item label="Nombre completo">{profile.nombre_completo}</Item>
              <Item label="Correo electrónico">{profile.email}</Item>
              <Item label="DNI">{formatDni(profile.dni)}</Item>
              <Item label="Teléfono">{formatPhone(profile.telefono)}</Item>
              <Item label="Rol">{profile.roles.map((r) => ROLE_LABELS[r] ?? r).join(" y ")}</Item>
              <Item label="Verificación de identidad">
                <span className={`status-pill${identityStatus === "VERIFICADO" ? " status-pill-verified" : ""}`} style={{ display: "inline-flex", alignItems: "center", gap: 6, fontSize: "0.95rem" }}>
                  {identityStatus === "VERIFICADO" ? <CheckCircle2 size={15} /> : <Clock3 size={15} />}
                  {IDENTITY_STATUS_LABELS[identityStatus] ?? identityStatus}
                </span>
                {identityStatus === "PENDIENTE" && (
                  <div style={{ marginTop: 8, fontSize: "0.95rem" }}>
                    <Link to="/verificacion" className="link" style={{ display: "inline-flex", alignItems: "center", gap: 4 }}>
                      Subir DNI y selfie <ArrowUpRight size={15} />
                    </Link>
                  </div>
                )}
              </Item>
            </div>
          </section>

          {/* Reputación y reseñas recibidas (EP-08: HU-44, HU-45, HU-46) */}
          <section className="account-card profile-card">
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", flexWrap: "wrap", gap: "0.75rem", marginBottom: "1.25rem" }}>
              <h2 style={{ ...cardTitle, margin: 0, display: "flex", alignItems: "center", gap: "0.5rem" }}>
                <MessageSquare size={22} color="#4b5563" /> Reputación y reseñas recibidas
              </h2>
              {reviewsData && reviewsData.total_resenas > 0 && (
                <span style={{ fontSize: "0.95rem", color: "#4b5563", fontWeight: 600 }}>
                  {reviewsData.total_resenas} {reviewsData.total_resenas === 1 ? "evaluación verificada" : "evaluaciones verificadas"}
                </span>
              )}
            </div>

            {loadingReviews ? (
              <p style={{ color: "#6b7280", margin: 0 }}>Cargando calificaciones y reputación...</p>
            ) : (
              <div>
                <RoleReputationSummary
                  isClient={isClient}
                  isTechnician={isTechnician}
                  clientReputation={clientReputation}
                  techReputation={techReputation}
                  fallbackSummary={reviewsData}
                />

                {reviewsData && reviewsData.resenas && reviewsData.resenas.length > 0 ? (
                  <div style={{ display: "grid", gap: "1rem" }}>
                    {reviewsData.resenas.map((r) => (
                      <article
                        key={r.id}
                        style={{
                          padding: "1rem 1.25rem",
                          border: "1px solid #e5e7eb",
                          borderRadius: 10,
                          background: "#fff",
                        }}
                      >
                        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "0.5rem", flexWrap: "wrap", gap: "6px" }}>
                          <div>
                            <strong style={{ fontSize: "0.95rem", color: "var(--ink)" }}>{r.evaluador_nombre}</strong>
                            <span style={{ marginLeft: "8px", fontSize: "0.82rem", color: "#6b7280" }}>
                              ({r.rol_evaluador === "TECNICO" ? "Técnico" : "Cliente"}) · {formatReviewDate(r.publicada_en || r.fecha)}
                            </span>
                          </div>
                          <div style={{ display: "flex", alignItems: "center", gap: 2, color: "#eab308" }}>
                            {[...Array(5)].map((_, i) => (
                              <Star
                                key={i}
                                size={14}
                                fill={i < r.puntuacion ? "currentColor" : "none"}
                                strokeWidth={i < r.puntuacion ? 0 : 1.5}
                                stroke="#d1d5db"
                              />
                            ))}
                          </div>
                        </div>

                        {r.aspectos_destacados && r.aspectos_destacados.length > 0 && (
                          <div style={{ display: "flex", flexWrap: "wrap", gap: "0.35rem", marginBottom: "0.5rem" }}>
                            {r.aspectos_destacados.map((asp, idx) => (
                              <span
                                key={idx}
                                style={{
                                  display: "inline-flex",
                                  alignItems: "center",
                                  gap: 4,
                                  background: "#f0fdf4",
                                  color: "#166534",
                                  border: "1px solid #bbf7d0",
                                  padding: "0.15rem 0.5rem",
                                  borderRadius: 999,
                                  fontSize: "0.75rem",
                                  fontWeight: 600,
                                }}
                              >
                                <ThumbsUp size={10} /> {asp}
                              </span>
                            ))}
                          </div>
                        )}

                        <p style={{ margin: 0, color: "#374151", fontSize: "0.92rem", lineHeight: 1.5 }}>
                          "{r.comentario}"
                        </p>
                      </article>
                    ))}
                  </div>
                ) : (
                  <div
                    style={{
                      padding: "1.75rem 1.25rem",
                      background: "#f9fafb",
                      borderRadius: 12,
                      textAlign: "center",
                      border: "1px dashed #d1d5db",
                    }}
                  >
                    <p style={{ margin: "0 0 0.4rem", fontWeight: 700, fontSize: "1.05rem", color: "var(--ink)" }}>
                      Sin calificaciones aún · Nuevo en TekniGO
                    </p>
                    <p style={{ margin: 0, color: "#6b7280", fontSize: "0.9rem", lineHeight: 1.5, maxWidth: "480px", marginInline: "auto" }}>
                      Tus calificaciones y reseñas aparecerán aquí una vez que completes servicios y ambas partes se califiquen mutuamente o expire el plazo de 48 horas.
                    </p>
                  </div>
                )}
              </div>
            )}
          </section>

          {isTechnician && (
            <>
              <section className="account-card profile-card">
                <h2 style={cardTitle}>Estado del perfil técnico</h2>

                {/* CA-03: Mostrar Técnico Verificado separado de certificación y calificación */}
                <div style={grid}>
                  <Item label="Verificación técnica">
                    <span className={`status-pill ${techActivation?.tecnico_verificado ? "status-pill-verified" : ""}`} style={{ display: "inline-flex", alignItems: "center", gap: 6, fontSize: "0.95rem" }}>
                      {techActivation?.tecnico_verificado ? <CheckCircle2 size={15} /> : <Clock3 size={15} />}
                      {TECH_VERIFICATION_LABELS[techActivation?.estado_verificacion ?? "NO_VERIFICADO"] ?? techActivation?.estado_verificacion}
                    </span>
                  </Item>

                  <Item label="Certificación">{CERTIFICATION_LABELS[techActivation?.estado_certificacion ?? "NO_CERTIFICADO"] ?? techActivation?.estado_certificacion}</Item>

                  <Item label="Calificación">{techActivation?.calificacion_promedio != null ? `${techActivation.calificacion_promedio.toFixed(1)} / 5.0` : "Sin calificaciones aún"}</Item>
                </div>

                {/* CA-02, CA-04, CA-05: Estado operativo y requisitos obligatorios */}
                {techActivation && (
                  <div style={{ marginTop: "1.75rem", paddingTop: "1.5rem", borderTop: "1px solid var(--line)" }}>
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", flexWrap: "wrap", gap: 8, marginBottom: "0.85rem" }}>
                      <div style={{ fontWeight: 600, fontSize: "1rem" }}>
                        Requisitos de habilitación ({techActivation.requisitos.length - techActivation.requisitos_pendientes.length} de {techActivation.requisitos.length} completados)
                      </div>
                      <span style={{ fontSize: "0.9rem", color: techActivation.habilitado_operativamente ? "#185c3c" : "var(--muted)", fontWeight: 500 }}>
                        {techActivation.habilitado_operativamente ? "Habilitado para recibir solicitudes" : "Aún no habilitado en el catálogo"}
                      </span>
                    </div>

                    {!techActivation.habilitado_operativamente && techActivation.motivos_bloqueo.length > 0 && (
                      <p style={{ margin: "0 0 1rem", fontSize: "0.92rem", color: "var(--muted)" }}>Pendiente para activar contrataciones: {techActivation.motivos_bloqueo.join(" ")}</p>
                    )}

                    {techActivation.requisitos.length > 0 && (
                      <div style={{ border: "1px solid var(--line)", borderRadius: 12, overflow: "hidden", background: "#fff" }}>
                        {techActivation.requisitos.map((req: TechnicianRequirement, idx: number) => {
                          const ok = req.aprobado && req.vigente;
                          return (
                            <div
                              key={req.codigo}
                              style={{
                                display: "flex",
                                alignItems: "center",
                                justifyContent: "space-between",
                                gap: 16,
                                padding: "12px 16px",
                                borderBottom: idx < techActivation.requisitos.length - 1 ? "1px solid var(--line)" : "none",
                              }}
                            >
                              <div style={{ minWidth: 0 }}>
                                <div style={{ fontWeight: 600, fontSize: "0.95rem", color: "var(--ink)" }}>{req.nombre}</div>
                                {(req.motivo || req.fecha_vencimiento) && (
                                  <div style={{ fontSize: "0.82rem", color: "var(--muted)", marginTop: 2 }}>{req.motivo ? req.motivo : `Vigente hasta ${req.fecha_vencimiento}`}</div>
                                )}
                              </div>

                              <span
                                style={{
                                  flexShrink: 0,
                                  whiteSpace: "nowrap",
                                  fontSize: "0.8rem",
                                  fontWeight: 600,
                                  padding: "4px 10px",
                                  borderRadius: 999,
                                  background: ok ? "#edf9f1" : req.estado === "VENCIDO" || req.estado === "RECHAZADO" || req.estado === "INVALIDADO" ? "#fff4f1" : "#f6f8fc",
                                  color: ok ? "#185c3c" : req.estado === "VENCIDO" || req.estado === "RECHAZADO" || req.estado === "INVALIDADO" ? "#9c3421" : "var(--muted)",
                                  border: `1px solid ${ok ? "#a7d9bf" : req.estado === "VENCIDO" || req.estado === "RECHAZADO" || req.estado === "INVALIDADO" ? "#f5b6ab" : "var(--line)"}`,
                                }}
                              >
                                {ok
                                  ? "Aprobado"
                                  : req.estado === "PENDIENTE"
                                    ? "Pendiente"
                                    : req.estado === "FALTANTE"
                                      ? "Faltante"
                                      : req.estado === "VENCIDO"
                                        ? "Vencido"
                                        : req.estado === "RECHAZADO"
                                          ? "Rechazado"
                                          : req.estado}
                              </span>
                            </div>
                          );
                        })}
                      </div>
                    )}

                    {techActivation.estado_verificacion !== "VERIFICADO" && (
                      <div style={{ marginTop: "1rem", fontSize: "0.95rem" }}>
                        <Link to="/verificacion" className="link" style={{ display: "inline-flex", alignItems: "center", gap: 4 }}>
                          Completar documentos y antecedentes <ArrowUpRight size={15} />
                        </Link>
                      </div>
                    )}
                  </div>
                )}
              </section>

              <TechnicianCertificates user={user} />

              <section className="account-card profile-card">
                <h2 style={cardTitle}>Especialidades</h2>
                <SpecialtySelector user={user} />
              </section>
              <section className="account-card profile-card">
                <h2 style={cardTitle}>Resumen profesional</h2>
                <label htmlFor="resumen" style={{ display: "block", fontWeight: 600, fontSize: "1rem", marginBottom: 8 }}>
                  Cuéntales a los clientes qué haces
                </label>
                <textarea
                  id="resumen"
                  rows={4}
                  disabled
                  placeholder="Qué servicios ofreces, cuántos años de experiencia tienes y en qué zonas trabajas."
                  style={{ width: "100%", padding: 14, borderRadius: 12, border: "1px solid #d1d5db", font: "inherit", background: "#f9fafb", cursor: "not-allowed" }}
                />
                <small style={{ color: "#6b7280" }}>Próximamente: esta sección se habilitará en una próxima entrega.</small>
              </section>

              <section className="account-card profile-card">
                <h2 style={cardTitle}>Galería de trabajos</h2>
                <div style={{ border: "2px dashed #cbd5e1", borderRadius: 16, padding: "2.5rem 1rem", textAlign: "center" }}>
                  <ImageIcon size={36} color="#2563eb" />
                  <p style={{ fontWeight: 700, fontSize: "1.1rem", color: "var(--ink)", margin: "0.75rem 0 0.25rem" }}>Aún no tienes fotos de tus trabajos</p>
                  <p style={{ margin: "0 auto 1.25rem", maxWidth: 440 }}>
                    Súbelas para que los clientes vean lo que sabes hacer. Solo fotos de tus trabajos: los documentos personales, como el DNI, nunca se muestran aquí.
                  </p>
                  <Button type="button" className="button-outline profile-action" disabled style={{ display: "inline-flex", cursor: "not-allowed" }}>
                    Agregar fotos
                  </Button>
                  <p style={{ fontSize: "0.8rem", marginTop: 8, marginBottom: 0 }}>Próximamente.</p>
                </div>
              </section>
              <section className="account-card profile-card">
                <h2 style={cardTitle}>Mis servicios</h2>
                <ServiceManager user={user} />
              </section>
              <section className="account-card profile-card">
                <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "1rem", flexWrap: "wrap", marginBottom: "0.75rem" }}>
                  <h2 style={{ ...cardTitle, margin: 0 }}>Zonas de cobertura</h2>
                  <Link
                    to="/tecnico/oportunidades"
                    className="button button-outline"
                    style={{ width: "auto", minHeight: 38, padding: "6px 14px", fontSize: "0.9rem" }}
                  >
                    Ver solicitudes abiertas en mis zonas <ArrowUpRight size={15} />
                  </Link>
                </div>
                <CoverageZoneSelector user={user} />
              </section>
              <AvailabilityToggle user={user} />
            </>
          )}
        </div>
      )}

      {profile && editing && (
        <form onSubmit={submit} noValidate className="account-card profile-card">
          <div style={formGrid}>
            <Field label="Nombre completo" value={profile.nombre_completo} readOnly style={lockedStyle} />
            <Field label="DNI" value={formatDni(profile.dni)} readOnly style={lockedStyle} />
            <div>
              <Field
                label="Correo electrónico"
                name="correo"
                type="email"
                autoComplete="email"
                defaultValue={profile.email}
                placeholder="tu@correo.com"
                required
                aria-invalid={!!errors.correo}
                style={errors.correo ? { ...inputStyle, ...redBorder } : inputStyle}
                onChange={(e) => validateField("correo", e.currentTarget.value)}
              />
              <FieldError message={errors.correo} />
            </div>
            <div>
              <Field
                label="Teléfono"
                name="telefono"
                type="tel"
                autoComplete="tel"
                defaultValue={formatPhone(profile.telefono)}
                placeholder="9819-7602"
                hint={errors.telefono ? undefined : PHONE_HINT}
                required
                aria-invalid={!!errors.telefono}
                style={errors.telefono ? { ...inputStyle, ...redBorder } : inputStyle}
                onChange={(e) => validateField("telefono", e.currentTarget.value)}
              />
              <FieldError message={errors.telefono} />
            </div>
          </div>

          <p style={{ display: "flex", alignItems: "center", gap: 8, fontSize: "0.95rem", margin: "0.5rem 0 1.25rem" }}>
            <Lock size={16} /> Nombre y DNI no editables.
          </p>

          <p style={{ fontSize: "1.05rem", color: "var(--ink)", margin: "0 0 1.75rem" }}>
            <strong>Rol:</strong> {profile.roles.map((r) => ROLE_LABELS[r] ?? r).join(" y ")}
          </p>

          <div className="responsive-actions">
            <Button type="button" className="button-outline profile-action" disabled={busy} onClick={cancelEditing}>
              Cancelar
            </Button>
            <Button type="submit" className="profile-action" disabled={busy}>
              {busy ? "Guardando…" : "Guardar cambios"}
            </Button>
          </div>
        </form>
      )}

      {profile && editing && isTechnician && (
        <div style={{ marginTop: "1.5rem" }}>
          <TechnicianCertificates user={user} />
        </div>
      )}
      {profile && <DeleteAccount user={user} />}
    </main>
  );
}
