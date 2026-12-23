import { useEffect, useState } from 'react'
import { supabase } from '../supabase'
import { AuthContext } from './useAuth'

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null)
  const [profile, setProfile] = useState(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    let active = true
    let initialized = false
    let latestRequest = 0

    async function loadProfile(currentUser) {
      const currentRequest = ++latestRequest

      if (!currentUser) {
        if (active && currentRequest === latestRequest) {
          setUser(null)
          setProfile(null)
        }
        return
      }

      setUser(currentUser)

      const { data, error } = await supabase
        .from('profiles')
        .select('id, full_name, email, role, is_approved')
        .eq('id', currentUser.id)
        .single()

      if (!active || currentRequest !== latestRequest) return

      if (error) {
        console.error('Profile loading error:', error.message)
        setProfile(null)
      } else {
        setProfile(data)
      }
    }

    async function initialize() {
      try {
        const { data, error } = await supabase.auth.getSession()

        if (error) throw error
        if (!active) return

        await loadProfile(data.session?.user ?? null)
      } catch (error) {
        console.error('Session initialization error:', error.message)

        if (active) {
          setUser(null)
          setProfile(null)
        }
      } finally {
        initialized = true
        if (active) setLoading(false)
      }
    }

    initialize()

    const {
      data: { subscription }
    } = supabase.auth.onAuthStateChange((event, session) => {
      if (!active) return

      // Avoid unnecessary profile reloads on token refresh.
      if (event === 'TOKEN_REFRESHED') {
        setUser(session?.user ?? null)
        return
      }

      // Defer database operations until the auth callback completes.
      setTimeout(async () => {
        if (!active) return
        if (!initialized && event !== 'SIGNED_OUT') return

        setLoading(true)

        try {
          await loadProfile(session?.user ?? null)
        } catch (error) {
          console.error('Authentication update error:', error.message)
        } finally {
          if (active) setLoading(false)
        }
      }, 0)
    })

    return () => {
      active = false
      latestRequest++
      subscription.unsubscribe()
    }
  }, [])

  return (
    <AuthContext.Provider value={{ user, profile, loading }}>
      {children}
    </AuthContext.Provider>
  )
}
