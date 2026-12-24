# Requirements Document: WhatsApp-Inspired UI/UX

## Introduction

هذا المستند يحدد متطلبات إعادة تصميم واجهة A_TECH_CHAT لتكون مستوحاة من تجربة واتساب ويب، مع الاحتفاظ بالهوية المستقلة للتطبيق.

## Glossary

- **Chat Sidebar**: القائمة الجانبية التي تعرض قائمة المحادثات
- **Message Area**: منطقة عرض الرسائل في المحادثة المفتوحة
- **Details Panel**: اللوحة الجانبية التي تعرض معلومات المحادثة أو جهة الاتصال
- **Context Menu**: القائمة المنبثقة عند النقر بزر الماوس الأيمن على رسالة
- **Message Bubble**: فقاعة الرسالة (خضراء للمرسلة، رمادية للمستلمة)
- **Header**: الشريط العلوي للتطبيق

## Requirements

### Requirement 1: تخطيط التطبيق الأساسي

**User Story**: كمستخدم، أريد واجهة مألوفة وسهلة الاستخدام تشبه واتساب

#### Acceptance Criteria

1.1 THE system SHALL display a three-column layout: chat sidebar (left), message area (center), and details panel (right when opened)

1.2 THE system SHALL use a maximum width of 1600px for the main container with centered alignment

1.3 THE system SHALL maintain RTL (right-to-left) direction for Arabic text while keeping LTR for English and media

1.4 THE chat sidebar SHALL have a fixed width of 420px on desktop

1.5 THE details panel SHALL slide in from the right with a width of 420px WHEN opened

### Requirement 2: نظام الألوان والسمات

**User Story**: كمستخدم، أريد مظهراً داكناً احترافياً مريحاً للعين

#### Acceptance Criteria

2.1 THE system SHALL use the following dark theme color palette:
   - Background primary: `#111b21`
   - Background secondary: `#202c33`
   - Chat background: `#0b141a`
   - Outgoing message bubble: `#005c4b`
   - Incoming message bubble: `#202c33`
   - Accent/Primary: `#00a884`
   - Text primary: `#e9edef`
   - Text secondary: `#8696a0`
   - Border/Divider: `#2a3942`

2.2 THE system SHALL apply subtle hover effects (lightening by 5-8%) on interactive elements

2.3 THE system SHALL use smooth color transitions of 150ms on state changes

### Requirement 3: الشريط العلوي (Header)

**User Story**: كمستخدم، أريد شريطاً علوياً يحتوي على أدوات الملاحة والإعدادات

#### Acceptance Criteria

3.1 THE header SHALL display the app logo and name on the far right

3.2 THE header SHALL contain a search icon WHEN clicked opens an expanded search bar

3.3 THE header SHALL display a three-dot menu icon on the far left for settings and options

3.4 THE header SHALL have a background color of `#202c33` with height of 60px

3.5 THE header SHALL remain fixed at the top during scrolling

### Requirement 4: قائمة المحادثات (Chat Sidebar)

**User Story**: كمستخدم، أريد رؤية قائمة محادثاتي بشكل واضح ومنظم

#### Acceptance Criteria

4.1 THE chat sidebar SHALL display a search bar at the top with placeholder "ابحث عن محادثة أو ابدأ محادثة جديدة"

4.2 WHEN a chat is unread THEN its item SHALL display in bolder text with a green badge showing unread count

4.3 THE chat item SHALL display avatar (40px), name, last message preview (truncated), and timestamp

4.4 THE chat item SHALL highlight with background `#2a3942` WHEN hovered

4.5 THE selected chat SHALL have background `#2a3942` with a left border of 4px in accent color

4.6 THE chat list SHALL be scrollable with a custom scrollbar styled to match the theme

4.7 THE system SHALL display a "+" button at the bottom right of sidebar to start new chat

### Requirement 5: منطقة الرسائل (Message Area)

**User Story**: كمستخدم، أريد رؤية رسائلي بوضوح مع تمييز واضح بين المرسلة والمستلمة

#### Acceptance Criteria

5.1 THE message area SHALL display a header with contact/group name, avatar, and status

5.2 THE message area SHALL have a background pattern or solid color `#0b141a`

5.3 WHEN a message is from the current user THEN it SHALL appear on the left with green background `#005c4b`

5.4 WHEN a message is from another user THEN it SHALL appear on the right with gray background `#202c33`

5.5 THE message bubble SHALL have rounded corners (8px) with a small tail pointing to the sender side

5.6 THE message SHALL display timestamp in small gray text at the bottom-right of the bubble

5.7 WHEN a message is delivered THEN it SHALL show a single gray checkmark

5.8 WHEN a message is read THEN it SHALL show double blue checkmarks

5.9 THE system SHALL group consecutive messages from the same sender without repeating the avatar

5.10 THE system SHALL display "جارٍ الكتابة..." indicator WHEN the other party is typing

### Requirement 6: شريط إدخال الرسائل

**User Story**: كمستخدم، أريد إدخال وإرسال رسائل بسهولة

#### Acceptance Criteria

6.1 THE input bar SHALL be fixed at the bottom of the message area

6.2 THE input bar SHALL contain emoji button, text input, attachment button, and voice record button

6.3 THE text input SHALL expand vertically (up to 5 lines) as user types

6.4 WHEN text input is empty THEN the send button SHALL be replaced by voice record button

6.5 WHEN text input contains text THEN voice button SHALL be replaced by send button

6.6 THE emoji picker SHALL open as a popup above the input bar WHEN emoji button is clicked

6.7 THE system SHALL display a paperclip icon for attachments with a popup menu (document, photo, video)

### Requirement 7: القوائم المنبثقة (Context Menus)

**User Story**: كمستخدم، أريد إجراءات سريعة على الرسائل عبر قائمة منبثقة

#### Acceptance Criteria

7.1 WHEN a user right-clicks or long-presses a message THEN the system SHALL display a context menu

7.2 THE context menu SHALL include options: رد، نسخ النص، تحويل، تثبيت، حذف، حذف للجميع (if sender)

7.3 THE context menu SHALL have dark background `#233138` with white text

7.4 THE context menu items SHALL highlight with `#2a3942` WHEN hovered

7.5 THE context menu SHALL close WHEN user clicks outside or presses Escape

### Requirement 8: لوحة التفاصيل (Details Panel)

**User Story**: كمستخدم، أريد رؤية معلومات تفصيلية عن المحادثة أو جهة الاتصال

#### Acceptance Criteria

8.1 WHEN a user clicks on the chat header THEN the details panel SHALL slide in from the right

8.2 THE details panel SHALL display contact/group avatar (200px), name, status/description

8.3 THE details panel SHALL show sections: الوسائط والملفات، المجموعات المشتركة، الإعدادات

8.4 THE panel SHALL have a close button (X) at the top-left

8.5 THE panel SHALL overlay on top of message area on mobile, and push it aside on desktop

### Requirement 9: الرسوم المتحركة والتفاعلات

**User Story**: كمستخدم، أريد تجربة سلسة مع حركات انتقالية طبيعية

#### Acceptance Criteria

9.1 THE system SHALL animate chat selection with a 200ms ease transition

9.2 THE system SHALL animate message appearance with a subtle fade-in and slide-up (150ms)

9.3 THE system SHALL animate emoji picker and menus with a scale and fade (120ms cubic-bezier)

9.4 THE system SHALL use a smooth scroll behavior for chat list and messages

9.5 THE typing indicator SHALL animate with a pulsing dot effect

### Requirement 10: الاستجابة والتكيف (Responsive)

**User Story**: كمستخدم على الموبايل، أريد واجهة مناسبة لحجم الشاشة

#### Acceptance Criteria

10.1 WHEN viewport width is less than 1024px THEN the system SHALL hide the details panel by default

10.2 WHEN viewport width is less than 768px THEN the system SHALL show only one column at a time

10.3 WHEN on mobile and a chat is opened THEN the sidebar SHALL hide and show back button

10.4 THE system SHALL use touch-friendly sizes (minimum 44px) for interactive elements on mobile

10.5 THE system SHALL support swipe gestures on mobile (swipe right to go back, swipe left on message for quick reply)
