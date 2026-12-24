/**
 * ChatSidebar Example Usage
 * 
 * This file demonstrates how to use the ChatSidebar component
 * with sample data for testing and development.
 */

import React, { useState } from 'react'
import ChatSidebar from './ChatSidebar'

// Sample chat data
const sampleChats = [
  {
    id: '1',
    name: 'أحمد محمد',
    avatarUrl: null,
    isGroup: false,
    lastMessage: {
      text: 'مرحباً، كيف حالك؟'
    },
    unreadCount: 3,
    timestamp: new Date(Date.now() - 1000 * 60 * 5), // 5 minutes ago
    online: true
  },
  {
    id: '2',
    name: 'فريق التطوير',
    avatarUrl: null,
    isGroup: true,
    lastMessage: {
      text: 'تم إصلاح المشكلة بنجاح'
    },
    unreadCount: 0,
    timestamp: new Date(Date.now() - 1000 * 60 * 60 * 2), // 2 hours ago
    online: false
  },
  {
    id: '3',
    name: 'سارة علي',
    avatarUrl: null,
    isGroup: false,
    lastMessage: {
      text: 'شكراً لك على المساعدة!'
    },
    unreadCount: 0,
    timestamp: new Date(Date.now() - 1000 * 60 * 60 * 24), // Yesterday
    online: false
  },
  {
    id: '4',
    name: 'John Doe',
    avatarUrl: null,
    isGroup: false,
    lastMessage: {
      text: 'See you tomorrow at the meeting'
    },
    unreadCount: 1,
    timestamp: new Date(Date.now() - 1000 * 60 * 60 * 24 * 2), // 2 days ago
    online: false
  },
  {
    id: '5',
    name: 'مجموعة الأصدقاء',
    avatarUrl: null,
    isGroup: true,
    lastMessage: {
      text: 'هل أنتم متفرغون يوم الجمعة؟'
    },
    unreadCount: 12,
    timestamp: new Date(Date.now() - 1000 * 60 * 60 * 24 * 5), // 5 days ago
    online: false
  }
]

export default function ChatSidebarExample() {
  const [selectedChatId, setSelectedChatId] = useState('1')
  const [searchQuery, setSearchQuery] = useState('')
  const [language] = useState('ar')

  const handleSelectChat = (chatId) => {
    console.log('Selected chat:', chatId)
    setSelectedChatId(chatId)
  }

  const handleNewChat = () => {
    console.log('New chat clicked')
    alert('New chat functionality will be implemented')
  }

  const handleSearchChange = (query) => {
    console.log('Search query:', query)
    setSearchQuery(query)
  }

  return (
    <div style={{ 
      height: '100vh', 
      display: 'flex',
      backgroundColor: 'var(--bg-primary)'
    }}>
      <ChatSidebar
        chats={sampleChats}
        selectedChatId={selectedChatId}
        onSelectChat={handleSelectChat}
        onNewChat={handleNewChat}
        searchQuery={searchQuery}
        onSearchChange={handleSearchChange}
        language={language}
      />
      
      {/* Placeholder for message area */}
      <div style={{
        flex: 1,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: 'var(--bg-chat)',
        color: 'var(--color-text-secondary)'
      }}>
        <p>Selected Chat ID: {selectedChatId}</p>
      </div>
    </div>
  )
}
