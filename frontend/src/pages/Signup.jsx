import { useState } from 'react'
import { Link } from 'react-router-dom'
import {
  Utensils,
  LockKeyhole,
  Eye,
  EyeOff,
  UserPlus,
  AlertCircle,
  CheckCircle2
} from 'lucide-react'
import { supabase } from '../supabase'

export default function Signup() {
  const [fullName, setFullName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')

  const [showPassword, setShowPassword] = useState(false)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')

  async function handleSignup(e) {
    e.preventDefault()
    setError('')
    setSuccess('')

    const trimmedName = fullName.trim()
    if (trimmedName.length < 2) {
      setError('Please enter your full name.')
      return
    }

    if (password.length < 6) {
      setError('Password must contain at least 6 characters.')
      return
    }

    if (password !== confirmPassword) {
      setError('Passwords do not match.')
      return
    }

    setLoading(true)

    try {
      const { data, error: signupError } = await supabase.auth.signUp({
        email: email.trim(),
        password,
        options: {
          data: {
            full_name: trimmedName
          }
        }
      })

      if (signupError) throw signupError

      if (!data.user) {
        throw new Error('Could not create your account. Please try again.')
      }

      if (data.session) {
        setSuccess(
          'Account created and signed in! Your account will be accessible once approved by the administrator.'
        )
      } else {
        setSuccess(
          'Registration submitted! Please verify your email address, then wait for administrator approval before signing in.'
        )
      }
      setFullName('')
      setEmail('')
      setPassword('')
      setConfirmPassword('')
    } catch (err) {
      setError(err.message || 'Registration failed. Please try again.')
    } finally {
      setLoading(false)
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
          <span className="auth-tag">NEW MEMBER</span>
          <h2>Create your account</h2>
          <p>Register to request access to the hostel mess portal.</p>
        </div>

        <form onSubmit={handleSignup} className="auth-form">
          <div className="form-group">
            <label htmlFor="signup-name">Full name</label>
            <input
              id="signup-name"
              type="text"
              placeholder="Enter your full name"
              value={fullName}
              onChange={e => setFullName(e.target.value)}
              required
              autoComplete="name"
              disabled={loading}
            />
          </div>

          <div className="form-group">
            <label htmlFor="signup-email">Email address</label>
            <input
              id="signup-email"
              type="email"
              placeholder="name@example.com"
              value={email}
              onChange={e => setEmail(e.target.value)}
              required
              autoComplete="email"
              disabled={loading}
            />
          </div>

          <div className="form-group">
            <label htmlFor="signup-password">Password</label>
            <div className="password-wrapper">
              <input
                id="signup-password"
                type={showPassword ? 'text' : 'password'}
                placeholder="At least 6 characters"
                value={password}
                onChange={e => setPassword(e.target.value)}
                required
                autoComplete="new-password"
                minLength={6}
                disabled={loading}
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

          <div className="form-group">
            <label htmlFor="signup-confirm">Confirm password</label>
            <input
              id="signup-confirm"
              type={showPassword ? 'text' : 'password'}
              placeholder="Re-enter your password"
              value={confirmPassword}
              onChange={e => setConfirmPassword(e.target.value)}
              required
              autoComplete="new-password"
              disabled={loading}
            />
          </div>

          {error && (
            <div className="alert alert-error" role="alert">
              <AlertCircle size={16} />
              <span>{error}</span>
            </div>
          )}

          {success && (
            <div className="alert alert-success" role="status">
              <CheckCircle2 size={16} />
              <span>{success}</span>
            </div>
          )}

          <button
            type="submit"
            className="btn btn-primary auth-submit"
            disabled={loading}
          >
            <UserPlus size={17} />
            {loading ? 'Creating account...' : 'Create account'}
          </button>
        </form>

        <p className="auth-switch">
          Already have an account? <Link to="/login">Sign in</Link>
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
