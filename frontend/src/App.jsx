import { Suspense, lazy } from 'react'
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom'
import { AuthProvider } from './context/AuthContext'
import { useAuth } from './context/useAuth'
import ProtectedRoute, { StatusNotice } from './components/ProtectedRoute'
import Login from './pages/Login'
import Signup from './pages/Signup'
import './App.css'

const AdminDashboard = lazy(() => import('./pages/admin/AdminDashboard'))
const MemberDashboard = lazy(() => import('./pages/member/MemberDashboard'))

function PageFallback() {
  return (
    <div className="loading-screen">
      <div className="spinner" aria-hidden="true" />
      <span>Loading...</span>
    </div>
  )
}

function HomeRedirect() {
  const { user, profile, loading } = useAuth()

  if (loading) {
    return <PageFallback />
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

  return (
    <Navigate
      to={profile.role === 'admin' ? '/admin' : '/member'}
      replace
    />
  )
}

function AppRoutes() {
  return (
    <Suspense fallback={<PageFallback />}>
      <Routes>
        <Route path="/login" element={<Login />} />
        <Route path="/signup" element={<Signup />} />

        <Route
          path="/admin"
          element={
            <ProtectedRoute requiredRole="admin">
              <AdminDashboard />
            </ProtectedRoute>
          }
        />

        <Route
          path="/member"
          element={
            <ProtectedRoute requiredRole="member">
              <MemberDashboard />
            </ProtectedRoute>
          }
        />

        <Route path="/" element={<HomeRedirect />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </Suspense>
  )
}

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <AppRoutes />
      </AuthProvider>
    </BrowserRouter>
  )
}
