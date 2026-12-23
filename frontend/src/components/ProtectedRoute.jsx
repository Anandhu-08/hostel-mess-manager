import { Navigate, useNavigate } from 'react-router-dom'
import { Clock, LogOut, ShieldAlert } from 'lucide-react'
import { supabase } from '../supabase'
import { useAuth } from '../context/useAuth'

export function StatusNotice({ icon = 'pending', title, description, details }) {
  const navigate = useNavigate()

  async function handleSignOut() {
    await supabase.auth.signOut()
    navigate('/login', { replace: true })
  }

  return (
    <main className="auth-page">
      <div className="auth-decoration decoration-one" />
      <div className="auth-decoration decoration-two" />
      <section className="status-card">
        <div className={`status-icon ${icon === 'error' ? 'is-error' : ''}`}>
          {icon === 'error' ? <ShieldAlert size={28} /> : <Clock size={28} />}
        </div>
        <h2>{title}</h2>
        <p>{description}</p>
        {details && <p className="status-note">{details}</p>}
        <button
          type="button"
          className="btn btn-outline status-action"
          onClick={handleSignOut}
        >
          <LogOut size={16} /> Sign out
        </button>
      </section>
    </main>
  )
}

export default function ProtectedRoute({ children, requiredRole }) {
  const { user, profile, loading } = useAuth()

  if (loading) {
    return (
      <div className="loading-screen">
        <div className="spinner" aria-hidden="true" />
        <span>Loading...</span>
      </div>
    )
  }

  if (!user) {
    return <Navigate to="/login" replace />
  }

  if (!profile) {
    return (
      <StatusNotice
        icon="error"
        title="Profile not found"
        description="Your account exists, but no mess profile was found for it."
        details="Please contact your hostel mess administrator or sign in with another account."
      />
    )
  }

  if (requiredRole && profile.role !== requiredRole) {
    return (
      <Navigate
        to={profile.role === 'admin' ? '/admin' : '/member'}
        replace
      />
    )
  }

  if (profile.role === 'member' && !profile.is_approved) {
    return (
      <StatusNotice
        icon="pending"
        title="Account pending approval"
        description="Your registration has been submitted and is waiting for administrator approval."
        details="Once approved, sign back in or refresh this page to access your dashboard."
      />
    )
  }

  return children
}
