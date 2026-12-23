import { useCallback, useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  Utensils,
  Users,
  CalendarDays,
  IndianRupee,
  LogOut,
  RefreshCw,
  Save,
  CheckCircle2,
  AlertCircle,
  ClipboardList,
  ArrowUp,
  ArrowDown,
  Settings,
  ChevronLeft,
  ChevronRight,
  Clock,
  CheckCheck
} from 'lucide-react'
import { supabase } from '../../supabase'
import { useAuth } from '../../context/useAuth'
import DatePicker from '../../components/DatePicker'
import {
  TOTAL_MEMBERS,
  MEAL_RATES,
  ALL_ABSENT_REASON,
  money,
  getMealRate,
  localDate,
  parseDate,
  formatDate,
  formatWeekRange,
  makeSchedule,
  getWeekDays
} from '../../utils/messUtils'
import './DashboardTabs.css'

async function fetchCoreData() {
  const [profilesRes, rotationRes, settingsRes, closuresRes] = await Promise.all([
    supabase
      .from('profiles')
      .select('id, full_name, email, role, is_approved')
      .order('full_name'),
    supabase
      .from('cleaning_rotation_view')
      .select('user_id, position, full_name, email')
      .order('position'),
    supabase
      .from('cleaning_rotation_settings')
      .select('start_date')
      .eq('id', 1)
      .maybeSingle(),
    supabase
      .from('mess_closures')
      .select('start_date, end_date, reason')
      .order('start_date')
  ])

  if (profilesRes.error) throw profilesRes.error
  if (rotationRes.error) throw rotationRes.error
  if (settingsRes.error) throw settingsRes.error
  if (closuresRes.error) throw closuresRes.error

  const profiles = profilesRes.data || []

  return {
    approved: profiles.filter(item => item.role === 'member' && item.is_approved),
    pending: profiles.filter(item => item.role === 'member' && !item.is_approved),
    rotation: rotationRes.data || [],
    rotationStart: settingsRes.data?.start_date || '',
    closures: closuresRes.data || []
  }
}

async function fetchAttendanceForDate(date) {
  const { data, error } = await supabase
    .from('attendance')
    .select('user_id, attendance_type')
    .eq('attendance_date', date)

  if (error) throw error

  const map = {}
  ;(data || []).forEach(record => {
    map[record.user_id] = record.attendance_type
  })
  return map
}

export default function AdminDashboard() {
  const { user, profile } = useAuth()
  const navigate = useNavigate()

  const today = localDate()
  const [tab, setTab] = useState('attendance')
  const [attendanceDate, setAttendanceDate] = useState(today)
  const [dutyDate, setDutyDate] = useState(today)
  const [calendarAnchor, setCalendarAnchor] = useState(() => parseDate(today))
  const [weekDirection, setWeekDirection] = useState('fade')
  const [movedRow, setMovedRow] = useState({ userId: null, tick: 0 })

  const [members, setMembers] = useState([])
  const [pendingMembers, setPendingMembers] = useState([])
  const [attendance, setAttendance] = useState({})
  const [rotation, setRotation] = useState([])
  const [savedRotation, setSavedRotation] = useState([])
  const [startDate, setStartDate] = useState(today)
  const [savedStartDate, setSavedStartDate] = useState(today)
  const [closures, setClosures] = useState([])
  const [editRotation, setEditRotation] = useState(false)

  const [loading, setLoading] = useState(true)
  const [attendanceLoading, setAttendanceLoading] = useState(false)
  const [saving, setSaving] = useState(false)
  const [approvingId, setApprovingId] = useState(null)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')

  const applyCoreData = useCallback(core => {
    setMembers(core.approved)
    setPendingMembers(core.pending)
    setRotation(core.rotation)
    setSavedRotation(core.rotation)
    if (core.rotationStart) {
      setStartDate(core.rotationStart)
      setSavedStartDate(core.rotationStart)
    }
    setClosures(core.closures)
  }, [])

  // Initial load: fetch core data + today's attendance once.
  useEffect(() => {
    let cancelled = false

    async function init() {
      try {
        const [core, attendanceMap] = await Promise.all([
          fetchCoreData(),
          fetchAttendanceForDate(today)
        ])
        if (cancelled) return
        applyCoreData(core)
        setAttendance(attendanceMap)
      } catch (err) {
        if (cancelled) return
        console.error('Dashboard loading error:', err)
        setError(err.message || 'Could not load dashboard.')
      } finally {
        if (!cancelled) setLoading(false)
      }
    }

    init()
    return () => {
      cancelled = true
    }
  }, [applyCoreData, today])

  const refreshAll = useCallback(async () => {
    setError('')
    setAttendanceLoading(true)
    try {
      const [core, attendanceMap] = await Promise.all([
        fetchCoreData(),
        fetchAttendanceForDate(attendanceDate)
      ])
      applyCoreData(core)
      setAttendance(attendanceMap)
    } catch (err) {
      console.error('Dashboard refresh error:', err)
      setError(err.message || 'Could not refresh dashboard.')
    } finally {
      setAttendanceLoading(false)
    }
  }, [applyCoreData, attendanceDate])

  async function handleAttendanceDateChange(nextDate) {
    if (!nextDate) return
    setAttendanceDate(nextDate)
    setMessage('')
    setError('')
    setAttendanceLoading(true)
    try {
      const map = await fetchAttendanceForDate(nextDate)
      setAttendance(map)
    } catch (err) {
      console.error('Attendance fetch error:', err)
      setError(err.message || 'Could not load attendance for the selected date.')
    } finally {
      setAttendanceLoading(false)
    }
  }

  function applyBulkAttendance(type) {
    if (!members.length) return
    const next = {}
    members.forEach(member => {
      next[member.id] = type
    })
    setAttendance(next)
    setMessage('')
    setError('')
  }

  const attendanceStats = useMemo(() => {
    let full = 0
    let half = 0
    let absent = 0

    members.forEach(member => {
      if (attendance[member.id] === 'full') full++
      if (attendance[member.id] === 'half') half++
      if (attendance[member.id] === 'absent') absent++
    })

    const marked = full + half + absent

    return {
      full,
      half,
      absent,
      marked,
      total: full * MEAL_RATES.full + half * MEAL_RATES.half
    }
  }, [members, attendance])

  const weekDays = useMemo(() => getWeekDays(calendarAnchor), [calendarAnchor])
  const lastCalendarDate = weekDays[weekDays.length - 1]
  const scheduleEndDate = lastCalendarDate > dutyDate ? lastCalendarDate : dutyDate

  const schedule = useMemo(
    () => makeSchedule(rotation, startDate, closures, scheduleEndDate),
    [rotation, startDate, closures, scheduleEndDate]
  )

  const scheduleMap = useMemo(() => {
    const map = {}
    schedule.forEach(day => {
      map[day.date] = day
    })
    return map
  }, [schedule])

  const selectedDuty = scheduleMap[dutyDate]

  async function saveAttendance() {
    setSaving(true)
    setError('')
    setMessage('')

    try {
      if (members.length !== TOTAL_MEMBERS) {
        throw new Error(`There must be exactly ${TOTAL_MEMBERS} approved members.`)
      }

      const incomplete = members.filter(member => !attendance[member.id])
      if (incomplete.length) {
        throw new Error(
          `Please mark attendance for all ${TOTAL_MEMBERS} approved members (${incomplete.length} remaining).`
        )
      }

      const rows = members.map(member => ({
        user_id: member.id,
        attendance_date: attendanceDate,
        attendance_type: attendance[member.id],
        marked_by: user.id
      }))

      const { error: saveError } = await supabase
        .from('attendance')
        .upsert(rows, { onConflict: 'user_id,attendance_date' })

      if (saveError) throw saveError

      const allAbsent = members.every(member => attendance[member.id] === 'absent')

      if (allAbsent) {
        const { data: existing, error: findError } = await supabase
          .from('mess_closures')
          .select('id')
          .eq('start_date', attendanceDate)
          .eq('end_date', attendanceDate)
          .eq('reason', ALL_ABSENT_REASON)

        if (findError) throw findError

        if (!existing?.length) {
          const { error: closureError } = await supabase
            .from('mess_closures')
            .insert({
              start_date: attendanceDate,
              end_date: attendanceDate,
              reason: ALL_ABSENT_REASON,
              created_by: user.id
            })

          if (closureError) throw closureError
        }
      } else {
        const { error: deleteError } = await supabase
          .from('mess_closures')
          .delete()
          .eq('start_date', attendanceDate)
          .eq('end_date', attendanceDate)
          .eq('reason', ALL_ABSENT_REASON)

        if (deleteError) throw deleteError
      }

      setMessage(
        allAbsent
          ? 'Attendance saved. Cleaning rotation paused for this date.'
          : 'Attendance saved successfully.'
      )

      const core = await fetchCoreData()
      applyCoreData(core)
    } catch (err) {
      setError(err.message || 'Could not save attendance.')
    } finally {
      setSaving(false)
    }
  }

  async function approveMember(memberId) {
    setApprovingId(memberId)
    setError('')
    setMessage('')

    try {
      const { data, error: approvalError } = await supabase.functions.invoke(
        'approve-member',
        { body: { memberId } }
      )

      if (approvalError) throw approvalError
      if (!data?.success) {
        throw new Error(data?.error || 'Approval failed.')
      }

      setMessage('Member approved successfully.')
      const core = await fetchCoreData()
      applyCoreData(core)
    } catch (err) {
      setError(err.message || 'Could not approve member.')
    } finally {
      setApprovingId(null)
    }
  }

  function moveMember(index, direction) {
    const next = [...rotation]
    const target = index + direction
    if (target < 0 || target >= next.length) return

    const movedUserId = next[index].user_id
    ;[next[index], next[target]] = [next[target], next[index]]

    setRotation(
      next.map((member, i) => ({
        ...member,
        position: i + 1
      }))
    )
    setMovedRow(prev => ({ userId: movedUserId, tick: prev.tick + 1 }))
  }

  function cancelRotationEdit() {
    setRotation(savedRotation)
    setStartDate(savedStartDate)
    setEditRotation(false)
    setMessage('')
    setError('')
  }

  async function saveRotation() {
    setSaving(true)
    setError('')
    setMessage('')

    const backup = savedRotation

    try {
      if (members.length !== TOTAL_MEMBERS || rotation.length !== TOTAL_MEMBERS) {
        throw new Error(`The rotation must contain exactly ${TOTAL_MEMBERS} approved members.`)
      }

      // Temporary positions avoid unique-position conflicts during reordering.
      for (let i = 0; i < rotation.length; i++) {
        const { error: updateError } = await supabase
          .from('cleaning_rotation_members')
          .update({ position: 1000 + i })
          .eq('user_id', rotation[i].user_id)

        if (updateError) throw updateError
      }

      for (let i = 0; i < rotation.length; i++) {
        const { error: updateError } = await supabase
          .from('cleaning_rotation_members')
          .update({ position: i + 1 })
          .eq('user_id', rotation[i].user_id)

        if (updateError) throw updateError
      }

      const { error: settingsError } = await supabase
        .from('cleaning_rotation_settings')
        .upsert({
          id: 1,
          start_date: startDate,
          updated_at: new Date().toISOString(),
          updated_by: user.id
        })

      if (settingsError) throw settingsError

      setEditRotation(false)
      setMessage('Cleaning rotation saved successfully.')
      const core = await fetchCoreData()
      applyCoreData(core)
    } catch (err) {
      // Best-effort rollback so positions are not left in the 1000+ range.
      if (backup.length) {
        try {
          for (let i = 0; i < backup.length; i++) {
            await supabase
              .from('cleaning_rotation_members')
              .update({ position: 2000 + i })
              .eq('user_id', backup[i].user_id)
          }
          for (let i = 0; i < backup.length; i++) {
            await supabase
              .from('cleaning_rotation_members')
              .update({ position: backup[i].position ?? i + 1 })
              .eq('user_id', backup[i].user_id)
          }
        } catch (rollbackErr) {
          console.error('Rotation rollback failed:', rollbackErr)
        }
      }

      setRotation(backup)
      setError(err.message || 'Could not save rotation. Previous order restored.')
    } finally {
      setSaving(false)
    }
  }

  async function createInitialRotation() {
    setSaving(true)
    setError('')
    setMessage('')

    try {
      if (members.length !== TOTAL_MEMBERS) {
        throw new Error(`Exactly ${TOTAL_MEMBERS} approved members are required.`)
      }

      if (rotation.length) {
        throw new Error('A rotation already exists. Use Edit rotation order.')
      }

      const rows = members.map((member, index) => ({
        user_id: member.id,
        position: index + 1
      }))

      const { error: insertError } = await supabase
        .from('cleaning_rotation_members')
        .insert(rows)

      if (insertError) throw insertError

      const { error: settingsError } = await supabase
        .from('cleaning_rotation_settings')
        .upsert({
          id: 1,
          start_date: startDate,
          updated_at: new Date().toISOString(),
          updated_by: user.id
        })

      if (settingsError) throw settingsError

      setMessage('Initial rotation created successfully.')
      const core = await fetchCoreData()
      applyCoreData(core)
    } catch (err) {
      setError(err.message || 'Could not create rotation.')
    } finally {
      setSaving(false)
    }
  }

  function changeWeek(direction) {
    setWeekDirection(direction > 0 ? 'next' : 'prev')
    const nextDate = new Date(calendarAnchor)
    nextDate.setDate(nextDate.getDate() + direction * 7)
    setCalendarAnchor(nextDate)
    setDutyDate(localDate(nextDate))
  }

  function jumpToToday() {
    setWeekDirection('fade')
    setCalendarAnchor(parseDate(today))
    setDutyDate(today)
  }

  async function logout() {
    await supabase.auth.signOut()
    navigate('/login', { replace: true })
  }

  if (loading) {
    return (
      <div className="loading-screen">
        <div className="spinner" aria-hidden="true" />
        <span>Loading dashboard...</span>
      </div>
    )
  }

  return (
    <div className="admin-layout">
      <aside className="admin-sidebar">
        <div className="sidebar-top">
          <div className="admin-brand">
            <div className="brand-icon-small">
              <Utensils size={20} />
            </div>
            <div>
              <h2>Hostel Mess</h2>
              <span>ADMIN CONSOLE</span>
            </div>
          </div>

          <div className="sidebar-user-compact">
            <div className="user-avatar">
              {(profile?.full_name || 'A').charAt(0).toUpperCase()}
            </div>
            <button
              type="button"
              className="icon-logout-btn"
              onClick={logout}
              aria-label="Logout"
              title="Logout"
            >
              <LogOut size={16} />
            </button>
          </div>
        </div>

        <p className="sidebar-label">MAIN MENU</p>

        <nav className="sidebar-nav" aria-label="Admin sections">
          <button
            type="button"
            className={`sidebar-link ${tab === 'attendance' ? 'active' : ''}`}
            onClick={() => setTab('attendance')}
          >
            <CalendarDays size={18} />
            <span>Attendance</span>
            {pendingMembers.length > 0 && (
              <span className="nav-badge">{pendingMembers.length}</span>
            )}
          </button>

          <button
            type="button"
            className={`sidebar-link ${tab === 'duties' ? 'active' : ''}`}
            onClick={() => setTab('duties')}
          >
            <ClipboardList size={18} />
            <span>Cleaning Duties</span>
          </button>
        </nav>

        <div className="sidebar-bottom">
          <div className="admin-user">
            <div className="user-avatar">
              {(profile?.full_name || 'A').charAt(0).toUpperCase()}
            </div>
            <div className="admin-user-info">
              <strong>{profile?.full_name || 'Administrator'}</strong>
              <span>Administrator</span>
            </div>
          </div>

          <button type="button" className="logout-button" onClick={logout}>
            <LogOut size={16} /> Logout
          </button>
        </div>
      </aside>

      <main className="admin-main">
        <div className="admin-content">
          <header className="admin-header">
            <div>
              <h1>
                {tab === 'attendance' ? 'Attendance Management' : 'Cleaning Duties'}
              </h1>
              <p>Hostel Mess Management Dashboard</p>
            </div>

            <div className="header-date">
              <CalendarDays size={16} />
              <span>{formatDate(today)}</span>
            </div>
          </header>

          <section className="welcome-section">
            <div>
              <h2>
                {tab === 'attendance'
                  ? `Welcome back, ${profile?.full_name || 'Administrator'}`
                  : 'Cleaning duty rotation'}
              </h2>
              <p>
                {tab === 'attendance'
                  ? 'Mark daily meals, track collections, and approve new hostel members.'
                  : 'Manage the fixed vessel-cleaning rotation that pauses automatically on closed days.'}
              </p>
            </div>
            <div className="welcome-icon" aria-hidden="true">
              {tab === 'attendance' ? <Utensils size={26} /> : <ClipboardList size={26} />}
            </div>
          </section>

          {message && (
            <div className="alert alert-success" role="status">
              <CheckCircle2 size={17} />
              <span>{message}</span>
            </div>
          )}

          {error && (
            <div className="alert alert-error" role="alert">
              <AlertCircle size={17} />
              <span>{error}</span>
            </div>
          )}

          {tab === 'attendance' && (
            <div key="attendance" className="tab-panel-enter">
              <section className="stats-grid" aria-label="Attendance summary">
                <div className="stat-card">
                  <div className="stat-icon green">
                    <Users size={19} />
                  </div>
                  <span>Approved members</span>
                  <strong>
                    {members.length}
                    <small className="stat-denom">/{TOTAL_MEMBERS}</small>
                  </strong>
                  <small>Active mess roster</small>
                </div>

                <div className="stat-card">
                  <div className="stat-icon green">
                    <CheckCircle2 size={19} />
                  </div>
                  <span>Full day</span>
                  <strong>{attendanceStats.full}</strong>
                  <small>{money(MEAL_RATES.full)} per member</small>
                </div>

                <div className="stat-card">
                  <div className="stat-icon orange">
                    <Clock size={19} />
                  </div>
                  <span>Half day</span>
                  <strong>{attendanceStats.half}</strong>
                  <small>{money(MEAL_RATES.half)} per member</small>
                </div>

                <div className="stat-card">
                  <div className="stat-icon blue">
                    <IndianRupee size={19} />
                  </div>
                  <span>Selected day total</span>
                  <strong>{money(attendanceStats.total)}</strong>
                  <small>
                    {attendanceStats.marked}/{members.length} marked
                  </small>
                </div>
              </section>

              <section className="panel">
                <div className="panel-heading">
                  <div>
                    <h2>Daily attendance</h2>
                    <p>
                      Full day {money(MEAL_RATES.full)} · Half day {money(MEAL_RATES.half)} · Absent {money(MEAL_RATES.absent)}
                    </p>
                  </div>
                  <button
                    type="button"
                    className="btn btn-outline"
                    onClick={refreshAll}
                    disabled={attendanceLoading || saving}
                  >
                    <RefreshCw size={15} className={attendanceLoading ? 'spin' : ''} />
                    Refresh
                  </button>
                </div>

                <div className="toolbar">
                  <DatePicker
                    id="admin-attendance-date"
                    value={attendanceDate}
                    onChange={handleAttendanceDateChange}
                    disabled={attendanceLoading || saving}
                    placeholder="Select date"
                  />

                  <div className="quick-fill" role="group" aria-label="Quick mark all">
                    <span className="quick-fill-label">
                      <CheckCheck size={14} /> Mark all:
                    </span>
                    <button
                      type="button"
                      className="chip chip-full"
                      onClick={() => applyBulkAttendance('full')}
                      disabled={!members.length || attendanceLoading || saving}
                    >
                      Full
                    </button>
                    <button
                      type="button"
                      className="chip chip-half"
                      onClick={() => applyBulkAttendance('half')}
                      disabled={!members.length || attendanceLoading || saving}
                    >
                      Half
                    </button>
                    <button
                      type="button"
                      className="chip chip-absent"
                      onClick={() => applyBulkAttendance('absent')}
                      disabled={!members.length || attendanceLoading || saving}
                    >
                      Absent
                    </button>
                  </div>
                </div>

                <div className={`table-wrap ${attendanceLoading ? 'is-dimmed' : ''}`}>
                  <table className="data-table responsive-table">
                    <thead>
                      <tr>
                        <th>MEMBER</th>
                        <th>EMAIL</th>
                        <th>ATTENDANCE</th>
                        <th className="text-right">AMOUNT</th>
                      </tr>
                    </thead>
                    <tbody>
                      {members.map(member => {
                        const type = attendance[member.id]
                        const amount = getMealRate(type)

                        return (
                          <tr key={member.id}>
                            <td data-label="Member">
                              <div className="member-cell">
                                <div className="member-avatar">
                                  {(member.full_name || 'M').charAt(0).toUpperCase()}
                                </div>
                                <div className="member-meta">
                                  <strong>{member.full_name}</strong>
                                  <small className="mobile-only-email">{member.email}</small>
                                </div>
                              </div>
                            </td>
                            <td data-label="Email" className="hide-on-mobile text-muted">
                              {member.email}
                            </td>
                            <td data-label="Attendance">
                              <select
                                className={`attendance-select ${type || ''}`}
                                value={type || ''}
                                onChange={event =>
                                  setAttendance(previous => ({
                                    ...previous,
                                    [member.id]: event.target.value
                                  }))
                                }
                                disabled={attendanceLoading || saving}
                                aria-label={`Attendance for ${member.full_name}`}
                              >
                                <option value="">Select status</option>
                                <option value="full">Full day</option>
                                <option value="half">Half day</option>
                                <option value="absent">Absent</option>
                              </select>
                            </td>
                            <td data-label="Amount" className="amount-cell text-right">
                              {type ? money(amount) : '—'}
                            </td>
                          </tr>
                        )
                      })}

                      {members.length === 0 && (
                        <tr>
                          <td colSpan="4" className="empty-state">
                            No approved members found.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>

                <div className="panel-footer">
                  <div className="footer-summary">
                    <span>Full: <strong>{attendanceStats.full}</strong></span>
                    <span>Half: <strong>{attendanceStats.half}</strong></span>
                    <span>Absent: <strong>{attendanceStats.absent}</strong></span>
                    <span>Total: <strong>{money(attendanceStats.total)}</strong></span>
                  </div>
                  <button
                    type="button"
                    className="btn btn-primary"
                    disabled={saving || attendanceLoading}
                    onClick={saveAttendance}
                  >
                    <Save size={16} />
                    {saving ? 'Saving...' : 'Save attendance'}
                  </button>
                </div>
              </section>

              <section className="panel">
                <div className="panel-heading">
                  <div>
                    <h2>Pending member approvals</h2>
                    <p>Review and approve new hostel registrations.</p>
                  </div>
                  <span className="pill pill-warning">
                    {pendingMembers.length} pending
                  </span>
                </div>

                {pendingMembers.length === 0 ? (
                  <div className="empty-inline">
                    <CheckCircle2 size={18} />
                    <span>All caught up — no pending approvals.</span>
                  </div>
                ) : (
                  <div className="list-rows">
                    {pendingMembers.map(member => (
                      <div className="list-row" key={member.id}>
                        <div className="member-cell">
                          <div className="member-avatar avatar-neutral">
                            {(member.full_name || 'M').charAt(0).toUpperCase()}
                          </div>
                          <div>
                            <strong>{member.full_name}</strong>
                            <small>{member.email}</small>
                          </div>
                        </div>
                        <button
                          type="button"
                          className="btn btn-primary btn-sm"
                          disabled={approvingId === member.id}
                          onClick={() => approveMember(member.id)}
                        >
                          <CheckCircle2 size={15} />
                          {approvingId === member.id ? 'Approving...' : 'Approve'}
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </section>
            </div>
          )}

          {tab === 'duties' && (
            <div key="duties" className="tab-panel-enter">
              <section className="panel">
                <div className="panel-heading">
                  <div>
                    <h2 className="heading-with-icon">
                      <Settings size={18} /> Rotation settings
                    </h2>
                    <p>The rotation advances only on operating days.</p>
                  </div>
                </div>

                <div className="toolbar">
                  <div className="field-inline">
                    <DatePicker
                      id="rotation-start-date"
                      label="First operating date"
                      value={startDate}
                      onChange={nextDate => {
                        if (nextDate) setStartDate(nextDate)
                      }}
                      disabled={saving || (rotation.length > 0 && !editRotation)}
                      placeholder="Select start date"
                    />
                  </div>

                  {!rotation.length ? (
                    <button
                      type="button"
                      className="btn btn-primary"
                      disabled={saving || members.length !== TOTAL_MEMBERS}
                      onClick={createInitialRotation}
                    >
                      <Save size={16} /> Create {TOTAL_MEMBERS}-member rotation
                    </button>
                  ) : editRotation ? (
                    <div className="btn-group">
                      <button
                        type="button"
                        className="btn btn-outline"
                        onClick={cancelRotationEdit}
                        disabled={saving}
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        className="btn btn-primary"
                        disabled={saving}
                        onClick={saveRotation}
                      >
                        <Save size={16} />
                        {saving ? 'Saving...' : 'Save new order'}
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      className="btn btn-outline"
                      onClick={() => {
                        setEditRotation(true)
                        setMessage('')
                        setError('')
                      }}
                    >
                      <Settings size={15} /> Edit rotation order
                    </button>
                  )}
                </div>

                {members.length !== TOTAL_MEMBERS && (
                  <p className="panel-note">
                    There are currently {members.length} approved members. Exactly{' '}
                    {TOTAL_MEMBERS} are required to create or update the rotation.
                  </p>
                )}
              </section>

              <section className="panel">
                <div className="panel-heading">
                  <div>
                    <h2>Cleaning duty calendar</h2>
                    <p>Select a date to see who is assigned for vessel cleaning.</p>
                  </div>
                  <div className="btn-group">
                    <button
                      type="button"
                      className="btn btn-outline btn-sm"
                      onClick={jumpToToday}
                    >
                      Today
                    </button>
                    <button
                      type="button"
                      className="btn btn-outline btn-sm"
                      onClick={refreshAll}
                      disabled={attendanceLoading}
                    >
                      <RefreshCw size={14} className={attendanceLoading ? 'spin' : ''} />
                      Refresh
                    </button>
                  </div>
                </div>

                <div className="calendar-header">
                  <button
                    type="button"
                    className="calendar-nav calendar-nav-prev"
                    onClick={() => changeWeek(-1)}
                    aria-label="Previous week"
                  >
                    <ChevronLeft size={19} />
                  </button>
                  <h3 key={weekDays[0]}>{formatWeekRange(weekDays)}</h3>
                  <button
                    type="button"
                    className="calendar-nav calendar-nav-next"
                    onClick={() => changeWeek(1)}
                    aria-label="Next week"
                  >
                    <ChevronRight size={19} />
                  </button>
                </div>

                <div
                  key={weekDays[0]}
                  className={`calendar-week-grid slide-${weekDirection}`}
                >
                  {weekDays.map((date, idx) => {
                    const day = scheduleMap[date]
                    const isSelected = date === dutyDate
                    const isToday = date === today

                    return (
                      <button
                        type="button"
                        key={date}
                        style={{ '--day-index': idx }}
                        className={[
                          'calendar-day',
                          isSelected ? 'selected' : '',
                          isToday ? 'today' : '',
                          day?.closed ? 'closed' : '',
                          day?.member ? 'has-duty' : ''
                        ]
                          .filter(Boolean)
                          .join(' ')}
                        onClick={() => {
                          setDutyDate(date)
                          setCalendarAnchor(parseDate(date))
                        }}
                      >
                        <small className="calendar-weekday">
                          {parseDate(date).toLocaleDateString('en-IN', {
                            weekday: 'short'
                          })}
                        </small>
                        <span className="calendar-num">{parseDate(date).getDate()}</span>
                        {day?.closed && <small className="calendar-tag">Closed</small>}
                        {day?.member && (
                          <small className="calendar-tag">
                            {day.member.full_name?.split(' ')[0] || 'Assigned'}
                          </small>
                        )}
                      </button>
                    )
                  })}
                </div>

                <div className="calendar-legend">
                  <span><i className="legend-dot duty-dot" /> Duty assigned</span>
                  <span><i className="legend-dot closed-dot" /> Mess closed</span>
                  <span><i className="legend-dot selected-dot" /> Selected date</span>
                </div>

                <div key={dutyDate} className="selected-duty-card">
                  <span className="selected-duty-date">{formatDate(dutyDate)}</span>

                  {!rotation.length ? (
                    <p>Create the rotation first to see assignments.</p>
                  ) : dutyDate < startDate ? (
                    <p>The rotation has not started on this date.</p>
                  ) : !selectedDuty ? (
                    <p>No assignment is available for this date.</p>
                  ) : selectedDuty.closed ? (
                    <>
                      <strong className="closed-text">Mess closed</strong>
                      <p>No vessel-cleaning duty scheduled. Rotation turn is preserved.</p>
                    </>
                  ) : (
                    <>
                      <strong>{selectedDuty.member?.full_name}</strong>
                      <p>{selectedDuty.member?.email}</p>
                      <span className="pill pill-success">Cleaning duty assigned</span>
                    </>
                  )}
                </div>
              </section>

              <section className="panel">
                <div className="panel-heading">
                  <div>
                    <h2>Fixed rotation order</h2>
                    <p>The order stays unchanged unless edited by the administrator.</p>
                  </div>
                  <span className="pill pill-neutral">
                    {rotation.length} members
                  </span>
                </div>

                {rotation.length === 0 ? (
                  <p className="panel-note">The cleaning rotation has not been created yet.</p>
                ) : (
                  <div className="list-rows">
                    {rotation.map((member, index) => {
                      const isMoved = movedRow.userId === member.user_id
                      return (
                        <div
                          className={`list-row ${isMoved ? 'is-moved' : ''}`}
                          key={isMoved ? `${member.user_id}-${movedRow.tick}` : member.user_id}
                        >
                          <div className="member-cell">
                            <div className="member-avatar avatar-position">
                              {index + 1}
                            </div>
                            <div>
                              <strong>{member.full_name}</strong>
                              <small>{member.email}</small>
                            </div>
                          </div>

                          {editRotation && (
                            <div className="order-buttons">
                              <button
                                type="button"
                                disabled={index === 0 || saving}
                                onClick={() => moveMember(index, -1)}
                                aria-label={`Move ${member.full_name} up`}
                              >
                                <ArrowUp size={16} />
                              </button>
                              <button
                                type="button"
                                disabled={index === rotation.length - 1 || saving}
                                onClick={() => moveMember(index, 1)}
                                aria-label={`Move ${member.full_name} down`}
                              >
                                <ArrowDown size={16} />
                              </button>
                            </div>
                          )}
                        </div>
                      )
                    })}
                  </div>
                )}

                {editRotation && (
                  <div className="panel-footer">
                    <span className="text-muted text-sm">
                      Reorder members above, then save to apply changes.
                    </span>
                    <div className="btn-group">
                      <button
                        type="button"
                        className="btn btn-outline"
                        disabled={saving}
                        onClick={cancelRotationEdit}
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        className="btn btn-primary"
                        disabled={saving}
                        onClick={saveRotation}
                      >
                        <Save size={16} />
                        {saving ? 'Saving...' : 'Save new order'}
                      </button>
                    </div>
                  </div>
                )}
              </section>
            </div>
          )}
        </div>
      </main>
    </div>
  )
}
