import { useEffect, useState, type FormEvent } from 'react'
import type { User } from 'firebase/auth'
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
  const [cashFilter, setCashFilter] = useState<'pending' | 'registered'>('pending')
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
      setWallet(await api<Wallet>(endpoint, user))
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

  return <section className="account-card wallet-card">
    {admin && <>
      <h2>Consultar billetera de un técnico</h2>
      <form onSubmit={findTechnicians}>
        <label className="field">Nombre del técnico
          <input value={search} minLength={2} maxLength={150} required
            onChange={event => setSearch(event.target.value)} />
        </label>
        <Button type="submit" className="button-outline" disabled={busy}>Buscar</Button>
      </form>
      {technicians?.length === 0 && <p role="status">No se encontraron técnicos con ese nombre.</p>}
      {!!technicians?.length && <ul aria-label="Técnicos encontrados">
        {technicians.map(technician => <li key={technician.uid}>
          <Button type="button" className="button-outline" disabled={busy}
            onClick={() => void loadWallet(technician.uid)}>{technician.nombre}</Button>
        </li>)}
      </ul>}
    </>}
    {wallet && <>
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
  </section>
}
