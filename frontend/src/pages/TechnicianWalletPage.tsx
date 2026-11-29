import type { User } from 'firebase/auth'
import { ArrowLeft } from 'lucide-react'
import { Link, Navigate } from 'react-router-dom'
import Header from '../components/Header'
import { AccountStatus } from '../components/AccountStatus'
import CashCollectionsCard from '../components/CashCollectionsCard'
import { accountPath } from '../lib/accountPath'
import { useAccount } from '../lib/useAccount'

export default function TechnicianWalletPage({ user }: { user: User }) {
  const { state, retry } = useAccount(user)
  const profile = state.status === 'ready' ? state.profile : null

  if (profile?.roles.includes('ADMIN')) return <Navigate to="/admin" replace />
  if (profile && !profile.roles.includes('TECNICO')) {
    return <Navigate to={accountPath(profile.roles)} replace />
  }

  return (
    <div className="site">
      <Header authenticated name={profile?.nombre_completo} email={user.email} accountHref="/tecnico" />
      <main className="client-requests-page">
        <Link to="/tecnico" className="public-profile-back">
          <ArrowLeft size={18} aria-hidden="true" /> Volver al tablero
        </Link>
        <h1>Mi billetera</h1>
        {state.status === 'ready' ? <CashCollectionsCard user={user} /> : <AccountStatus state={state} retry={retry} />}
      </main>
    </div>
  )
}
