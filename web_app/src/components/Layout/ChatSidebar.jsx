/**
 * ChatSidebar Component - WhatsApp-Inspired Design
 * 
 * Displays the chat list with search functionality, chat items, and new chat button.
 * 
 * Features:
 * - Fixed width sidebar (420px)
 * - Search bar with real-time filtering
 * - Scrollable chat list with custom scrollbar
 * - Floating action button (FAB) for new chat
 * - Unread message indicators
 * - Selection highlighting
 * 
 * Validates: Requirements 1.4, 4.1, 4.2, 4.3, 4.4, 4.5, 4.6, 4.7
 * 
 * @param {Array} chats - Array of chat objects
 * @param {string} selectedChatId - Currently selected chat ID
 * @param {Function} onSelectChat - Callback when chat is selected
 * @param {Function} onNewChat - Callback to start new chat
 * @param {string} searchQuery - Search query string (controlled)
 * @param {Function} onSearchChange - Callback when search query changes
 * @param {string} language - Current language ('ar' or 'en')
 */

import React, { useMemo } from 'react'
import { Search, X, Plus } from 'lucide-react'
import ChatListItem from '../chat/ChatListItem'
import { textDirection, uiTextPair } from '../../constants/i18n'
import './ChatSidebar.css'

export default function ChatSidebar({
  chats = [],
  selectedChatId,
  onSelectChat,
  onNewChat,
  searchQuery = '',
  onSearchChange,
  language = 'ar'
}) {
  // Filter chats based on search query
  const filteredChats = useMemo(() => {
    if (!searchQuery.trim()) {
      return chats
    }

    const query = searchQuery.toLowerCase().trim()
    return chats.filter(chat => {
      const name = (chat.name || chat.peer_name || '').toLowerCase()
      const lastMessage = (chat.last_message || chat.lastMessage?.text || '').toLowerCase()
      return name.includes(query) || lastMessage.includes(query)
    })
  }, [chats, searchQuery])

  // i18n strings
  const strings = {
    ar: {
      searchPlaceholder: 'ابحث عن محادثة أو ابدأ محادثة جديدة',
      clearSearch: 'مسح البحث',
      noChats: 'لا توجد محادثات',
      noResults: 'لا توجد نتائج'
    },
    en: {
      searchPlaceholder: 'Search for a chat or start a new conversation',
      clearSearch: 'Clear search',
      noChats: 'No chats',
      noResults: 'No results'
    }
  }

  const t = strings[language] || strings.ar

  return (
    <div className="chat-sidebar" dir={textDirection(language)}>
      {/* Search Bar */}
      <div className="chat-sidebar__search">
        <div className="chat-sidebar__search-input-wrapper">
          <Search className="chat-sidebar__search-icon" size={20} />
          <input
            type="text"
            className="chat-sidebar__search-input"
            placeholder={t.searchPlaceholder}
            value={searchQuery}
            onChange={(e) => onSearchChange?.(e.target.value)}
            aria-label={t.searchPlaceholder}
          />
          {searchQuery && (
            <button
              className="chat-sidebar__search-clear"
              onClick={() => onSearchChange?.('')}
              aria-label={t.clearSearch}
              type="button"
            >
              <X size={18} />
            </button>
          )}
        </div>
      </div>

      {/* Chat List */}
      <div className="chat-sidebar__list scrollable smooth-scroll">
        {filteredChats.length === 0 ? (
          <div className="chat-sidebar__empty">
            <p>{searchQuery ? t.noResults : t.noChats}</p>
          </div>
        ) : (
          filteredChats.map(chat => (
            <ChatListItem
              key={chat.id}
              chat={chat}
              isSelected={String(chat.id) === String(selectedChatId)}
              onClick={() => onSelectChat?.(chat.id)}
              language={language}
            />
          ))
        )}
      </div>

      {/* New Chat FAB */}
      <button
        className="chat-sidebar__fab"
        onClick={() => onNewChat?.()}
        aria-label={uiTextPair('محادثة جديدة', 'New chat', language)}
        type="button"
      >
        <Plus size={24} />
      </button>
    </div>
  )
}
