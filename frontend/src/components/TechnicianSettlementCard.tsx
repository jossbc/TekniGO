import { useCallback, useEffect, useState, type FormEvent } from 'react'
import type { User } from 'firebase/auth'
import { Landmark, RefreshCw } from 'lucide-react'
import { api, errorMessage } from '../lib/api'
import {
  formatLempiras, mySettlementsPath, settlementStatuses, submitSettlement, validateSettlementInput,
  type SettlementSummary,
} from '../lib/settlements'
import { Button, Field } from './ui'
import { RecordPagination, useRecordPage } from './RecordPagination'

export default function TechnicianSettlementCard({ user }: { user: User }) {
  const [data, setData] = useState<SettlementSummary | null>(null)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [busy, setBusy] = useState(false)
  const [refreshing, setRefreshing] = useState(false)
  const [importe, setImporte] = useState('')
  const [referencia, setReferencia] = useState('')
  const [file, setFile] = useState<File | null>(null)
  const history = useRecordPage(data?.liquidaciones ?? [])

  const load = useCallback(async (manual = false) => {
    if (manual) setRefreshing(true)
    try {
      setData(await api<SettlementSummary>(mySettlementsPath, user))
      setError('')
    } catch (err) { setError(errorMessage(err)) }
    finally { if (manual) setRefreshing(false) }
  }, [user])

  useEffect(() => { void load() }, [load])

  if (!data) return error ? (
    <section className="account-card">
      <h2>Liquidar comisiones</h2>
      <p className="alert" role="alert">{error}</p>
      <Button type="button" className="button-outline" style={{ width: 'fit-content' }}
        onClick={() => { setError(''); void load() }}>Reintentar</Button>
    </section>
  ) : null
  const hasDebt = Number(data.deuda_vigente) > 0
  if (!hasDebt && !data.restriccion_financiera && !data.liquidaciones.length) return null

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = event.currentTarget
    if (busy || !data) return
    setNotice('')
    const problem = validateSettlementInput({ importe, referencia, file }, data)
    if (problem) { setError(problem); return }
    setBusy(true)
    setError('')
    try {
      await submitSettlement(user, importe, referencia, file as File)
      setImporte(''); setReferencia(''); setFile(null)
      form?.reset()
      setNotice('Enviamos tu comprobante. Tu deuda y tu restricción no cambian hasta que administración lo revise.')
      await load()
    } catch (err) { setError(errorMessage(err)) }
    finally { setBusy(false) }
  }

  return (
    <section className="account-card finance-card" aria-labelledby="settlement-title">
      <div className="card-header-row">
        <div className="card-title-group">
          <span className="step-icon"><Landmark size={18} /></span>
          <div>
            <h2 id="settlement-title">Liquidar comisiones</h2>
            <p className="card-subtitle">Estado de deuda por servicios en efectivo</p>
          </div>
        </div>
        <Button
          type="button"
          className="button-outline button-sm"
          disabled={busy || refreshing}
          onClick={() => void load(true)}
        >
          <RefreshCw size={14} />
          {refreshing ? 'Actualizando…' : 'Actualizar'}
        </Button>
      </div>

      <div className="finance-metrics-compact">
        <div className="finance-metric">
          <span>Deuda vigente</span>
          <strong className={hasDebt ? 'metric-alert' : ''}>{formatLempiras(data.deuda_vigente)}</strong>
        </div>
        {Number(data.importe_en_revision) > 0 && (
          <div className="finance-metric">
            <span>En revisión</span>
            <strong>{formatLempiras(data.importe_en_revision)}</strong>
          </div>
        )}
        <div className="finance-metric">
          <span>Efectivo sin liquidar</span>
          <strong>{data.servicios_efectivo_sin_liquidar}</strong>
        </div>
      </div>

      {data.restriccion_financiera && (
        <p className="alert" role="alert">
          Tu cuenta tiene una restricción financiera activa. Solo se retirará cuando administración apruebe la liquidación total de tu deuda.
        </p>
      )}
      {!hasDebt && !data.restriccion_financiera && data.liquidaciones.length > 0 && (
        <div className="info-note" role="status">
          <p>
            Tu deuda de comisiones está regularizada (L 0.00) y no tienes restricción financiera activa.
            {data.suspendido
              ? ' Tu cuenta mantiene una suspensión administrativa independiente.'
              : data.estado_verificacion && data.estado_verificacion !== 'VERIFICADO'
                ? ' Tu verificación técnica sigue pendiente de forma independiente.'
                : ''}
          </p>
          <p className="info-note-muted">
            Cuando tienes saldo disponible en tu billetera, las comisiones de trabajos en efectivo se compensan automáticamente desde ese saldo y no generan deuda pendiente.
          </p>
        </div>
      )}
      {hasDebt && (
        <form className="finance-form" onSubmit={submit} noValidate>
          <Field label="Importe pagado (L)" inputMode="decimal" value={importe} onChange={e => setImporte(e.target.value)} />
          <Field label="Número de referencia bancaria" value={referencia} onChange={e => setReferencia(e.target.value)} maxLength={64} />
          <Field
            label="Fotografía o captura del comprobante"
            type="file"
            accept={data.formatos_permitidos.join(',')}
            onChange={e => setFile(e.target.files?.[0] ?? null)}
            hint={`Formatos: ${data.formatos_texto}. Tamaño máximo: ${Math.round(data.tamano_maximo_bytes / 1024 / 1024)} MB. Se guarda cifrado y solo administración puede verlo.`}
          />
          <Button type="submit" disabled={busy}>{busy ? 'Enviando…' : 'Enviar comprobante'}</Button>
        </form>
      )}
      {notice && <p className="success-alert" role="status">{notice}</p>}
      {error && <p className="alert" role="alert">{error}</p>}
      {data.liquidaciones.length > 0 && (
<<<<<<< Updated upstream
        <ul aria-label="Mis liquidaciones">
          {history.rows.map(item => (
            <li key={item.id}>
              <strong>{formatLempiras(item.importe_declarado)}</strong> · Ref. {item.referencia} · {settlementStatuses[item.estado]}
              {item.importe_aplicado !== '0.00' && <> · Aplicado {formatLempiras(item.importe_aplicado)}</>}
              {item.observacion && <><br /><small>Observación: {item.observacion}</small></>}
            </li>
          ))}
        </ul>
=======
        <div className="ledger-block">
          <h3 className="ledger-heading">Historial de liquidaciones</h3>
          <ul className="ledger-list" aria-label="Mis liquidaciones">
            {data.liquidaciones.map(item => (
              <li key={item.id} className="ledger-row">
                <div className="ledger-row-main">
                  <strong>{formatLempiras(item.importe_declarado)}</strong>
                  <span className="ledger-meta">
                    Ref. {item.referencia}
                    {item.importe_aplicado !== '0.00' && <> · Aplicado {formatLempiras(item.importe_aplicado)}</>}
                  </span>
                  {item.observacion && <small className="ledger-note">Observación: {item.observacion}</small>}
                </div>
                <span className={`ledger-tag ledger-tag--${item.estado.toLowerCase()}`}>
                  {settlementStatuses[item.estado]}
                </span>
              </li>
            ))}
          </ul>
        </div>
>>>>>>> Stashed changes
      )}
      <RecordPagination {...history.pagination} />
    </section>
  )
}
