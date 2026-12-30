/**
 * Time Formatting Utilities - WhatsApp-Inspired Design
 * 
 * Provides relative time formatting for timestamps in chat list.
 * 
 * Features:
 * - Today: shows time (e.g., "5:30 PM" or "منذ 5 دقائق")
 * - Yesterday: shows "Yesterday" / "أمس"
 * - This week: shows day name (e.g., "Monday" / "الإثنين")
 * - Older: shows date (e.g., "12/06" or "12/06/2023")
 * 
 * Validates: Requirement 4.3
 */

/**
 * Format timestamp relative to current time
 * @param {Date|string|number} timestamp - The timestamp to format
 * @param {string} language - Language code ('ar' or 'en')
 * @returns {string} Formatted relative time string
 */
export function formatRelativeTime(timestamp, language = 'ar') {
  if (!timestamp) return ''

  const date = new Date(timestamp)
  const now = new Date()

  // Check if date is valid
  if (isNaN(date.getTime())) return ''

  // Calculate difference in milliseconds
  const diffMs = now - date
  const diffMinutes = Math.floor(diffMs / (1000 * 60))

  // Helper to check if two dates are on the same day
  const isSameDay = (d1, d2) => {
    return d1.getFullYear() === d2.getFullYear() &&
           d1.getMonth() === d2.getMonth() &&
           d1.getDate() === d2.getDate()
  }

  // Helper to check if date is yesterday
  const isYesterday = (d) => {
    const yesterday = new Date(now)
    yesterday.setDate(yesterday.getDate() - 1)
    return isSameDay(d, yesterday)
  }

  // Helper to check if date is in the same week (last 7 days)
  const isThisWeek = (d) => {
    const days = Math.floor((now.getTime() - d.getTime()) / (1000 * 60 * 60 * 24))
    return days < 7 && days > 0
  }

  // If today
  if (isSameDay(date, now)) {
    if (diffMinutes < 1) {
      return language === 'ar'
        ? 'الآن'
        : new Intl.RelativeTimeFormat(language, { numeric: 'auto' }).format(0, 'second')
    } else if (diffMinutes < 60) {
      return language === 'ar' 
        ? `منذ ${diffMinutes} ${diffMinutes === 1 ? 'دقيقة' : 'دقائق'}`
        : new Intl.RelativeTimeFormat(language, { numeric: 'auto' }).format(-diffMinutes, 'minute')
    } else {
      // Show time (e.g., "5:30 PM" or "17:30")
      return formatTime(date, language)
    }
  }

  // If yesterday
  if (isYesterday(date)) {
    return language === 'ar'
      ? 'أمس'
      : new Intl.RelativeTimeFormat(language, { numeric: 'auto' }).format(-1, 'day')
  }

  // If this week (within last 7 days)
  if (isThisWeek(date)) {
    return formatDayName(date, language)
  }

  // If this year, show month and day
  if (date.getFullYear() === now.getFullYear()) {
    return formatShortDate(date, language)
  }

  // If older, show full date with year
  return formatFullDate(date, language)
}

/**
 * Format time (HH:MM AM/PM or 24-hour)
 */
function formatTime(date, language = 'ar') {
  return new Intl.DateTimeFormat(language, {
    hour: '2-digit',
    minute: '2-digit',
  }).format(date)
}

/**
 * Format day name
 */
function formatDayName(date, language = 'ar') {
  return new Intl.DateTimeFormat(language, { weekday: 'long' }).format(date)
}

/**
 * Format short date (MM/DD)
 */
function formatShortDate(date, language = 'ar') {
  return new Intl.DateTimeFormat(language, { month: 'numeric', day: 'numeric' }).format(date)
}

/**
 * Format full date (MM/DD/YYYY)
 */
function formatFullDate(date, language = 'ar') {
  return new Intl.DateTimeFormat(language, {
    year: 'numeric',
    month: 'numeric',
    day: 'numeric',
  }).format(date)
}

/**
 * Format message timestamp (shown inside message bubble)
 * Always shows time in short format
 */
export function formatMessageTime(timestamp, language = 'ar') {
  if (!timestamp) return ''
  
  const date = new Date(timestamp)
  if (isNaN(date.getTime())) return ''
  
  return formatTime(date, language)
}

/**
 * Format full timestamp for tooltips or detailed views
 */
export function formatFullTimestamp(timestamp, language = 'ar') {
  if (!timestamp) return ''
  
  const date = new Date(timestamp)
  if (isNaN(date.getTime())) return ''
  
  const dateStr = formatFullDate(date, language)
  const timeStr = formatTime(date, language)
  
  return `${dateStr} ${timeStr}`
}
