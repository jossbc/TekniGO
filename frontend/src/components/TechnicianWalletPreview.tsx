import { useEffect, useState } from 'react'
import type { User } from 'firebase/auth'
import { ArrowUpRight, Wallet } from 'lucide-react'
import { Link } from 'react-router-dom'
import { api } from '../lib/api'
import { formatLempiras } from '../lib/settlements'
import './CashCollectionsCard.css'

type WalletSummary = {
  saldo_disponible: string
  saldo_retenido_servicios: string
  comisiones_pendientes: string
}

export default function TechnicianWalletPreview({ user }: { user: User }) {
  const [summary, setSummary] = useState<WalletSummary | null>(null)
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    let active = true
    api<WalletSummary>('/users/me/wallet/summary', user)
      .then(data => { if (active) setSummary(data) })
      .catch(() => { if (active) setFailed(true) })
    return () => { active = false }
  }, [user])

  return (
    <section className="account-card wallet-preview">
      <span className="step-icon"><Wallet size={22} aria-hidden="true" /></span>
      <h2>Billetera</h2>
      {summary ? (
        <dl className="wallet-balances">
          <div><dt>Saldo disponible</dt><dd>{formatLempiras(summary.saldo_disponible)}</dd></div>
          <div><dt>Cobros retenidos</dt><dd>{formatLempiras(summary.saldo_retenido_servicios)}</dd></div>
          <div><dt>Comisiones pendientes</dt><dd>{formatLempiras(summary.comisiones_pendientes)}</dd></div>
        </dl>
      ) : (
        <p role="status">{failed ? 'El resumen no está disponible. Puedes volver a cargarlo desde el detalle.' : 'Cargando saldos…'}</p>
      )}
      <Link to="/tecnico/billetera">Ver detalle de billetera <ArrowUpRight size={15} aria-hidden="true" /></Link>
    </section>
  )
}
