/**
 * ChatListItem Component - WhatsApp-Inspired Design
 * 
 * Displays a single chat item in the sidebar list.
 * 
 * Features:
 * - Avatar display (40px)
 * - Name and last message preview (truncated)
 * - Relative timestamp formatting
 * - Unread badge (green circle with count)
 * - Bold text for unread chats
 * - Hover and selection states
 * 
 * Validates: Requirements 4.2, 4.3, 4.4, 4.5
 * 
 * @param {Object} chat - Chat object with id, name, avatar, lastMessage, unreadCount, timestamp
 * @param {boolean} isSelected - Whether this chat is currently selected
 * @param {Function} onClick - Callback when chat is clicked
 * @param {string} language - Current language ('ar' or 'en')
 */

import React from 'react'
import Avatar from '../common/Avatar'
import { formatRelativeTime } from '../../utils/timeFormatting'
import { uiTextPair } from '../../constants/i18n'
import './ChatListItem.css'

export default function ChatListItem({
  chat,
  isSelected = false,
  onClick,
  language = 'ar'
}) {
  const name = chat.name || chat.peer_name || 'Unknown'
  const avatarUrl = chat.avatarUrl || chat.peer_avatar
  const isGroup = chat.isGroup ?? chat.type === 'group'
  const lastMessage = chat.lastMessage || (chat.last_message ? { text: chat.last_message } : null)
  const unreadCount = chat.unreadCount ?? chat.unread_count ?? 0
  const timestamp = chat.timestamp || chat.last_message_time || chat.created_at
  const online = chat.online ?? Boolean(chat.peer_is_online)

  // Check if chat has unread messages
  const hasUnread = unreadCount > 0

  // Format timestamp
  const formattedTime = timestamp ? formatRelativeTime(timestamp, language) : ''

  // Truncate last message text
  const truncateText = (text, maxLength = 50) => {
    if (!text) return ''
    if (text.length <= maxLength) return text
    return text.substring(0, maxLength) + '...'
  }

  const lastMessageText = lastMessage?.text || ''
  const truncatedMessage = truncateText(lastMessageText)

  return (
    <div
      className={`chat-list-item ${isSelected ? 'chat-list-item--selected' : ''} ${hasUnread ? 'chat-list-item--unread' : ''}`}
      onClick={onClick}
      role="button"
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault()
          onClick?.()
        }
      }}
      aria-label={`${name}${hasUnread ? `, ${unreadCount} unread` : ''}`}
    >
      {/* Avatar */}
      <div className="chat-list-item__avatar">
        <Avatar
          name={name}
          avatarUrl={avatarUrl}
          group={isGroup}
          small={false}
          online={online}
        />
      </div>

      {/* Content */}
      <div className="chat-list-item__content">
        {/* Top Row: Name and Timestamp */}
        <div className="chat-list-item__header">
          <div className="chat-list-item__name">
            {name || 'Unknown'}
          </div>
          {formattedTime && (
            <div className="chat-list-item__time">
              {formattedTime}
            </div>
          )}
        </div>

        {/* Bottom Row: Last Message and Unread Badge */}
        <div className="chat-list-item__footer">
          <div className="chat-list-item__message">
            {truncatedMessage || uiTextPair('لا توجد رسائل', 'No messages', language)}
          </div>
          {hasUnread && (
            <div className="chat-list-item__badge">
              {unreadCount > 99 ? '99+' : unreadCount}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
