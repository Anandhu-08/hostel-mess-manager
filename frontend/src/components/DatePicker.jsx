import { useEffect, useMemo, useRef, useState } from 'react'
import {
  CalendarDays,
  ChevronDown,
  ChevronLeft,
  ChevronRight
} from 'lucide-react'
import { formatShortDate, localDate, parseDate } from '../utils/messUtils'

const WEEKDAYS = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa']

function buildMonthGrid(year, month) {
  const firstOfMonth = new Date(year, month, 1)
  const startDay = firstOfMonth.getDay()
  const daysInMonth = new Date(year, month + 1, 0).getDate()
  const prevMonthDays = new Date(year, month, 0).getDate()

  const cells = []

  // Trailing days from previous month
  for (let i = startDay - 1; i >= 0; i--) {
    const date = new Date(year, month - 1, prevMonthDays - i)
    cells.push({
      dateStr: localDate(date),
      day: date.getDate(),
      inMonth: false
    })
  }

  // Days in current month
  for (let d = 1; d <= daysInMonth; d++) {
    const date = new Date(year, month, d)
    cells.push({
      dateStr: localDate(date),
      day: d,
      inMonth: true
    })
  }

  // Leading days from next month to fill 6 rows cleanly (or 5 if exact)
  const totalCells = cells.length <= 35 ? 35 : 42
  const remaining = totalCells - cells.length
  for (let d = 1; d <= remaining; d++) {
    const date = new Date(year, month + 1, d)
    cells.push({
      dateStr: localDate(date),
      day: d,
      inMonth: false
    })
  }

  return cells
}

export default function DatePicker({
  value,
  onChange,
  min,
  max,
  disabled = false,
  label,
  placeholder = 'Select date',
  align = 'left',
  id
}) {
  const today = localDate()
  const [open, setOpen] = useState(false)
  const [viewMonth, setViewMonth] = useState(() => {
    const base = value ? parseDate(value) : new Date()
    return { year: base.getFullYear(), month: base.getMonth() }
  })
  const [monthDir, setMonthDir] = useState('fade')
  const containerRef = useRef(null)

  // Close on outside click or Escape key
  useEffect(() => {
    if (!open) return

    function handlePointerDown(event) {
      if (containerRef.current && !containerRef.current.contains(event.target)) {
        setOpen(false)
      }
    }

    function handleKeyDown(event) {
      if (event.key === 'Escape') {
        setOpen(false)
      }
    }

    document.addEventListener('mousedown', handlePointerDown)
    document.addEventListener('touchstart', handlePointerDown)
    document.addEventListener('keydown', handleKeyDown)

    return () => {
      document.removeEventListener('mousedown', handlePointerDown)
      document.removeEventListener('touchstart', handlePointerDown)
      document.removeEventListener('keydown', handleKeyDown)
    }
  }, [open])

  function toggleOpen() {
    if (disabled) return
    if (!open) {
      const base = value ? parseDate(value) : new Date()
      setViewMonth({ year: base.getFullYear(), month: base.getMonth() })
      setMonthDir('fade')
    }
    setOpen(prev => !prev)
  }

  function shiftMonth(delta) {
    setMonthDir(delta > 0 ? 'next' : 'prev')
    setViewMonth(prev => {
      const next = new Date(prev.year, prev.month + delta, 1)
      return { year: next.getFullYear(), month: next.getMonth() }
    })
  }

  function isDisabledDate(dateStr) {
    if (min && dateStr < min) return true
    if (max && dateStr > max) return true
    return false
  }

  function handleSelect(dateStr) {
    if (isDisabledDate(dateStr)) return
    onChange(dateStr)
    setOpen(false)
  }

  const cells = useMemo(
    () => buildMonthGrid(viewMonth.year, viewMonth.month),
    [viewMonth.year, viewMonth.month]
  )

  const monthLabel = useMemo(() => {
    return new Date(viewMonth.year, viewMonth.month, 1).toLocaleDateString('en-IN', {
      month: 'long',
      year: 'numeric'
    })
  }, [viewMonth.year, viewMonth.month])

  const todayDisabled = isDisabledDate(today)
  const monthKey = `${viewMonth.year}-${viewMonth.month}`

  return (
    <div className="dp-root" ref={containerRef}>
      {label && (
        <label className="dp-label" htmlFor={id}>
          {label}
        </label>
      )}

      <button
        id={id}
        type="button"
        className={`dp-trigger ${open ? 'is-open' : ''}`}
        onClick={toggleOpen}
        disabled={disabled}
        aria-haspopup="dialog"
        aria-expanded={open}
      >
        <CalendarDays size={16} className="dp-icon" aria-hidden="true" />
        <span className={`dp-value ${value ? '' : 'is-placeholder'}`}>
          {value ? formatShortDate(value) : placeholder}
        </span>
        <ChevronDown size={15} className="dp-chevron" aria-hidden="true" />
      </button>

      {open && (
        <>
          <div
            className="dp-backdrop"
            aria-hidden="true"
            onClick={() => setOpen(false)}
          />
          <div
            className={`dp-popover ${align === 'right' ? 'align-right' : ''}`}
            role="dialog"
            aria-label={label || 'Choose date'}
          >
            <div className="dp-header">
              <button
                type="button"
                className="dp-nav-btn"
                onClick={() => shiftMonth(-1)}
                aria-label="Previous month"
              >
                <ChevronLeft size={17} />
              </button>

              <span key={monthKey} className="dp-month-title">
                {monthLabel}
              </span>

              <button
                type="button"
                className="dp-nav-btn"
                onClick={() => shiftMonth(1)}
                aria-label="Next month"
              >
                <ChevronRight size={17} />
              </button>
            </div>

            <div className="dp-weekdays" aria-hidden="true">
              {WEEKDAYS.map(day => (
                <span key={day}>{day}</span>
              ))}
            </div>

            <div
              key={monthKey}
              className={`dp-grid slide-${monthDir}`}
              role="grid"
            >
              {cells.map(cell => {
                const isSelected = cell.dateStr === value
                const isToday = cell.dateStr === today
                const cellDisabled = isDisabledDate(cell.dateStr)

                return (
                  <button
                    key={cell.dateStr}
                    type="button"
                    disabled={cellDisabled}
                    onClick={() => handleSelect(cell.dateStr)}
                    aria-label={formatShortDate(cell.dateStr)}
                    aria-pressed={isSelected}
                    className={[
                      'dp-day',
                      cell.inMonth ? '' : 'is-outside',
                      isToday ? 'is-today' : '',
                      isSelected ? 'is-selected' : ''
                    ]
                      .filter(Boolean)
                      .join(' ')}
                  >
                    {cell.day}
                  </button>
                )
              })}
            </div>

            <div className="dp-footer">
              <button
                type="button"
                className="dp-today-btn"
                onClick={() => handleSelect(today)}
                disabled={todayDisabled}
              >
                Today
              </button>
              <button
                type="button"
                className="dp-close-btn"
                onClick={() => setOpen(false)}
              >
                Done
              </button>
            </div>
          </div>
        </>
      )}
    </div>
  )
}
