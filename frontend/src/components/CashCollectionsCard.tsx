import { useEffect, useState, type FormEvent } from 'react'
import type { User } from 'firebase/auth'
import { Banknote, RefreshCw, Wallet as WalletIcon } from 'lucide-react'
import { api, errorMessage } from '../lib/api'
import { formatLempiras } from '../lib/settlements'
import { Button } from './ui'
import { RecordPagination, useRecordPage } from './RecordPagination'
import './CashCollectionsCard.css'

type Collection = {
  solicitud_id: string
  cliente_nombre?: string | null
  modalidad: string
  efectivo: string
  digital: string
  comision: string
  efectivo_ajuste?: string
  registrado_en: string | null
  tecnico_uid?: string
}

type Wallet = {
  titular?: string
  saldo_retenido_servicios: string
  saldo_disponible: string
  saldo_reservado: string
  efectivo_recibido: string
  comisiones_pendientes: string
  restriccion_financiera: boolean
  servicios_efectivo_sin_liquidar: number
  limite_deuda: string | null
  limite_sin_liquidar: number
  movimientos: {
    id: string
    fecha: string
    servicio: string | null
    cliente_nombre?: string | null
    concepto: string
    debito: string
    credito: string
    saldo: string | null
    deuda_generada: string
    deuda_liquidada: string
    deuda_resultante: string | null
  }[]
}

type Technician = { uid: string; nombre: string }

const ownerPath = '/users/me/cash-collections'
const walletPath = '/users/me/wallet?include_movements=false'
const localDate = new Intl.DateTimeFormat('es-HN', {
  dateStyle: 'medium', timeStyle: 'short', timeZone: 'America/Tegucigalpa',
})

export default function CashCollectionsCard({ user, admin = false }: { user: User; admin?: boolean }) {
  const [collections, setCollections] = useState<Collection[] | null>(null)
  const [confirming, setConfirming] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [wallet, setWallet] = useState<Wallet | null>(null)
  const [filter, setFilter] = useState('TODOS')
<<<<<<< Updated upstream
  const [cashFilter, setCashFilter] = useState<'pending' | 'registered'>('pending')
=======
  const [cashTab, setCashTab] = useState<'PENDIENTES' | 'REGISTRADOS'>(admin ? 'REGISTRADOS' : 'PENDIENTES')
>>>>>>> Stashed changes
  const [walletOwner, setWalletOwner] = useState('')
  const [search, setSearch] = useState('')
  const [technicians, setTechnicians] = useState<Technician[] | null>(null)
  const [reload, setReload] = useState(0)
  const concepts = [...new Set(wallet?.movimientos.map(row => row.concepto))]
  const activeFilter = concepts.includes(filter) ? filter : 'TODOS'
  const movements = wallet?.movimientos.filter(row => activeFilter === 'TODOS' || row.concepto === activeFilter)
  const registeredCount = collections?.filter(row => row.registrado_en).length ?? 0
  const visibleCollections = admin ? collections : collections?.filter(row =>
    Boolean(row.registrado_en) === (cashFilter === 'registered')
  )
  const movementPage = useRecordPage(movements ?? [], `${walletOwner}:${activeFilter}`)
  const cashPage = useRecordPage(visibleCollections ?? [], cashFilter)

  useEffect(() => {
    let active = true
    api<{ cobros: Collection[] }>(admin ? '/admin/cash-collections' : ownerPath, user)
      .then(data => { if (active) setCollections(data.cobros) })
      .catch(err => { if (active) setError(errorMessage(err)) })
    if (!admin) {
      api<Wallet>(walletPath, user)
        .then(data => { if (active) setWallet(data) })
        .catch(err => { if (active) setError(errorMessage(err)) })
    }
    return () => { active = false }
  }, [admin, user, reload])

  async function register(collection: Collection) {
    if (busy) return
    setBusy(true)
    setError('')
    try {
      const saved = await api<Collection>(`${ownerPath}/${encodeURIComponent(collection.solicitud_id)}`, user, undefined, 'POST')
      setCollections(rows => rows?.map(row =>
        row.solicitud_id === saved.solicitud_id && row.modalidad === saved.modalidad ? saved : row
      ) ?? null)
      setConfirming(null)
      setWallet(await api<Wallet>(walletPath, user))
    } catch (err) { setError(errorMessage(err)) }
    finally { setBusy(false) }
  }

  async function loadWallet(uid = '') {
    if (busy) return
    setBusy(true)
    setError('')
    try {
      const endpoint = uid ? `/admin/technicians/${encodeURIComponent(uid)}/wallet` : walletPath
      const [nextWallet, nextCollections] = await Promise.all([
        api<Wallet>(endpoint, user),
        !uid && !admin ? api<{ cobros: Collection[] }>(ownerPath, user) : Promise.resolve(null),
      ])
      setWallet(nextWallet)
      if (nextCollections) setCollections(nextCollections.cobros)
      if (uid !== walletOwner) setFilter('TODOS')
      setWalletOwner(uid)
    } catch (err) { setError(errorMessage(err)) }
    finally { setBusy(false) }
  }

  async function findTechnicians(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy || search.trim().length < 2) return
    setBusy(true)
    setError('')
    setTechnicians(null)
    try {
      const query = new URLSearchParams({ q: search.trim() })
      setTechnicians(await api<Technician[]>(`/admin/wallet/technicians?${query}`, user))
    } catch (err) { setError(errorMessage(err)) }
    finally { setBusy(false) }
  }

<<<<<<< Updated upstream
  return <section className="account-card wallet-card">
    {admin && <>
=======
  const pendingCollections = collections?.filter(c => !c.registrado_en) ?? []
  const registeredCollections = collections?.filter(c => Boolean(c.registrado_en)) ?? []
  const visibleCollections = admin
    ? (collections ?? [])
    : cashTab === 'PENDIENTES'
      ? pendingCollections
      : registeredCollections

  return <section className="account-card wallet-card">
    {admin && <div className="wallet-admin-search">
>>>>>>> Stashed changes
      <h2>Consultar billetera de un técnico</h2>
      <form className="wallet-search-form" onSubmit={findTechnicians}>
        <label className="field">Nombre del técnico
          <input value={search} minLength={2} maxLength={150} required
            onChange={event => setSearch(event.target.value)} />
        </label>
        <Button type="submit" className="button-outline button-sm" disabled={busy}>Buscar</Button>
      </form>
      {technicians?.length === 0 && <p role="status">No se encontraron técnicos con ese nombre.</p>}
      {!!technicians?.length && <ul className="wallet-tech-results" aria-label="Técnicos encontrados">
        {technicians.map(technician => <li key={technician.uid}>
          <Button type="button" className="button-outline button-sm" disabled={busy}
            onClick={() => void loadWallet(technician.uid)}>{technician.nombre}</Button>
        </li>)}
      </ul>}
    </div>}

    {wallet && <>
<<<<<<< Updated upstream
      <div className="wallet-card-heading">
        <h2>{wallet.titular ? `Billetera de ${wallet.titular}` : 'Saldos'}</h2>
        <Button type="button" className="button-outline" disabled={busy}
          onClick={() => void loadWallet(walletOwner)}>Actualizar billetera</Button>
      </div>
      <dl className="wallet-balances">
        <div><dt>Saldo disponible</dt><dd>{formatLempiras(wallet.saldo_disponible)}</dd></div>
        <div><dt>Cobros digitales retenidos</dt><dd>{formatLempiras(wallet.saldo_retenido_servicios)}</dd></div>
        <div><dt>Reservado para retiros</dt><dd>{formatLempiras(wallet.saldo_reservado)}</dd></div>
        <div><dt>Efectivo recibido</dt><dd>{formatLempiras(wallet.efectivo_recibido)}</dd></div>
        <div><dt>Comisiones pendientes</dt><dd>{formatLempiras(wallet.comisiones_pendientes)}</dd></div>
      </dl>
      <p>Los cobros digitales retenidos se liberan cuando el servicio se completa.</p>
      <div className="wallet-balance-status">
        <strong>{wallet.restriccion_financiera ? 'Restringido por saldo' : 'Sin restricción por saldo'}</strong>
        <p>Servicios en efectivo sin liquidar: {wallet.servicios_efectivo_sin_liquidar} de {wallet.limite_sin_liquidar}
          {wallet.limite_deuda && <> · Límite de deuda {formatLempiras(wallet.limite_deuda)}</>}
        </p>
      </div>
    </>}
    {admin && movements && <>
      <h3>Movimientos</h3>
      <label className="field">
        Concepto
        <select value={activeFilter} onChange={event => setFilter(event.currentTarget.value)}>
          <option value="TODOS">Todos</option>
          {concepts.map(concept => (
            <option key={concept} value={concept}>{concept}</option>
          ))}
        </select>
      </label>
      {movements.length === 0 && <p>Sin movimientos registrados.</p>}
      {movements.length > 0 && <ul className="wallet-movements">
        {movementPage.rows.map(row => (
          <li key={row.id}>
            <strong>{row.concepto}</strong> · {localDate.format(new Date(row.fecha))}
            {row.servicio && <> · {row.cliente_nombre || 'Cliente sin identificar'}</>}
            <div>Débito {formatLempiras(row.debito)} · Crédito {formatLempiras(row.credito)}
              {row.saldo !== null && <> · Saldo disponible {formatLempiras(row.saldo)}</>}
              {Number(row.deuda_generada) > 0 && <> · Deuda generada {formatLempiras(row.deuda_generada)}</>}
              {Number(row.deuda_liquidada) > 0 && <> · Deuda liquidada {formatLempiras(row.deuda_liquidada)}</>}
              {row.deuda_resultante != null && <> · Deuda restante {formatLempiras(row.deuda_resultante)}</>}
            </div>
          </li>
        ))}
      </ul>}
      <RecordPagination {...movementPage.pagination} />
    </>}
    <h2>Cobros en efectivo</h2>
    <p>El efectivo se recibe fuera de la plataforma.</p>
    {error && <p className="alert" role="alert">{error}</p>}
    {error && (collections === null || (!admin && wallet === null)) && (
      <Button type="button" className="button-outline" disabled={busy} onClick={() => {
        setError('')
        setReload(value => value + 1)
      }}>Reintentar carga</Button>
    )}
    {!admin && collections && (
      <label className="field">
        Estado del cobro
        <select value={cashFilter} onChange={event => {
          setCashFilter(event.currentTarget.value === 'registered' ? 'registered' : 'pending')
          setConfirming(null)
        }}>
          <option value="pending">Pendientes ({collections.length - registeredCount})</option>
          <option value="registered">Registrados ({registeredCount})</option>
        </select>
      </label>
    )}
    {visibleCollections?.length === 0 && (
      <p>{admin ? 'Sin cobros en efectivo para mostrar.' : cashFilter === 'pending' ? 'Sin cobros pendientes.' : 'Sin cobros registrados.'}</p>
    )}
    {collections === null && !error && <p role="status">Cargando cobros…</p>}
    <div className="cash-collection-list">
      {cashPage.rows.map(collection => {
        const key = `${collection.modalidad}:${collection.solicitud_id}`
        return <article key={key} className="cash-collection">
          <h3>{collection.cliente_nombre || 'Cliente sin identificar'}</h3>
          <p>{collection.modalidad === 'ABIERTA' ? 'Solicitud abierta' : 'Solicitud directa'}</p>
          <dl className="cash-collection-amounts">
            <div><dt>Cobro en efectivo</dt><dd>{formatLempiras(collection.efectivo)}</dd></div>
            {Number(collection.digital) > 0 && <div><dt>Digital</dt><dd>{formatLempiras(collection.digital)}</dd></div>}
            <div className="cash-collection-commission"><dt>Comisión total</dt><dd>{formatLempiras(collection.comision)}</dd></div>
            {collection.efectivo_ajuste && Number(collection.efectivo_ajuste) > 0 && (
              <div><dt>Ajuste en efectivo</dt><dd>{formatLempiras(collection.efectivo_ajuste)}</dd></div>
            )}
          </dl>
          {collection.registrado_en ? (
            <>
              <p>Registrado el {localDate.format(new Date(collection.registrado_en))}</p>
              {admin && collection.tecnico_uid && (
                <Button type="button" className="button-outline" disabled={busy} onClick={() => void loadWallet(collection.tecnico_uid!)}>
                  Consultar billetera del técnico
                </Button>
              )}
            </>
          ) : confirming === key ? (
            <>
              <p>Confirma que recibiste {formatLempiras(collection.efectivo)} en efectivo.</p>
              <div className="cash-collection-actions">
                <Button type="button" className="button-outline" disabled={busy} onClick={() => setConfirming(null)}>Cancelar</Button>
                <Button type="button" disabled={busy} onClick={() => void register(collection)}>Confirmar cobro</Button>
              </div>
            </>
          ) : !admin && (
            <Button type="button" className="button-outline cash-collection-register" disabled={busy} onClick={() => setConfirming(key)}>Registrar cobro</Button>
          )}
        </article>
      })}
    </div>
    <RecordPagination {...cashPage.pagination} />
=======
      <div className="card-header-row">
        <div className="card-title-group">
          <span className="step-icon"><WalletIcon size={18} /></span>
          <div>
            <h2>{wallet.titular ? `Billetera de ${wallet.titular}` : 'Billetera'}</h2>
            <p className="card-subtitle">
              {wallet.restriccion_financiera ? 'Restringido por saldo' : 'Sin restricción por saldo'}
              {' · '}Efectivo sin liquidar: {wallet.servicios_efectivo_sin_liquidar} de {wallet.limite_sin_liquidar}
              {wallet.limite_deuda && <> · Límite de deuda {formatLempiras(wallet.limite_deuda)}</>}
            </p>
          </div>
        </div>
        <Button type="button" className="button-outline button-sm" disabled={busy}
          onClick={() => void loadWallet(walletOwner)}>
          <RefreshCw size={14} />
          Actualizar billetera
        </Button>
      </div>

      <dl className="wallet-kpi-grid">
        <div className="wallet-kpi wallet-kpi--primary">
          <dt>Saldo disponible</dt>
          <dd>{formatLempiras(wallet.saldo_disponible)}</dd>
        </div>
        <div className="wallet-kpi">
          <dt>Cobros digitales retenidos</dt>
          <dd>{formatLempiras(wallet.saldo_retenido_servicios)}</dd>
        </div>
        <div className="wallet-kpi">
          <dt>Reservado para retiros</dt>
          <dd>{formatLempiras(wallet.saldo_reservado)}</dd>
        </div>
        <div className="wallet-kpi">
          <dt>Efectivo recibido</dt>
          <dd>{formatLempiras(wallet.efectivo_recibido)}</dd>
        </div>
        <div className="wallet-kpi">
          <dt>Comisiones pendientes</dt>
          <dd className={Number(wallet.comisiones_pendientes) > 0 ? 'metric-alert' : ''}>{formatLempiras(wallet.comisiones_pendientes)}</dd>
        </div>
      </dl>
      <p className="wallet-footnote">Los cobros digitales retenidos se liberan cuando el servicio se completa.</p>
    </>}

    <div className="wallet-subsection">
      <div className="wallet-subsection-header">
        <div className="wallet-subsection-title">
          <Banknote size={17} />
          <div>
            <h3>Cobros en efectivo</h3>
            <p>El efectivo se recibe fuera de la plataforma. Al confirmar un cobro pasa al historial de registrados.</p>
          </div>
        </div>
        {!admin && collections !== null && (
          <div className="cash-segmented" role="tablist" aria-label="Filtrar cobros en efectivo">
            <button
              type="button"
              role="tab"
              aria-selected={cashTab === 'PENDIENTES'}
              className={`cash-segmented-btn ${cashTab === 'PENDIENTES' ? 'cash-segmented-btn--active' : ''}`}
              onClick={() => setCashTab('PENDIENTES')}
            >
              Por registrar ({pendingCollections.length})
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={cashTab === 'REGISTRADOS'}
              className={`cash-segmented-btn ${cashTab === 'REGISTRADOS' ? 'cash-segmented-btn--active' : ''}`}
              onClick={() => setCashTab('REGISTRADOS')}
            >
              Registrados ({registeredCollections.length})
            </button>
          </div>
        )}
      </div>

      {error && <p className="alert" role="alert">{error}</p>}
      {collections === null && !error && <p role="status">Cargando cobros…</p>}
      {collections !== null && visibleCollections.length === 0 && (
        <p className="empty-inline">
          {admin
            ? 'Sin cobros en efectivo para mostrar.'
            : cashTab === 'PENDIENTES'
              ? 'No tienes cobros en efectivo pendientes por registrar.'
              : 'Aún no has registrado cobros en efectivo.'}
        </p>
      )}

      {visibleCollections.length > 0 && (
        <div className="ledger-list wallet-ledger-scroll">
          {visibleCollections.map(collection => {
            const key = `${collection.modalidad}:${collection.solicitud_id}`
            return <article key={key} className={`cash-row ${collection.registrado_en ? '' : 'cash-row--pending'}`}>
              <div className="cash-row-main">
                <div className="cash-row-title">
                  <strong>Servicio {collection.solicitud_id.slice(0, 8)}</strong>
                  <span className={`ledger-tag ${collection.registrado_en ? 'ledger-tag--aprobada' : 'ledger-tag--pendiente'}`}>
                    {collection.registrado_en ? 'Registrado' : 'Pendiente'}
                  </span>
                </div>
                <p className="cash-item-amounts">
                  Efectivo <strong>{formatLempiras(collection.efectivo)}</strong>
                  {' · '}Digital {formatLempiras(collection.digital)}
                  {' · '}Comisión {formatLempiras(collection.comision)}
                  {Number(collection.efectivo_ajuste) > 0 && <> · Ajuste {formatLempiras(collection.efectivo_ajuste!)}</>}
                </p>
                {collection.registrado_en && (
                  <span className="cash-item-meta">Registrado el {localDate.format(new Date(collection.registrado_en))}</span>
                )}
              </div>
              <div className="cash-row-action">
                {collection.registrado_en ? (
                  admin && collection.tecnico_uid && (
                    <Button type="button" className="button-outline button-sm" disabled={busy} onClick={() => void loadWallet(collection.tecnico_uid!)}>
                      Ver billetera
                    </Button>
                  )
                ) : confirming === key ? (
                  <div className="cash-row-confirm">
                    <span>¿Recibiste {formatLempiras(collection.efectivo)}?</span>
                    <div className="form-inline-actions">
                      <Button type="button" className="button-outline button-sm" disabled={busy} onClick={() => setConfirming(null)}>Cancelar</Button>
                      <Button type="button" className="button-sm" disabled={busy} onClick={() => void register(collection)}>Confirmar</Button>
                    </div>
                  </div>
                ) : !admin && (
                  <Button type="button" className="button-success button-sm" disabled={busy} onClick={() => setConfirming(key)}>Registrar cobro</Button>
                )}
              </div>
            </article>
          })}
        </div>
      )}
    </div>

    {wallet && (
      <div className="wallet-subsection">
        <div className="wallet-movements-header">
          <h3>Movimientos</h3>
          <label className="wallet-filter-inline">
            <span>Concepto</span>
            <select value={filter} onChange={event => setFilter(event.currentTarget.value)}>
              <option value="TODOS">Todos</option>
              {[...new Set(wallet.movimientos.map(row => row.concepto))].map(concept => (
                <option key={concept} value={concept}>{concept}</option>
              ))}
            </select>
          </label>
        </div>
        {wallet.movimientos.length === 0 && <p className="empty-inline">Sin movimientos registrados.</p>}
        {wallet.movimientos.length > 0 && (
          <ul className="ledger-list wallet-ledger-scroll">
            {wallet.movimientos.filter(row => filter === 'TODOS' || row.concepto === filter).map(row => (
              <li key={row.id} className="ledger-row">
                <div className="ledger-row-main">
                  <div className="ledger-row-title">
                    <strong>{row.concepto}</strong>
                    <span className="ledger-date">{localDate.format(new Date(row.fecha))}</span>
                    {row.servicio && <span className="ledger-service-id">Servicio {row.servicio.slice(0, 8)}</span>}
                  </div>
                  <div className="ledger-meta">
                    Débito {formatLempiras(row.debito)} · Crédito {formatLempiras(row.credito)}
                    {row.saldo !== null && <> · Saldo disponible <strong>{formatLempiras(row.saldo)}</strong></>}
                    {Number(row.deuda_generada) > 0 && <> · Deuda generada {formatLempiras(row.deuda_generada)}</>}
                    {Number(row.deuda_liquidada) > 0 && <> · Deuda liquidada {formatLempiras(row.deuda_liquidada)}</>}
                    {row.deuda_resultante != null && <> · Deuda restante {formatLempiras(row.deuda_resultante)}</>}
                  </div>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
    )}
>>>>>>> Stashed changes
  </section>
}
