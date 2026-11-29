import { useCallback, useEffect, useState, type FormEvent } from 'react'
import type { User } from 'firebase/auth'
import { RefreshCw, Wallet } from 'lucide-react'
import { api, errorMessage } from '../lib/api'
import {
  bankAccountTypes, myPayoutsPath, payoutStatuses, requestMyPayout, saveMyBankAccount,
  validateBankAccountInput, validatePayoutRequestInput,
  type BankAccountType, type PayoutSummary,
} from '../lib/payouts'
import { formatLempiras } from '../lib/settlements'
import { Button, Field } from './ui'

export default function TechnicianPayoutCard({ user }: { user: User }) {
  const [data, setData] = useState<PayoutSummary | null>(null)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [busy, setBusy] = useState(false)
  const [refreshing, setRefreshing] = useState(false)

  // Cuenta bancaria privada (CA-01, CA-07)
  const [editingAccount, setEditingAccount] = useState(false)
  const [banco, setBanco] = useState('')
  const [tipoCuenta, setTipoCuenta] = useState<BankAccountType>('AHORRO')
  const [titular, setTitular] = useState('')
  const [numeroCuenta, setNumeroCuenta] = useState('')

  // Solicitud de desembolso (CA-01, CA-02, CA-03)
  const [importe, setImporte] = useState('')

  const load = useCallback(async (manual = false) => {
    if (manual) setRefreshing(true)
    try {
      setData(await api<PayoutSummary>(myPayoutsPath, user))
      setError('')
    } catch (err) { setError(errorMessage(err)) }
    finally { if (manual) setRefreshing(false) }
  }, [user])

  useEffect(() => { void load() }, [load])

  if (!data) return error ? <p className="alert" role="alert">{error}</p> : null

  const hasDebt = Number(data.deuda_vigente) > 0
  const showAccountForm = !data.cuenta_bancaria || editingAccount

  async function submitAccount(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy) return
    setNotice('')
    const problem = validateBankAccountInput({
      banco, tipo_cuenta: tipoCuenta, titular_nombre: titular, numero_cuenta: numeroCuenta,
    })
    if (problem) { setError(problem); return }
    setBusy(true)
    setError('')
    try {
      await saveMyBankAccount(user, {
        banco: banco.trim(),
        tipo_cuenta: tipoCuenta,
        titular_nombre: titular.trim(),
        numero_cuenta: numeroCuenta.trim(),
      })
      setNumeroCuenta('')
      setEditingAccount(false)
      setNotice('Cuenta bancaria guardada de forma cifrada. Solo se mostrará enmascarada.')
      await load()
    } catch (err) { setError(errorMessage(err)) }
    finally { setBusy(false) }
  }

  async function submitPayout(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy || !data) return
    setNotice('')
    const problem = validatePayoutRequestInput(importe, data)
    if (problem) { setError(problem); return }
    setBusy(true)
    setError('')
    try {
      const res = await requestMyPayout(user, importe)
      setImporte('')
      setNotice(
        `Solicitud registrada por ${formatLempiras(res.orden.importe)}. El importe quedó reservado en estado pendiente hasta que administración confirme la transferencia.`,
      )
      await load()
    } catch (err) { setError(errorMessage(err)) }
    finally { setBusy(false) }
  }

  return (
    <section className="account-card finance-card" aria-labelledby="payout-title">
      <div className="card-header-row">
        <div className="card-title-group">
          <span className="step-icon"><Wallet size={18} /></span>
          <div>
            <h2 id="payout-title">Retirar ganancias</h2>
            <p className="card-subtitle">Mínimo de retiro {formatLempiras(data.minimo_retiro)}</p>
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
          <span>Saldo libre</span>
          <strong className="metric-primary">{formatLempiras(data.saldo_libre)}</strong>
        </div>
        <div className="finance-metric">
          <span>Reservado</span>
          <strong>{formatLempiras(data.saldo_reservado)}</strong>
        </div>
        <div className="finance-metric">
          <span>Saldo contable</span>
          <strong>{formatLempiras(data.saldo_contable)}</strong>
        </div>
      </div>

      {data.cuenta_bancaria && !editingAccount && (
        <div className="bank-summary-box">
          <div className="bank-summary-info">
            <span className="bank-summary-label">Cuenta bancaria registrada</span>
            <strong>{data.cuenta_bancaria.banco} · {bankAccountTypes[data.cuenta_bancaria.tipo_cuenta]}</strong>
            <span className="bank-summary-meta">
              {data.cuenta_bancaria.cuenta_enmascarada} · Titular: {data.cuenta_bancaria.titular_nombre}
            </span>
          </div>
          <Button
            type="button"
            className="button-outline button-sm"
            onClick={() => {
              setBanco(data.cuenta_bancaria?.banco ?? '')
              setTipoCuenta(data.cuenta_bancaria?.tipo_cuenta ?? 'AHORRO')
              setTitular(data.cuenta_bancaria?.titular_nombre ?? '')
              setNumeroCuenta('')
              setEditingAccount(true)
            }}
          >
            Actualizar cuenta
          </Button>
        </div>
      )}

      {showAccountForm && (
        <form className="finance-form" onSubmit={submitAccount} noValidate>
          <div className="field-row">
            <Field label="Banco" value={banco} onChange={e => setBanco(e.target.value)} maxLength={80} />
            <div className="field">
              <label htmlFor="payout-account-type">Tipo de cuenta</label>
              <select
                id="payout-account-type"
                value={tipoCuenta}
                onChange={e => setTipoCuenta(e.target.value as BankAccountType)}
              >
                <option value="AHORRO">Ahorro</option>
                <option value="CHEQUES">Cheques</option>
              </select>
            </div>
          </div>
          <Field label="Nombre completo del titular" value={titular} onChange={e => setTitular(e.target.value)} maxLength={150} />
          <Field
            label="Número de cuenta bancaria"
            inputMode="numeric"
            autoComplete="off"
            value={numeroCuenta}
            onChange={e => setNumeroCuenta(e.target.value)}
            hint="Dato privado: se guarda cifrado y solo se muestra enmascarado fuera del trámite de transferencia."
          />
          <div className="form-inline-actions">
            <Button type="submit" disabled={busy}>{busy ? 'Guardando…' : 'Guardar cuenta bancaria'}</Button>
            {data.cuenta_bancaria && (
              <Button type="button" className="button-outline" onClick={() => setEditingAccount(false)}>
                Cancelar
              </Button>
            )}
          </div>
        </form>
      )}

      {hasDebt && (
        <p className="alert" role="alert">
          No puedes solicitar un desembolso mientras tengas comisiones pendientes ({formatLempiras(data.deuda_vigente)}).
        </p>
      )}

      {data.cuenta_bancaria && !hasDebt && (
        <form className="finance-form" onSubmit={submitPayout} noValidate>
          <Field
            label="Importe a retirar (L)"
            inputMode="decimal"
            value={importe}
            onChange={e => setImporte(e.target.value)}
            hint={`Mínimo ${formatLempiras(data.minimo_retiro)} · Disponible ${formatLempiras(data.saldo_libre)}.`}
          />
          <Button type="submit" disabled={busy || Number(data.saldo_libre) < Number(data.minimo_retiro)}>
            {busy ? 'Solicitando…' : 'Solicitar desembolso'}
          </Button>
        </form>
      )}

      {notice && <p className="success-alert" role="status">{notice}</p>}
      {error && <p className="alert" role="alert">{error}</p>}

      {data.ordenes.length > 0 && (
        <div className="ledger-block">
          <h3 className="ledger-heading">Solicitudes de desembolso</h3>
          <ul className="ledger-list" aria-label="Mis solicitudes de desembolso">
            {data.ordenes.map(order => (
              <li key={order.id} className="ledger-row">
                <div className="ledger-row-main">
                  <strong>{formatLempiras(order.importe)}</strong>
                  <span className="ledger-meta">
                    {order.banco} ({order.cuenta_enmascarada})
                    {order.referencia_transferencia && <> · Ref. {order.referencia_transferencia}</>}
                  </span>
                  {order.motivo_rechazo && <small className="ledger-note">Motivo de rechazo: {order.motivo_rechazo}</small>}
                </div>
                <span className={`ledger-tag ledger-tag--${order.estado.toLowerCase()}`}>
                  {payoutStatuses[order.estado]}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  )
}
