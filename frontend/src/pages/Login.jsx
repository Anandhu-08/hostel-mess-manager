import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import {
  LockKeyhole,
  Eye,
  EyeOff,
  Utensils,
  AlertCircle,
  ArrowRight
} from 'lucide-react'
import { supabase } from '../supabase'
import { useAuth } from '../context/useAuth'

export default function Login() {
  const navigate = useNavigate()
  const { profile, loading } = useAuth()

  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    if (loading || !profile) return

    navigate(
      profile.role === 'admin' ? '/admin' : '/member',
      { replace: true }
    )
  }, [profile, loading, navigate])

  async function handleLogin(e) {
    e.preventDefault()
    setError('')
    setSubmitting(true)

    try {
      const { error: loginError } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password
      })

      if (loginError) throw loginError
    } catch (err) {
      setError(
        err.message === 'Invalid login credentials'
          ? 'Invalid email or password. Please try again.'
          : err.message || 'Unable to sign in. Please try again.'
      )
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <main className="auth-page">
      <div className="auth-decoration decoration-one" />
      <div className="auth-decoration decoration-two" />

      <section className="auth-card">
        <div className="auth-brand">
          <div className="brand-icon">
            <Utensils size={26} />
          </div>
          <h1>Hostel Mess Manager</h1>
          <p>Attendance, billing &amp; cleaning duties — simplified.</p>
        </div>

        <div className="auth-divider" />

        <div className="auth-heading">
          <span className="auth-tag">WELCOME BACK</span>
          <h2>Sign in to your account</h2>
          <p>Enter your credentials to access your mess dashboard.</p>
        </div>

        <form onSubmit={handleLogin} className="auth-form">
          <div className="form-group">
            <label htmlFor="login-email">Email address</label>
            <input
              id="login-email"
              type="email"
              placeholder="name@example.com"
              value={email}
              onChange={e => setEmail(e.target.value)}
              autoComplete="email"
              required
              disabled={submitting}
            />
          </div>

          <div className="form-group">
            <label htmlFor="login-password">Password</label>
            <div className="password-wrapper">
              <input
                id="login-password"
                type={showPassword ? 'text' : 'password'}
                placeholder="Enter your password"
                value={password}
                onChange={e => setPassword(e.target.value)}
                autoComplete="current-password"
                required
                disabled={submitting}
              />
              <button
                type="button"
                className="password-toggle"
                onClick={() => setShowPassword(value => !value)}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
              >
                {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
              </button>
            </div>
          </div>

          {error && (
            <div className="alert alert-error" role="alert">
              <AlertCircle size={16} />
              <span>{error}</span>
            </div>
          )}

          <button
            type="submit"
            className="btn btn-primary auth-submit"
            disabled={submitting || loading}
          >
            {submitting ? 'Signing in...' : 'Sign in'}
            {!submitting && <ArrowRight size={17} />}
          </button>
        </form>

        <p className="auth-switch">
          Don&apos;t have an account? <Link to="/signup">Create account</Link>
        </p>

        <div className="auth-footer">
          <LockKeyhole size={14} />
          <span>Private access for hostel members only</span>
        </div>
      </section>

      <p className="auth-copyright">
        Hostel Mess Manager · Secure Member Portal
      </p>
    </main>
  )
}
