import { useCallback, useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  CalendarDays,
  IndianRupee,
  LogOut,
  RefreshCw,
  Utensils,
  ClipboardList,
  CheckCircle2,
  Clock,
  ChevronLeft,
  ChevronRight,
  Bell,
  AlertCircle,
  Ban
} from 'lucide-react'
import { supabase } from '../../supabase'
import { useAuth } from '../../context/useAuth'
import DatePicker from '../../components/DatePicker'
import {
  MEAL_RATES,
  money,
  getMealRate,
  localDate,
  parseDate,
  addDays,
  formatDate,
  formatWeekRange,
  makeSchedule,
  getWeekDays
} from '../../utils/messUtils'
import '../admin/DashboardTabs.css'

async function fetchMemberDashboard(userId, startDate, endDate) {
  const [attendanceRes, rotationRes, settingsRes, closuresRes] = await Promise.all([
    supabase
      .from('attendance')
      .select('attendance_date, attendance_type')
      .eq('user_id', userId)
      .gte('attendance_date', startDate)
      .lte('attendance_date', endDate)
      .order('attendance_date', { ascending: false }),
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

  if (attendanceRes.error) throw attendanceRes.error
  if (rotationRes.error) throw rotationRes.error
  if (settingsRes.error) throw settingsRes.error
  if (closuresRes.error) throw closuresRes.error

  return {
    attendance: attendanceRes.data || [],
    rotation: rotationRes.data || [],
    rotationStart: settingsRes.data?.start_date || '',
    closures: closuresRes.data || []
  }
}

export default function MemberDashboard() {
  const { user, profile } = useAuth()
  const userId = user?.id
  const navigate = useNavigate()

  const today = localDate()
  const [tab, setTab] = useState('attendance')
  const [startDate, setStartDate] = useState(() => addDays(today, -9))
  const [endDate, setEndDate] = useState(today)
  const [attendance, setAttendance] = useState([])

  const [rotation, setRotation] = useState([])
  const [rotationStart, setRotationStart] = useState('')
  const [closures, setClosures] = useState([])

  const [calendarAnchor, setCalendarAnchor] = useState(() => parseDate(today))
  const [selectedDate, setSelectedDate] = useState(today)
  const [weekDirection, setWeekDirection] = useState('fade')

  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [error, setError] = useState('')
  const [reminderMessage, setReminderMessage] = useState('')

  const applyData = useCallback(data => {
    setAttendance(data.attendance)
    setRotation(data.rotation)
    setRotationStart(data.rotationStart)
    setClosures(data.closures)
  }, [])

  useEffect(() => {
    if (!userId) return
    let cancelled = false

    async function load() {
      try {
        const data = await fetchMemberDashboard(userId, startDate, endDate)
        if (cancelled) return
        applyData(data)
        setError('')
      } catch (err) {
        if (cancelled) return
        console.error('Member dashboard loading error:', err)
        setError(err.message || 'Could not load dashboard.')
      } finally {
        if (!cancelled) {
          setLoading(false)
          setRefreshing(false)
        }
      }
    }

    load()
    return () => {
      cancelled = true
    }
  }, [userId, startDate, endDate, applyData])

  async function handleRefresh() {
    if (!userId) return
    setRefreshing(true)
    setError('')
    try {
      const data = await fetchMemberDashboard(userId, startDate, endDate)
      applyData(data)
    } catch (err) {
      console.error('Member dashboard refresh error:', err)
      setError(err.message || 'Could not refresh dashboard.')
    } finally {
      setRefreshing(false)
    }
  }

  function applyQuickRange(range) {
    setEndDate(today)
    if (range === '7d') {
      setStartDate(addDays(today, -6))
    } else if (range === '30d') {
      setStartDate(addDays(today, -29))
    } else if (range === 'month') {
      const now = parseDate(today)
      setStartDate(localDate(new Date(now.getFullYear(), now.getMonth(), 1)))
    }
  }

  const stats = useMemo(() => {
    let full = 0
    let half = 0
    let absent = 0

    attendance.forEach(record => {
      if (record.attendance_type === 'full') full++
      if (record.attendance_type === 'half') half++
      if (record.attendance_type === 'absent') absent++
    })

    return {
      full,
      half,
      absent,
      total: full * MEAL_RATES.full + half * MEAL_RATES.half
    }
  }, [attendance])

  const weekDays = useMemo(() => getWeekDays(calendarAnchor), [calendarAnchor])
  const lastWeekDay = weekDays[weekDays.length - 1]
  const scheduleEndDate = lastWeekDay > today ? lastWeekDay : today

  const schedule = useMemo(
    () => makeSchedule(rotation, rotationStart, closures, scheduleEndDate),
    [rotation, rotationStart, closures, scheduleEndDate]
  )

  const scheduleMap = useMemo(() => {
    const map = {}
    schedule.forEach(day => {
      map[day.date] = day
    })
    return map
  }, [schedule])

  const selectedDuty = scheduleMap[selectedDate]
  const todayDuty = scheduleMap[today]
  const isAssignedToday = Boolean(
    todayDuty && !todayDuty.closed && todayDuty.member?.user_id === userId
  )

  // External side effect: browser Notification API only.
  useEffect(() => {
    if (!isAssignedToday || !userId) return
    if (!('Notification' in window) || Notification.permission !== 'granted') return

    const key = `cleaning-duty-${today}-${userId}`
    if (!localStorage.getItem(key)) {
      new Notification('Cleaning duty reminder', {
        body: 'You are assigned vessel cleaning duty today.'
      })
      localStorage.setItem(key, 'shown')
    }
  }, [isAssignedToday, today, userId])

  async function enableNotifications() {
    if (!('Notification' in window)) {
      setError('This browser does not support notifications.')
      return
    }

    const permission = await Notification.requestPermission()
    if (permission === 'granted') {
      setReminderMessage('Browser reminders enabled.')
      setError('')
    } else {
      setError('Notification permission was not granted.')
    }
  }

  function changeWeek(direction) {
    setWeekDirection(direction > 0 ? 'next' : 'prev')
    const nextDate = new Date(calendarAnchor)
    nextDate.setDate(nextDate.getDate() + direction * 7)
    setCalendarAnchor(nextDate)
    setSelectedDate(localDate(nextDate))
  }

  function jumpToToday() {
    setWeekDirection('fade')
    setCalendarAnchor(parseDate(today))
    setSelectedDate(today)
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
    <div className="member-shell">
      <header className="member-topbar">
        <div className="member-topbar-inner">
          <div className="member-brand-bar">
            <div className="brand-icon-small">
              <Utensils size={19} />
            </div>
            <div>
              <h1>Hostel Mess</h1>
              <p>Member portal</p>
            </div>
          </div>

          <div className="member-topbar-actions">
            <div className="member-identity">
              <div className="user-avatar">
                {(profile?.full_name || 'M').charAt(0).toUpperCase()}
              </div>
              <span>{profile?.full_name || 'Member'}</span>
            </div>

            <button
              type="button"
              className="btn btn-outline btn-sm"
              onClick={handleRefresh}
              disabled={refreshing}
            >
              <RefreshCw size={14} className={refreshing ? 'spin' : ''} />
              <span className="btn-label-desktop">Refresh</span>
            </button>

            <button
              type="button"
              className="btn btn-danger-outline btn-sm"
              onClick={logout}
            >
              <LogOut size={14} />
              <span className="btn-label-desktop">Logout</span>
            </button>
          </div>
        </div>
      </header>

      <main className="member-container">
        <nav className="segmented-tabs" aria-label="Member sections">
          <button
            type="button"
            className={tab === 'attendance' ? 'active' : ''}
            onClick={() => setTab('attendance')}
          >
            <CalendarDays size={16} />
            <span>Attendance &amp; Billing</span>
          </button>
          <button
            type="button"
            className={tab === 'duties' ? 'active' : ''}
            onClick={() => setTab('duties')}
          >
            <ClipboardList size={16} />
            <span>Cleaning Duties</span>
            {isAssignedToday && <span className="tab-dot" aria-label="Duty today" />}
          </button>
        </nav>

        {error && (
          <div className="alert alert-error" role="alert">
            <AlertCircle size={17} />
            <span>{error}</span>
          </div>
        )}

        {isAssignedToday && (
          <div className="alert alert-success" role="status">
            <CheckCircle2 size={17} />
            <span>You are assigned vessel cleaning duty today.</span>
          </div>
        )}

        {reminderMessage && !isAssignedToday && (
          <div className="alert alert-success" role="status">
            <Bell size={16} />
            <span>{reminderMessage}</span>
          </div>
        )}

        {tab === 'attendance' && (
          <div key="attendance" className="tab-panel-enter">
            <section className="panel">
              <div className="panel-heading">
                <div>
                  <h2>Attendance &amp; bill summary</h2>
                  <p>
                    Full day {money(MEAL_RATES.full)} · Half day {money(MEAL_RATES.half)} · Absent {money(MEAL_RATES.absent)}
                  </p>
                </div>
                <div className="quick-range">
                  <button type="button" className="chip" onClick={() => applyQuickRange('7d')}>
                    Last 7 days
                  </button>
                  <button type="button" className="chip" onClick={() => applyQuickRange('month')}>
                    This month
                  </button>
                  <button type="button" className="chip" onClick={() => applyQuickRange('30d')}>
                    30 days
                  </button>
                </div>
              </div>

              <div className="date-range-grid">
                <DatePicker
                  id="member-from-date"
                  label="From date"
                  value={startDate}
                  max={endDate}
                  onChange={next => {
                    if (next) setStartDate(next)
                  }}
                />

                <DatePicker
                  id="member-to-date"
                  label="To date"
                  value={endDate}
                  min={startDate}
                  max={today}
                  align="right"
                  onChange={next => {
                    if (next) setEndDate(next)
                  }}
                />
              </div>

              <div className="stats-grid stats-compact">
                <div className="stat-card">
                  <div className="stat-icon green">
                    <CheckCircle2 size={18} />
                  </div>
                  <span>Full days</span>
                  <strong>{stats.full}</strong>
                  <small>{money(stats.full * MEAL_RATES.full)}</small>
                </div>

                <div className="stat-card">
                  <div className="stat-icon orange">
                    <Clock size={18} />
                  </div>
                  <span>Half days</span>
                  <strong>{stats.half}</strong>
                  <small>{money(stats.half * MEAL_RATES.half)}</small>
                </div>

                <div className="stat-card">
                  <div className="stat-icon red">
                    <Ban size={18} />
                  </div>
                  <span>Absent days</span>
                  <strong>{stats.absent}</strong>
                  <small>{money(0)}</small>
                </div>

                <div className="stat-card">
                  <div className="stat-icon blue">
                    <IndianRupee size={18} />
                  </div>
                  <span>Total bill</span>
                  <strong>{money(stats.total)}</strong>
                  <small>{attendance.length} records</small>
                </div>
              </div>
            </section>

            <section className="panel">
              <div className="panel-heading">
                <div>
                  <h2>Attendance history</h2>
                  <p>Daily breakdown for the selected period.</p>
                </div>
                <span className="pill pill-neutral">{attendance.length} days</span>
              </div>

              {attendance.length === 0 ? (
                <div className="empty-inline">
                  <CalendarDays size={18} />
                  <span>No attendance records found for this date range.</span>
                </div>
              ) : (
                <div className="table-wrap">
                  <table className="data-table">
                    <thead>
                      <tr>
                        <th>DATE</th>
                        <th>STATUS</th>
                        <th className="text-right">AMOUNT</th>
                      </tr>
                    </thead>
                    <tbody>
                      {attendance.map(record => (
                        <tr key={record.attendance_date}>
                          <td>{formatDate(record.attendance_date)}</td>
                          <td>
                            <span className={`status-pill status-${record.attendance_type}`}>
                              {record.attendance_type}
                            </span>
                          </td>
                          <td className="amount-cell text-right">
                            {money(getMealRate(record.attendance_type))}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                    <tfoot>
                      <tr className="table-total-row">
                        <td colSpan="2">Total for selected range</td>
                        <td className="text-right">{money(stats.total)}</td>
                      </tr>
                    </tfoot>
                  </table>
                </div>
              )}
            </section>
          </div>
        )}

        {tab === 'duties' && (
          <div key="duties" className="tab-panel-enter">
            <section className={`panel ${isAssignedToday ? 'panel-highlight' : ''}`}>
              <div className="panel-heading">
                <div>
                  <h2>Today&apos;s cleaning duty</h2>
                  <p>{formatDate(today)}</p>
                </div>
                <button
                  type="button"
                  className="btn btn-outline btn-sm"
                  onClick={enableNotifications}
                >
                  <Bell size={14} /> Enable reminders
                </button>
              </div>

              {!rotation.length ? (
                <p className="panel-note">
                  The administrator has not created the rotation yet.
                </p>
              ) : !rotationStart || today < rotationStart ? (
                <p className="panel-note">
                  The cleaning rotation has not started yet.
                </p>
              ) : !todayDuty ? (
                <p className="panel-note">Today&apos;s assignment is not available.</p>
              ) : todayDuty.closed ? (
                <div className="today-duty-box is-closed">
                  <strong>Mess closed today</strong>
                  <span>
                    The rotation is paused. The next member&apos;s turn is preserved.
                  </span>
                </div>
              ) : (
                <div className="today-duty-box">
                  <strong>{todayDuty.member.full_name}</strong>
                  <a href={`mailto:${todayDuty.member.email}`}>
                    {todayDuty.member.email}
                  </a>
                  {isAssignedToday && (
                    <span className="pill pill-success">It&apos;s your turn today</span>
                  )}
                </div>
              )}

              <p className="panel-note">
                Browser reminders notify you while this site is open with notification
                permission enabled.
              </p>
            </section>

            <section className="panel">
              <div className="panel-heading">
                <div>
                  <h2>Cleaning duty calendar</h2>
                  <p>Tap a date to view the assigned member and contact email.</p>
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
                    onClick={handleRefresh}
                    disabled={refreshing}
                  >
                    <RefreshCw size={14} className={refreshing ? 'spin' : ''} />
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
                  return (
                    <button
                      type="button"
                      key={date}
                      style={{ '--day-index': idx }}
                      className={[
                        'calendar-day',
                        date === selectedDate ? 'selected' : '',
                        date === today ? 'today' : '',
                        day?.closed ? 'closed' : '',
                        day?.member ? 'has-duty' : ''
                      ]
                        .filter(Boolean)
                        .join(' ')}
                      onClick={() => {
                        setSelectedDate(date)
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

              <div key={selectedDate} className="selected-duty-card">
                <span className="selected-duty-date">{formatDate(selectedDate)}</span>

                {!rotation.length ? (
                  <p>The administrator has not created the rotation yet.</p>
                ) : selectedDate < rotationStart ? (
                  <p>The rotation had not started on this date.</p>
                ) : !selectedDuty ? (
                  <p>No assignment is available for this date.</p>
                ) : selectedDuty.closed ? (
                  <>
                    <strong className="closed-text">Mess closed</strong>
                    <p>The rotation was paused for this date.</p>
                  </>
                ) : (
                  <>
                    <strong>{selectedDuty.member?.full_name}</strong>
                    <p>
                      <a href={`mailto:${selectedDuty.member?.email}`}>
                        {selectedDuty.member?.email}
                      </a>
                    </p>
                    {selectedDuty.member?.user_id === userId && (
                      <span className="pill pill-success">
                        You are assigned on this date
                      </span>
                    )}
                  </>
                )}
              </div>
            </section>
          </div>
        )}
      </main>
    </div>
  )
}
