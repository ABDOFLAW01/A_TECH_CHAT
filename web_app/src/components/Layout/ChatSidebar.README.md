# ChatSidebar Component Documentation

## Overview

The `ChatSidebar` component is a WhatsApp-inspired chat list sidebar that displays all conversations with search functionality, unread indicators, and a floating action button for creating new chats.

**Validates Requirements:** 1.4, 4.1, 4.2, 4.3, 4.4, 4.5, 4.6, 4.7

## Features

✅ **Fixed Width Layout** (420px) - Requirement 1.4  
✅ **Search Bar** with real-time filtering - Requirement 4.1  
✅ **Unread Indicators** with green badges - Requirement 4.2  
✅ **Chat List Items** with avatars, names, messages, timestamps - Requirement 4.3  
✅ **Hover Effects** on interactive elements - Requirement 4.4  
✅ **Selection Highlighting** with accent border - Requirement 4.5  
✅ **Custom Scrollbar** styling - Requirement 4.6  
✅ **Floating Action Button (FAB)** for new chats - Requirement 4.7

## Component Structure

```
ChatSidebar
├── Search Bar (with icon and clear button)
├── Chat List (scrollable)
│   └── ChatListItem[] (multiple items)
│       ├── Avatar (40px)
│       ├── Content
│       │   ├── Header (Name + Timestamp)
│       │   └── Footer (Last Message + Badge)
└── FAB Button (New Chat)
```

## Props

### ChatSidebar Props

| Prop | Type | Default | Required | Description |
|------|------|---------|----------|-------------|
| `chats` | `Array<Chat>` | `[]` | No | Array of chat objects to display |
| `selectedChatId` | `string` | - | No | ID of currently selected chat |
| `onSelectChat` | `Function` | - | No | Callback when chat is clicked `(chatId) => void` |
| `onNewChat` | `Function` | - | No | Callback when new chat button is clicked `() => void` |
| `searchQuery` | `string` | `''` | No | Current search query (controlled input) |
| `onSearchChange` | `Function` | - | No | Callback when search query changes `(query) => void` |
| `language` | `'ar' \| 'en'` | `'ar'` | No | UI language for text and formatting |

### Chat Object Shape

```typescript
interface Chat {
  id: string                    // Unique chat identifier
  name: string                  // Chat/contact name
  avatarUrl?: string            // Avatar image URL (optional)
  isGroup?: boolean             // Is this a group chat?
  lastMessage?: {               // Last message in chat
    text: string
  }
  unreadCount?: number          // Number of unread messages (0 = read)
  timestamp?: Date | string     // Last message timestamp
  online?: boolean              // Is contact online? (shows green dot)
}
```

## Usage Examples

### Basic Usage

```jsx
import ChatSidebar from './components/Layout/ChatSidebar'

function App() {
  const [selectedId, setSelectedId] = useState(null)
  const [search, setSearch] = useState('')

  const chats = [
    {
      id: '1',
      name: 'أحمد محمد',
      lastMessage: { text: 'مرحباً!' },
      unreadCount: 3,
      timestamp: new Date(),
      online: true
    },
    // ... more chats
  ]

  return (
    <ChatSidebar
      chats={chats}
      selectedChatId={selectedId}
      onSelectChat={setSelectedId}
      onNewChat={() => console.log('New chat')}
      searchQuery={search}
      onSearchChange={setSearch}
      language="ar"
    />
  )
}
```

### With English Language

```jsx
<ChatSidebar
  chats={englishChats}
  selectedChatId={currentChatId}
  onSelectChat={handleChatSelect}
  onNewChat={handleNewChat}
  searchQuery={searchText}
  onSearchChange={setSearchText}
  language="en"
/>
```

### Filtering Logic

The component automatically filters chats based on the `searchQuery` prop. It searches in:
- Chat name (case-insensitive)
- Last message text (case-insensitive)

```jsx
// The filtering is handled internally
// Just pass the search query as a prop
<ChatSidebar
  chats={allChats}
  searchQuery={userInput}
  onSearchChange={setUserInput}
  // ... other props
/>
```

## Styling

### CSS Variables Used

The component uses CSS variables from `variables.css`:

```css
/* Layout */
--sidebar-width: 420px
--spacing-sm: 8px
--spacing-md: 16px
--spacing-lg: 24px

/* Colors */
--bg-primary: #111b21
--bg-secondary: #202c33
--bg-hover: #2a3942
--color-accent: #00a884
--color-unread-badge: #25d366

/* Typography */
--font-size-xs: 11px
--font-size-sm: 13px
--font-size-md: 14px
--font-size-lg: 16px
```

### Custom Scrollbar

The chat list uses a custom-styled scrollbar (Requirement 4.6):
- Width: 6px (8px on hover)
- Color: Semi-transparent gray
- Smooth transitions

### RTL Support

The component fully supports RTL (right-to-left) layout:
- Uses `dir="rtl"` when `language="ar"`
- Logical properties (`inset-inline-start`, `inset-inline-end`)
- Mirror-flipped layout for Arabic

## Time Formatting (Requirement 4.3)

The component uses `formatRelativeTime()` utility to display timestamps:

| Time Ago | Arabic Display | English Display |
|----------|----------------|-----------------|
| < 1 minute | الآن | Now |
| < 60 minutes | منذ 5 دقائق | 5m ago |
| Today | 17:30 | 5:30 PM |
| Yesterday | أمس | Yesterday |
| This week | الإثنين | Monday |
| This year | 15/3 | 3/15 |
| Older | 15/3/2023 | 3/15/2023 |

## Accessibility Features

✅ **Keyboard Navigation**
- Tab through search input, chat items, and FAB
- Enter/Space to select chat items
- Focus indicators on all interactive elements

✅ **ARIA Labels**
- Search input has descriptive label
- Chat items announce name and unread count
- Buttons have clear labels

✅ **Screen Reader Support**
- Semantic HTML structure
- Role attributes where needed
- Status announcements for unread messages

✅ **Color Contrast**
- All text meets WCAG AA standards (4.5:1 ratio)
- Accent colors provide sufficient contrast

✅ **Reduced Motion**
- Respects `prefers-reduced-motion` media query
- Disables animations for users with motion sensitivity

## Responsive Behavior

### Desktop (≥ 1024px)
- Fixed 420px width
- Full feature set visible
- FAB positioned bottom-right with 24px margin

### Tablet (768px - 1023px)
- Maintains 420px width
- FAB positioned with 16px margin

### Mobile (< 768px)
- Full width (100%)
- Smaller FAB (48px instead of 56px)
- Touch-friendly tap targets (minimum 44px)

## Performance Considerations

### Memoization
- Uses `useMemo` for filtered chat list
- Only re-filters when `chats` or `searchQuery` changes

### Virtualization (Future Enhancement)
For very large chat lists (1000+ items), consider:
- `react-window` for virtual scrolling
- Lazy loading with intersection observer
- Pagination or infinite scroll

### Optimization Tips
```jsx
// Wrap in React.memo to prevent unnecessary re-renders
const MemoizedChatSidebar = React.memo(ChatSidebar)

// Use stable references for callbacks
const handleSelectChat = useCallback((id) => {
  setSelectedId(id)
}, [])
```

## Testing

### Unit Test Example

```jsx
import { render, screen, fireEvent } from '@testing-library/react'
import ChatSidebar from './ChatSidebar'

test('renders chat list', () => {
  const chats = [
    { id: '1', name: 'Test User', lastMessage: { text: 'Hello' } }
  ]
  render(<ChatSidebar chats={chats} />)
  expect(screen.getByText('Test User')).toBeInTheDocument()
})

test('filters chats on search', () => {
  const chats = [
    { id: '1', name: 'Alice', lastMessage: { text: 'Hi' } },
    { id: '2', name: 'Bob', lastMessage: { text: 'Hello' } }
  ]
  const { rerender } = render(
    <ChatSidebar chats={chats} searchQuery="" />
  )
  
  expect(screen.getByText('Alice')).toBeInTheDocument()
  expect(screen.getByText('Bob')).toBeInTheDocument()
  
  rerender(<ChatSidebar chats={chats} searchQuery="Alice" />)
  
  expect(screen.getByText('Alice')).toBeInTheDocument()
  expect(screen.queryByText('Bob')).not.toBeInTheDocument()
})

test('calls onSelectChat when chat clicked', () => {
  const handleSelect = jest.fn()
  const chats = [
    { id: '1', name: 'Test', lastMessage: { text: 'Hi' } }
  ]
  render(<ChatSidebar chats={chats} onSelectChat={handleSelect} />)
  
  fireEvent.click(screen.getByText('Test'))
  expect(handleSelect).toHaveBeenCalledWith('1')
})
```

## Common Issues & Solutions

### Issue: Scrollbar not styled
**Solution:** Ensure `variables.css` and `layout.css` are imported in your app

### Issue: RTL not working
**Solution:** Check that `dir` attribute is set on parent elements or html tag

### Issue: Time formatting incorrect
**Solution:** Ensure timestamps are valid Date objects or ISO strings

### Issue: FAB button blocked by content
**Solution:** Check z-index stacking context, FAB uses `z-index: var(--z-sticky)`

## Browser Support

✅ Chrome 90+  
✅ Firefox 88+  
✅ Safari 14+  
✅ Edge 90+

Requires support for:
- CSS Grid and Flexbox
- CSS Custom Properties (variables)
- CSS logical properties (`inset-inline-start`, etc.)
- Modern JavaScript (ES6+)

## Related Components

- **ChatListItem** - Individual chat item in the list
- **Avatar** - User/group avatar component
- **SearchBar** - Reusable search input (can be extracted)

## Future Enhancements

- [ ] Virtual scrolling for large lists
- [ ] Pinned chats section
- [ ] Chat categories/folders
- [ ] Swipe actions (archive, delete)
- [ ] Context menu on long press
- [ ] Drag-and-drop reordering
- [ ] Multi-select mode
- [ ] Voice search
- [ ] Animated list transitions

## License

Part of A_TECH_CHAT application.
