# Design Document: WhatsApp-Inspired UI/UX

## Overview

نعيد تصميم A_TECH_CHAT بالكامل ليقدم تجربة مستخدم مستوحاة من واتساب ويب، مع الحفاظ على استقلالية التطبيق وعدم انتهاك حقوق الملكية الفكرية.

### Key Design Decisions

1. **نظام ألوان مخصص**: نستخدم لوحة ألوان قريبة من واتساب لكن بقيم hex مختلفة لتجنب التطابق التام
2. **تخطيط ثلاثي الأعمدة**: sidebar → messages → details (قابل للطي على الموبايل)
3. **مكونات معاد بناؤها**: نعيد كتابة كل المكونات من الصفر بدلاً من تعديل الموجودة
4. **CSS محسّن**: نستخدم CSS variables وmodern CSS features (Grid, Flexbox, custom properties)

## Glossary

- **CSS Variables**: متغيرات CSS قابلة لإعادة الاستخدام في كل التطبيق
- **Component Isolation**: فصل كل مكون في ملف مستقل
- **Smooth Transitions**: انتقالات سلسة بين الحالات (150-200ms)
- **Touch Target**: منطقة قابلة للنقر/اللمس (minimum 44×44px)

## Architecture

### File Structure

```
web_app/src/
├── styles/
│   ├── variables.css          # CSS variables للألوان والأبعاد
│   ├── layout.css             # التخطيط الأساسي
│   └── animations.css         # الرسوم المتحركة
├── components/
│   ├── Layout/
│   │   ├── AppHeader.jsx      # الشريط العلوي
│   │   ├── ChatSidebar.jsx    # قائمة المحادثات
│   │   ├── MessageArea.jsx    # منطقة الرسائل
│   │   └── DetailsPanel.jsx   # لوحة التفاصيل
│   ├── Chat/
│   │   ├── ChatListItem.jsx   # عنصر في قائمة المحادثات
│   │   ├── MessageBubble.jsx  # فقاعة الرسالة
│   │   ├── MessageInput.jsx   # شريط إدخال الرسالة
│   │   └── TypingIndicator.jsx
│   ├── Shared/
│   │   ├── Avatar.jsx
│   │   ├── ContextMenu.jsx
│   │   ├── EmojiPicker.jsx
│   │   └── SearchBar.jsx
│   └── ...
└── App.jsx                     # التطبيق الرئيسي
```

### Component Hierarchy

```
App
├── AppHeader
│   ├── Logo
│   ├── SearchBar
│   └── MenuButton
├── MainLayout
│   ├── ChatSidebar
│   │   ├── SidebarHeader
│   │   ├── SearchBar
│   │   └── ChatList
│   │       └── ChatListItem[] (Avatar, Name, LastMessage, Badge)
│   ├── MessageArea
│   │   ├── ChatHeader (Avatar, Name, Status, Actions)
│   │   ├── MessageList
│   │   │   └── MessageBubble[] (Text, Time, Status, ContextMenu)
│   │   └── MessageInput (EmojiPicker, Input, Attach, Send/Voice)
│   └── DetailsPanel (conditional)
│       ├── ContactInfo
│       ├── MediaGallery
│       └── Settings
```

## Data Models

### CSS Variables Structure

```css
:root {
  /* Colors - Dark Theme */
  --bg-primary: #111b21;
  --bg-secondary: #202c33;
  --bg-chat: #0b141a;
  --bg-bubble-outgoing: #005c4b;
  --bg-bubble-incoming: #202c33;
  --color-accent: #00a884;
  --color-text-primary: #e9edef;
  --color-text-secondary: #8696a0;
  --color-border: #2a3942;
  --color-hover: #2a3942;
  
  /* Spacing */
  --spacing-xs: 4px;
  --spacing-sm: 8px;
  --spacing-md: 16px;
  --spacing-lg: 24px;
  --spacing-xl: 32px;
  
  /* Sizes */
  --header-height: 60px;
  --sidebar-width: 420px;
  --details-panel-width: 420px;
  --input-bar-height: auto;
  --avatar-sm: 40px;
  --avatar-md: 60px;
  --avatar-lg: 200px;
  
  /* Borders */
  --border-radius-sm: 4px;
  --border-radius-md: 8px;
  --border-radius-lg: 12px;
  --border-radius-full: 50%;
  
  /* Transitions */
  --transition-fast: 120ms cubic-bezier(0.4, 0, 0.2, 1);
  --transition-normal: 200ms ease;
  --transition-slow: 300ms ease;
  
  /* Shadows */
  --shadow-sm: 0 1px 2px rgba(0,0,0,0.3);
  --shadow-md: 0 2px 8px rgba(0,0,0,0.4);
  --shadow-lg: 0 4px 16px rgba(0,0,0,0.5);
  
  /* Z-index layers */
  --z-base: 1;
  --z-dropdown: 100;
  --z-modal: 200;
  --z-toast: 300;
}
```

## Correctness Properties

### Property 1: تخطيط ثابت ومتسق

**Validates: Requirements 1.1, 1.2, 1.3, 1.4, 1.5**

For all viewport sizes >= 1024px:
- Sidebar width = 420px
- Message area width = remaining space
- Details panel width = 420px when open
- Total layout never exceeds 1600px centered

### Property 2: نظام ألوان متناسق

**Validates: Requirements 2.1, 2.2, 2.3**

For all UI elements:
- Background colors drawn from defined CSS variables only
- Hover states = base color lightened by 5-8%
- All color transitions = 150ms
- Text contrast ratio >= 4.5:1 for accessibility

### Property 3: حالات الرسائل

**Validates: Requirements 5.7, 5.8**

For every message M:
- IF M.status = 'sent' THEN display single gray checkmark
- IF M.status = 'delivered' THEN display double gray checkmarks
- IF M.status = 'seen' THEN display double blue checkmarks (#53bdeb)
- Checkmark animation on status change = 150ms

### Property 4: فقاعات الرسائل

**Validates: Requirements 5.3, 5.4, 5.5, 5.6**

For every message M:
- IF M.sender = currentUser THEN bubble.position = left AND bubble.bg = #005c4b
- IF M.sender ≠ currentUser THEN bubble.position = right AND bubble.bg = #202c33
- Bubble border-radius = 8px with appropriate tail
- Timestamp always visible in bottom-right of bubble

### Property 5: استجابة responsive

**Validates: Requirements 10.1, 10.2, 10.3, 10.4**

For viewport width W:
- IF W < 768px THEN show only one column at a time
- IF W >= 768px AND W < 1024px THEN hide details panel
- IF W >= 1024px THEN show all columns as allowed
- Touch targets on mobile >= 44×44px

## Testing Strategy

### Unit Tests

- Component rendering بأحجام مختلفة
- Color computation and contrast ratios
- Message status transitions
- Context menu positioning

### Integration Tests

- Chat selection → message area update
- Send message → socket → receive confirmation → UI update
- Responsive breakpoints behavior
- Keyboard shortcuts (Ctrl+K for search, Escape for close, etc.)

### Visual Regression Tests

- Screenshot comparison لكل مكون في states مختلفة
- Dark theme consistency
- RTL text rendering
- Animation smoothness (manual review)

### Manual Testing Checklist

- [ ] All hover effects smooth and consistent
- [ ] Scroll behavior natural in all areas
- [ ] Emoji picker opens correctly
- [ ] Context menus positioned correctly even at screen edges
- [ ] Mobile touch gestures work
- [ ] Typing indicator animates smoothly
- [ ] Message bubbles align correctly for long messages
- [ ] Avatar loading states handled gracefully

## Implementation Plan

### Phase 1: Setup و CSS Foundation (Tasks 1-3)

1. Create CSS variables file with all design tokens
2. Build new App.css with layout utilities
3. Set up component file structure

### Phase 2: Layout Components (Tasks 4-7)

4. Build AppHeader component
5. Build ChatSidebar with ChatListItem
6. Build MessageArea shell
7. Build DetailsPanel

### Phase 3: Message Components (Tasks 8-11)

8. Build MessageBubble with status indicators
9. Build MessageInput with emoji picker
10. Build TypingIndicator
11. Integrate message sending/receiving flow

### Phase 4: Interactive Features (Tasks 12-14)

12. Build ContextMenu for messages
13. Add search functionality
14. Add attachment handling UI

### Phase 5: Polish & Responsive (Tasks 15-17)

15. Add all animations and transitions
16. Implement responsive breakpoints
17. Mobile-specific optimizations and gestures

### Phase 6: Testing & Refinement (Tasks 18-20)

18. Manual testing against checklist
19. Fix visual inconsistencies
20. Performance optimization (lazy loading, virtualization)

## Notes

- **Brand Safety**: نستخدم اسم "A_TECH_CHAT" ولوحة ألوان مشابهة لكن غير مطابقة
- **Accessibility**: نحافظ على WCAG 2.1 AA compliance (contrast, keyboard navigation)
- **Performance**: نستخدم React.memo و useMemo/useCallback للمكونات المعاد رسمها كثيراً
- **i18n**: نحتفظ بالنصوص العربية في ملف i18n منفصل للتبديل السهل
