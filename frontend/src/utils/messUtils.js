export const TOTAL_MEMBERS = 14

export const MEAL_RATES = {
  full: 110,
  half: 55,
  absent: 0
}

export const ALL_ABSENT_REASON = `All ${TOTAL_MEMBERS} members absent`

export const MAX_SCHEDULE_DAYS = 3660

export function money(value) {
  return `₹${Number(value || 0).toLocaleString('en-IN', {
    maximumFractionDigits: 0
  })}`
}

export function getMealRate(attendanceType) {
  return MEAL_RATES[attendanceType] ?? 0
}

export function localDate(date = new Date()) {
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

export function parseDate(value) {
  return new Date(`${value}T12:00:00`)
}

export function addDays(value, amount) {
  const date = parseDate(value)
  date.setDate(date.getDate() + amount)
  return localDate(date)
}

export function formatDate(value) {
  if (!value) return '—'
  return parseDate(value).toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'long',
    year: 'numeric'
  })
}

export function formatShortDate(value) {
  if (!value) return '—'
  return parseDate(value).toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric'
  })
}

export function formatWeekRange(weekDays) {
  if (!weekDays?.length) return ''
  const first = parseDate(weekDays[0])
  const last = parseDate(weekDays[weekDays.length - 1])
  const sameMonth = first.getMonth() === last.getMonth() && first.getFullYear() === last.getFullYear()

  if (sameMonth) {
    return `${first.getDate()}–${last.getDate()} ${last.toLocaleDateString('en-IN', {
      month: 'long',
      year: 'numeric'
    })}`
  }

  return `${first.toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short'
  })} – ${last.toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric'
  })}`
}

export function makeSchedule(rotation, startDate, closures, endDate) {
  if (!rotation?.length || !startDate || !endDate || endDate < startDate) {
    return []
  }

  const closedDates = new Set()

  ;(closures || []).forEach(closure => {
    if (!closure?.start_date || !closure?.end_date || closure.end_date < closure.start_date) {
      return
    }

    let date = closure.start_date
    let guard = 0

    while (date <= closure.end_date && guard < MAX_SCHEDULE_DAYS) {
      closedDates.add(date)
      date = addDays(date, 1)
      guard++
    }
  })

  const result = []
  let position = 0
  let guard = 0

  for (
    let date = startDate;
    date <= endDate && guard < MAX_SCHEDULE_DAYS;
    date = addDays(date, 1)
  ) {
    if (closedDates.has(date)) {
      result.push({ date, closed: true, member: null })
    } else {
      result.push({
        date,
        closed: false,
        member: rotation[position % rotation.length]
      })
      position++
    }
    guard++
  }

  return result
}

export function getWeekDays(anchorDate) {
  const date = new Date(anchorDate)
  const start = new Date(date.getFullYear(), date.getMonth(), date.getDate() - date.getDay())

  return Array.from({ length: 7 }, (_, index) => {
    const day = new Date(start)
    day.setDate(start.getDate() + index)
    return localDate(day)
  })
}
