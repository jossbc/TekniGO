import { useEffect, useState } from "react";
import type { User } from "firebase/auth";
import { Link, Navigate, useLocation } from "react-router-dom";
import {
  ArrowLeftRight,
  ArrowUpRight,
  Briefcase,
  CheckCircle2,
  ClipboardList,
  Clock3,
  Landmark,
  LayoutDashboard,
  PlusCircle,
  Search,
  ShieldCheck,
  UserPen,
  Wallet,
} from "lucide-react";
import { api, errorMessage, type Profile } from "../lib/api";
import { accountPath } from "../lib/accountPath";
import { registrationComplete, registrationRequirements } from "../lib/registration";
import { useAccount } from "../lib/useAccount";
import Header from "../components/Header";
import { Button } from "../components/ui";
import LoadingState from "../components/LoadingState";
import { AccountStatus } from "../components/AccountStatus";
import EmailVerification from "../components/EmailVerification";
import PhoneVerification from "../components/PhoneVerification";
import { AvailabilityToggle } from "../components/AvailabilityToggle";
import TechnicianDocumentationCard from "../components/TechnicianDocumentationCard";
import TechnicianSettlementCard from "../components/TechnicianSettlementCard";
import TechnicianPayoutCard from "../components/TechnicianPayoutCard";
import TechnicianWalletPreview from "../components/TechnicianWalletPreview";
import TechnicianDashboardRequests from "../components/TechnicianDashboardRequests";

type TechTab = "operacion" | "billetera" | "finanzas";

function initialsOf(name?: string | null, email?: string | null): string {
  const source = (name || email || "U").trim();
  const parts = source.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  return source.slice(0, 2).toUpperCase();
}

export default function AccountPage({ user, space }: { user: User; space?: "CLIENTE" | "TECNICO" }) {
  const location = useLocation();
  const { state, retry, updateProfile } = useAccount(user);
  const profile = state.status === "ready" ? state.profile : null;
  const [error, setError] = useState("");
  const [addingRole, setAddingRole] = useState(false);
  const [roleNotice, setRoleNotice] = useState("");
  const [registrationPending, setRegistrationPending] = useState(false);
  const [registrationError, setRegistrationError] = useState("");
  const [registrationRetryTick, setRegistrationRetryTick] = useState(0);
  const [techTab, setTechTab] = useState<TechTab>("operacion");

  useEffect(() => {
    let active = true;
    setRegistrationPending(false);
    setRegistrationError("");
    if (profile && !profile.roles.includes("ADMIN"))
      registrationRequirements(user, profile)
        .then((requirements) => {
          if (active) setRegistrationPending(!registrationComplete(requirements));
        })
        .catch((err) => {
          if (active) setRegistrationError(errorMessage(err));
        });
    return () => {
      active = false;
    };
  }, [user, profile, registrationRetryTick]);

  async function addRole() {
    if (!profile || addingRole) return;
    const rol = profile.roles.includes("CLIENTE") ? "TECNICO" : "CLIENTE";
    setAddingRole(true);
    setError("");
    setRoleNotice("");
    try {
      const updated = await api<Profile>("/users/me/roles", user, { rol });
      updateProfile(updated);
      setRoleNotice(`Rol de ${rol === "TECNICO" ? "técnico" : "cliente"} agregado. Ya puedes usar ambos espacios.`);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setAddingRole(false);
    }
  }

  if (state.status === "loading") {
    return (
      <LoadingState
        variant="screen"
        message="Cargando tu cuenta."
        detail="Estamos consultando tus datos para mostrarte tu espacio."
      />
    );
  }
  if (profile?.roles.includes("ADMIN")) return <Navigate to="/admin" replace />;
  if (profile && space && !profile.roles.includes(space)) return <Navigate to={accountPath(profile.roles)} replace state={location.state} />;
  if (profile && !space && profile.roles.length === 1) return <Navigate to={accountPath(profile.roles)} replace state={location.state} />;

  const isTechSpace = Boolean(profile?.roles.includes("TECNICO") && (space === "TECNICO" || !space));
  const isClientSpace = Boolean(profile?.roles.includes("CLIENTE") && (space === "CLIENTE" || !space));
  const displayName = profile?.nombre_completo || "Tu cuenta";
  const panelTitle = space === "TECNICO" ? "Panel técnico" : space === "CLIENTE" ? "Panel cliente" : "Mi cuenta";
  const panelSubtitle =
    space === "TECNICO"
      ? "Gestiona tus solicitudes, trabajos activos y finanzas."
      : space === "CLIENTE"
        ? "Busca técnicos verificados y da seguimiento a tus contrataciones."
        : "Elige cómo quieres continuar.";

  return (
    <div className="site">
      <Header authenticated={true} name={profile?.nombre_completo} email={user.email} />
      <main className="account">
        {profile ? (
          <div className="app-shell">
            {/* Barra lateral izquierda oscura con perfil */}
            <aside className="app-sidebar" aria-label="Menú del espacio de trabajo">
              <div className="sidebar-user">
                <div className="sidebar-avatar" aria-hidden="true">
                  {initialsOf(profile.nombre_completo, profile.email)}
                </div>
                <div className="sidebar-user-info">
                  <strong>{displayName}</strong>
                  <p className="sidebar-user-email">{profile.email}</p>
                </div>
              </div>

              {isTechSpace && (
                <div className="sidebar-nav-group" role="tablist" aria-label="Secciones del técnico">
                  <span className="sidebar-section-label">Panel técnico</span>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={techTab === "operacion"}
                    className={`sidebar-nav-item ${techTab === "operacion" ? "sidebar-nav-item--active" : ""}`}
                    onClick={() => setTechTab("operacion")}
                  >
                    <Briefcase size={16} />
                    <span>Solicitudes y trabajo</span>
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={techTab === "billetera"}
                    className={`sidebar-nav-item ${techTab === "billetera" ? "sidebar-nav-item--active" : ""}`}
                    onClick={() => setTechTab("billetera")}
                  >
                    <Wallet size={16} />
                    <span>Billetera y cobros</span>
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={techTab === "finanzas"}
                    className={`sidebar-nav-item ${techTab === "finanzas" ? "sidebar-nav-item--active" : ""}`}
                    onClick={() => setTechTab("finanzas")}
                  >
                    <Landmark size={16} />
                    <span>Retiros y liquidaciones</span>
                  </button>
                </div>
              )}

              {isTechSpace && (
                <div className="sidebar-nav-group">
                  <span className="sidebar-section-label">Accesos rápidos</span>
                  <Link className="sidebar-nav-item" to="/tecnico/oportunidades">
                    <Search size={16} />
                    <span>Ofertas disponibles</span>
                  </Link>
                  <Link className="sidebar-nav-item" to="/tecnico/solicitudes">
                    <ClipboardList size={16} />
                    <span>Todas mis solicitudes</span>
                  </Link>
                </div>
              )}

              {isClientSpace && (
                <div className="sidebar-nav-group">
                  <span className="sidebar-section-label">Panel cliente</span>
                  <Link className="sidebar-nav-item sidebar-nav-item--active" to="/cliente">
                    <LayoutDashboard size={16} />
                    <span>Resumen</span>
                  </Link>
                  <Link className="sidebar-nav-item" to="/catalogo">
                    <Search size={16} />
                    <span>Buscar servicios</span>
                  </Link>
                  <Link className="sidebar-nav-item" to="/solicitudes/nueva">
                    <PlusCircle size={16} />
                    <span>Publicar solicitud</span>
                  </Link>
                  <Link className="sidebar-nav-item" to="/mis-solicitudes">
                    <ClipboardList size={16} />
                    <span>Solicitudes enviadas</span>
                  </Link>
                  <Link className="sidebar-nav-item" to="/mis-trabajos">
                    <Briefcase size={16} />
                    <span>Servicios contratados</span>
                  </Link>
                </div>
              )}

              <div className="sidebar-divider" />

              <div className="sidebar-nav-group">
                <span className="sidebar-section-label">Cuenta</span>
                <Link className="sidebar-nav-item" to="/perfil">
                  <UserPen size={16} />
                  <span>Editar mi perfil</span>
                </Link>
                {space === "TECNICO" && profile.roles.includes("CLIENTE") && (
                  <Link className="sidebar-nav-item" to="/cliente">
                    <ArrowLeftRight size={16} />
                    <span>Cambiar a Cliente</span>
                  </Link>
                )}
                {space === "CLIENTE" && profile.roles.includes("TECNICO") && (
                  <Link className="sidebar-nav-item" to="/tecnico">
                    <ArrowLeftRight size={16} />
                    <span>Cambiar a Técnico</span>
                  </Link>
                )}
                {(!profile.roles.includes("CLIENTE") || !profile.roles.includes("TECNICO")) && (
                  <button
                    type="button"
                    className="sidebar-nav-item"
                    onClick={addRole}
                    disabled={addingRole}
                  >
                    <PlusCircle size={16} />
                    <span>
                      {addingRole
                        ? "Agregando rol…"
                        : `Agregar rol de ${profile.roles.includes("CLIENTE") ? "técnico" : "cliente"}`}
                    </span>
                  </button>
                )}
              </div>
            </aside>

            {/* Contenido principal */}
            <div className="app-main">
              <div className="workspace-heading">
                <div className="workspace-heading-accent" aria-hidden="true" />
                <div>
                  <span className="workspace-kicker">Espacio de trabajo</span>
                  <h1 className="workspace-page-title">{panelTitle}</h1>
                  <p className="workspace-page-subtitle">{panelSubtitle}</p>
                </div>
              </div>
              {!space && profile.roles.length > 1 && (
                <nav className="workspace-primary-actions" aria-label="Acciones principales">
                  <Link className="button button-cta" to="/cliente">
                    Entrar como Cliente
                  </Link>
                  <Link className="button button-outline" to="/tecnico">
                    Entrar como Técnico
                  </Link>
                </nav>
              )}

              {/* Alertas y requisitos */}
              {location.state?.registrationSuccess && (
                <div className="success-alert" role="status">
                  <CheckCircle2 size={18} />
                  <span>Registro completado correctamente. Tu perfil está pendiente de verificación de identidad.</span>
                </div>
              )}
              {error && (
                <div className="alert" role="alert">
                  {error}
                </div>
              )}
              <AccountStatus state={state} retry={retry} />
              {registrationPending && (
                <section className="account-card">
                  <div className="card-header-row">
                    <div className="card-title-group">
                      <span className="step-icon"><ShieldCheck size={18} /></span>
                      <div>
                        <h2>Completa tu registro</h2>
                        <p className="card-subtitle">Faltan documentos o datos de tu perfil para activar todas las funciones.</p>
                      </div>
                    </div>
                    <Link className="button button-sm" to="/registro/completar">
                      Continuar con el paso 2
                    </Link>
                  </div>
                </section>
              )}
              {registrationError && (
                <div className="alert alert-row" role="alert">
                  <span>
                    No pudimos comprobar los requisitos de registro: {registrationError}{" "}
                    <Link to="/registro/completar">Revisar mi registro</Link>
                  </span>
                  <Button
                    type="button"
                    className="button-outline button-sm"
                    onClick={() => setRegistrationRetryTick((tick) => tick + 1)}
                  >
                    Reintentar
                  </Button>
                </div>
              )}
<<<<<<< Updated upstream
              {profile.roles.includes("TECNICO") && <TechnicianDocumentationCard user={user} />}
              {profile.roles.includes("TECNICO") && (space === "TECNICO" || !space) && <TechnicianSettlementCard user={user} />}
              {profile.roles.includes("TECNICO") && (space === "TECNICO" || !space) && <TechnicianPayoutCard user={user} />}
              {profile.roles.includes("TECNICO") && (space === "TECNICO" || !space) && <TechnicianWalletPreview key={user.uid} user={user} />}
              {/* Tarjeta de Ofertas disponibles */}
              {profile.roles.includes("TECNICO") && (space === "TECNICO" || !space) && (
                <section className="account-card">
                  <span className="step-icon">
                    <ClipboardList size={22} />
                  </span>
                  <h2>Ofertas disponibles</h2>
                  <p>Consulta solicitudes abiertas compatibles con tus especialidades y zonas de cobertura para postularte o descartar las que no te interesen.</p>
                  <Link to="/tecnico/oportunidades">
                    Ver ofertas compatibles <ArrowUpRight size={15} />
                  </Link>
                </section>
              )}

              {/* Tarjeta de Solicitudes entrantes con preview (HU-22) */}
              {profile.roles.includes("TECNICO") && (space === "TECNICO" || !space) && <TechnicianDashboardRequests key={user.uid} user={user} />}
              {profile.roles.includes("TECNICO") && (space === "TECNICO" || !space) && <AvailabilityToggle user={user} />}
=======
              {roleNotice && (
                <div className="success-alert" role="status">
                  {roleNotice}
                </div>
              )}
              <EmailVerification user={user} hideWhenVerified />
              <PhoneVerification user={user} hideWhenVerified />

              {(profile.estado_identidad !== "VERIFICADO" || profile.roles.includes("TECNICO")) && (
                <div className="account-grid">
                  {profile.estado_identidad !== "VERIFICADO" && (
                    <section className="account-card">
                      <div className="card-header-row">
                        <div className="card-title-group">
                          <span className="step-icon">
                            <ShieldCheck size={18} />
                          </span>
                          <h2>{profile.estado_identidad === "EN_REVISION" ? "Identidad en revisión" : "Verificación pendiente"}</h2>
                        </div>
                        <span className="status-pill">
                          <Clock3 size={14} aria-hidden="true" />{" "}
                          {profile.estado_identidad === "EN_REVISION" ? "En revisión" : "Pendiente"}
                        </span>
                      </div>
                      <p>
                        {profile.estado_identidad === "EN_REVISION"
                          ? "Recibimos tus documentos. Están pendientes de revisión administrativa."
                          : "Para contratar u ofrecer servicios necesitas completar la verificación de identidad."}
                      </p>
                      <div className="card-footer-link">
                        <Link to="/verificacion">
                          {profile.estado_identidad === "EN_REVISION" ? "Ver estado de identidad" : "Subir DNI y selfie"} <ArrowUpRight size={15} />
                        </Link>
                      </div>
                    </section>
                  )}
                  {profile.roles.includes("TECNICO") && <TechnicianDocumentationCard user={user} />}
                </div>
              )}

              {/* Espacio de Cliente */}
              {isClientSpace && (
                <section className="dashboard-section" aria-label="Tus contrataciones">
                  <div className="account-grid">
                    <section className="account-card">
                      <div className="card-header-row">
                        <div className="card-title-group">
                          <span className="step-icon">
                            <ClipboardList size={18} />
                          </span>
                          <div>
                            <h2>Solicitudes enviadas</h2>
                            <p className="card-subtitle">Pendientes, abiertas y con ofertas</p>
                          </div>
                        </div>
                      </div>
                      <p>Revisa las solicitudes que enviaste, compara propuestas de técnicos y elige con quién trabajar.</p>
                      <div className="card-footer-link">
                        <Link to="/mis-solicitudes">
                          Ver solicitudes enviadas <ArrowUpRight size={15} />
                        </Link>
                      </div>
                    </section>

                    <section className="account-card">
                      <div className="card-header-row">
                        <div className="card-title-group">
                          <span className="step-icon">
                            <Briefcase size={18} />
                          </span>
                          <div>
                            <h2>Servicios contratados</h2>
                            <p className="card-subtitle">Aceptados, en curso y completados</p>
                          </div>
                        </div>
                      </div>
                      <p>Da seguimiento a tus servicios confirmados, chatea con tu técnico, confirma recepción y descarga comprobantes.</p>
                      <div className="card-footer-link">
                        <Link to="/mis-trabajos">
                          Ver servicios contratados <ArrowUpRight size={15} />
                        </Link>
                      </div>
                    </section>
                  </div>
                </section>
              )}

              {/* Espacio de Técnico */}
              {isTechSpace && (
                <div className="workspace-panel">
                  {techTab === "operacion" && (
                    <div className="workspace-tab-content">
                      <div className="account-grid">
                        <TechnicianIncomingRequestsCard user={user} />
                        <TechnicianActiveJobsCard user={user} />
                        <AvailabilityToggle user={user} />
                        <section className="account-card">
                          <div className="card-header-row">
                            <div className="card-title-group">
                              <span className="step-icon">
                                <ClipboardList size={18} />
                              </span>
                              <div>
                                <h2>Ofertas disponibles</h2>
                                <p className="card-subtitle">Solicitudes abiertas en tus zonas</p>
                              </div>
                            </div>
                          </div>
                          <p>Explora solicitudes abiertas compatibles con tus especialidades y zonas de cobertura para enviar propuestas o descartarlas.</p>
                          <div className="card-footer-link">
                            <Link to="/tecnico/oportunidades">
                              Ver ofertas compatibles <ArrowUpRight size={15} />
                            </Link>
                          </div>
                        </section>
                      </div>
                    </div>
                  )}

                  {techTab === "billetera" && (
                    <div className="workspace-tab-content">
                      <CashCollectionsCard user={user} />
                    </div>
                  )}

                  {techTab === "finanzas" && (
                    <div className="workspace-tab-content">
                      <div className="account-grid">
                        <TechnicianPayoutCard user={user} />
                        <TechnicianSettlementCard user={user} />
                      </div>
                    </div>
                  )}
                </div>
              )}
>>>>>>> Stashed changes
            </div>
          </div>
        ) : (
          <div className="account-hero">
            <div className="account-hero-copy">
              <h1>Hola.</h1>
              <p className="account-hero-sub">Elige cómo quieres continuar.</p>
            </div>
            <AccountStatus state={state} retry={retry} />
          </div>
        )}
      </main>
    </div>
  );
}
