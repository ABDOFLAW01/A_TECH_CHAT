# Implementation Plan: WhatsApp-Inspired UI/UX

## Overview

هذا المستند يحدد المهام التفصيلية لتحويل واجهة A_TECH_CHAT إلى تجربة مستوحاة من واتساب ويب.

## Tasks

### 1. إعداد CSS Variables والأساسيات

- [ ] 1.1 إنشاء `web_app/src/styles/variables.css` مع كل CSS variables للألوان والأبعاد
  _Requirements: 2.1_

- [ ] 1.2 إنشاء `web_app/src/styles/layout.css` للتخطيط الأساسي (grid, flexbox utilities)
  _Requirements: 1.1, 1.2_

- [ ] 1.3 إنشاء `web_app/src/styles/animations.css` للحركات الانتقالية
  _Requirements: 9.1, 9.2, 9.3_

- [ ] 1.4 استيراد CSS files في `main.jsx` بالترتيب الصحيح
  _Requirements: ALL_

### 2. بناء AppHeader Component

- [-] 2.1 إنشاء `components/Layout/AppHeader.jsx`
  _Requirements: 3.1, 3.2, 3.3, 3.4, 3.5_

- [ ] 2.2 إضافة Logo وSearchBar وMenu button في Header
  _Requirements: 3.1, 3.2, 3.3_

- [ ] 2.3 تطبيق sticky positioning وbackground color صحيح
  _Requirements: 3.4, 3.5_

### 3. بناء ChatSidebar Component

- [-] 3.1 إنشاء `components/Layout/ChatSidebar.jsx` بالتخطيط الأساسي
  _Requirements: 1.4, 4.1_

- [ ] 3.2 إضافة search bar في أعلى sidebar
  _Requirements: 4.1_

- [ ] 3.3 إنشاء `components/Chat/ChatListItem.jsx` لعرض عنصر محادثة
  _Requirements: 4.3, 4.4, 4.5_

- [ ] 3.4 إضافة unread badge وtimestamp formatting
  _Requirements: 4.2, 4.3_

- [ ] 3.5 تطبيق custom scrollbar styling
  _Requirements: 4.6_

- [ ] 3.6 إضافة زر "+" لبدء محادثة جديدة
  _Requirements: 4.7_

### 4. بناء MessageArea Component

- [ ] 4.1 إنشاء `components/Layout/MessageArea.jsx` بالهيكل الأساسي
  _Requirements: 1.1, 5.1, 5.2_

- [ ] 4.2 إنشاء ChatHeader داخل MessageArea (avatar, name, status)
  _Requirements: 5.1_

- [ ] 4.3 تطبيق background pattern/color للمحادثة
  _Requirements: 5.2_

- [ ] 4.4 إنشاء container للرسائل مع scrolling
  _Requirements: 5.1, 5.2_

### 5. بناء MessageBubble Component

- [ ] 5.1 إنشاء `components/Chat/MessageBubble.jsx` مع التصميم الأساسي
  _Requirements: 5.3, 5.4, 5.5_

- [ ] 5.2 تطبيق conditional styling حسب sender (outgoing vs incoming)
  _Requirements: 5.3, 5.4_

- [ ] 5.3 إضافة rounded corners وmessage tail
  _Requirements: 5.5_

- [ ] 5.4 إضافة timestamp display
  _Requirements: 5.6_

- [ ] 5.5 إضافة status indicators (checkmarks)
  _Requirements: 5.7, 5.8_

- [ ] 5.6 تطبيق message grouping logic (نفس المرسل متتالي)
  _Requirements: 5.9_

### 6. بناء MessageInput Component

- [ ] 6.1 إنشاء `components/Chat/MessageInput.jsx` بالتخطيط الأساسي
  _Requirements: 6.1, 6.2_

- [ ] 6.2 إضافة emoji button وattachment button
  _Requirements: 6.2, 6.7_

- [ ] 6.3 تطبيق textarea مع auto-expand (up to 5 lines)
  _Requirements: 6.3_

- [ ] 6.4 إضافة conditional rendering: send button vs voice button
  _Requirements: 6.4, 6.5_

- [ ] 6.5 ربط send button بـ socket.emit لإرسال الرسالة
  _Requirements: 6.4_

### 7. بناء EmojiPicker Component

- [ ] 7.1 إنشاء `components/Shared/EmojiPicker.jsx`
  _Requirements: 6.6_

- [ ] 7.2 إضافة قائمة emoji مجمعة حسب الفئة
  _Requirements: 6.6_

- [ ] 7.3 تطبيق positioning فوق input bar
  _Requirements: 6.6_

- [ ] 7.4 إضافة close on outside click
  _Requirements: 6.6_

### 8. بناء TypingIndicator Component

- [ ] 8.1 إنشاء `components/Chat/TypingIndicator.jsx`
  _Requirements: 5.10_

- [ ] 8.2 تطبيق pulsing dots animation
  _Requirements: 5.10, 9.5_

- [ ] 8.3 ربطه بـ socket typing events
  _Requirements: 5.10_

### 9. بناء ContextMenu Component

- [ ] 9.1 إنشاء `components/Shared/ContextMenu.jsx`
  _Requirements: 7.1, 7.2_

- [ ] 9.2 إضافة قائمة الخيارات (رد، نسخ، تحويل، تثبيت، حذف)
  _Requirements: 7.2_

- [ ] 9.3 تطبيق dark background وhover effects
  _Requirements: 7.3, 7.4_

- [ ] 9.4 تطبيق positioning logic (يفتح حسب موقع الماوس)
  _Requirements: 7.1_

- [ ] 9.5 إضافة close on outside click أو Escape
  _Requirements: 7.5_

### 10. بناء DetailsPanel Component

- [ ] 10.1 إنشاء `components/Layout/DetailsPanel.jsx`
  _Requirements: 1.5, 8.1, 8.2_

- [ ] 10.2 إضافة slide-in animation من اليمين
  _Requirements: 8.1, 9.1_

- [ ] 10.3 عرض معلومات جهة الاتصال (avatar كبير، name، status)
  _Requirements: 8.2_

- [ ] 10.4 إضافة أقسام: الوسائط، المجموعات المشتركة، الإعدادات
  _Requirements: 8.3_

- [ ] 10.5 إضافة close button
  _Requirements: 8.4_

- [ ] 10.6 تطبيق responsive behavior (overlay على mobile، push على desktop)
  _Requirements: 8.5_

### 11. تحسين SearchBar Component

- [ ] 11.1 إنشاء `components/Shared/SearchBar.jsx` إذا لم يكن موجوداً
  _Requirements: 3.2, 4.1_

- [ ] 11.2 إضافة expand/collapse animation عند الفتح
  _Requirements: 3.2, 9.3_

- [ ] 11.3 تطبيق search functionality (filter chats)
  _Requirements: 4.1_

### 12. إضافة Animations والTransitions

- [ ] 12.1 تطبيق chat selection animation (200ms ease)
  _Requirements: 9.1_

- [ ] 12.2 تطبيق message appearance animation (fade-in + slide-up 150ms)
  _Requirements: 9.2_

- [ ] 12.3 تطبيق emoji picker/menu animations (120ms cubic-bezier)
  _Requirements: 9.3_

- [ ] 12.4 تطبيق smooth scroll behavior
  _Requirements: 9.4_

### 13. تحسين Avatar Component

- [-] 13.1 مراجعة `components/common/Avatar.jsx`
  _Requirements: 4.3, 5.1_

- [ ] 13.2 دعم أحجام مختلفة (40px, 60px, 200px)
  _Requirements: 4.3, 8.2_

- [ ] 13.3 إضافة fallback للأسماء (أول حرفين)
  _Requirements: 4.3_

### 14. Responsive Design Implementation

- [ ] 14.1 إضافة media queries لـ tablet (< 1024px)
  _Requirements: 10.1_

- [ ] 14.2 إضافة media queries لـ mobile (< 768px)
  _Requirements: 10.2, 10.3_

- [ ] 14.3 تطبيق column switching logic على mobile
  _Requirements: 10.2, 10.3_

- [ ] 14.4 ضمان touch-friendly sizes (>= 44px)
  _Requirements: 10.4_

- [ ] 14.5 إضافة back button في header على mobile عند فتح chat
  _Requirements: 10.3_

### 15. Mobile Touch Gestures

- [ ] 15.1* إضافة swipe right للعودة (mobile)
  _Requirements: 10.5_

- [ ] 15.2* إضافة swipe left على message للرد السريع (mobile)
  _Requirements: 10.5_

### 16. تحسين الأداء

- [ ] 16.1 إضافة React.memo للمكونات المعاد رسمها كثيراً
  _Requirements: ALL_

- [ ] 16.2 استخدام virtualization للـ chat list (react-window أو react-virtualized)
  _Requirements: 4.6_

- [ ] 16.3 lazy loading للصور والميديا
  _Requirements: 5.1, 8.3_

### 17. تحديث App.jsx

- [ ] 17.1 دمج المكونات الجديدة في App.jsx
  _Requirements: ALL_

- [ ] 17.2 إزالة المكونات القديمة والـ CSS غير المستخدم
  _Requirements: ALL_

- [ ] 17.3 اختبار التكامل الكامل
  _Requirements: ALL_

### 18. الاختبارات النهائية

- [ ] 18.1 اختبار كل الـ hover effects
  _Requirements: 2.2, 4.4, 7.4_

- [ ] 18.2 اختبار scroll behavior في كل المناطق
  _Requirements: 4.6, 9.4_

- [ ] 18.3 اختبار emoji picker positioning
  _Requirements: 6.6_

- [ ] 18.4 اختبار context menus عند حواف الشاشة
  _Requirements: 7.1_

- [ ] 18.5 اختبار responsive على أحجام مختلفة
  _Requirements: 10.1, 10.2, 10.3_

### 19. إصلاح Visual Inconsistencies

- [ ] 19.1 مراجعة جميع الألوان والتأكد من consistency
  _Requirements: 2.1_

- [ ] 19.2 مراجعة جميع الـ spacing والـ padding
  _Requirements: 1.1, 1.2_

- [ ] 19.3 مراجعة typography (font sizes, weights, line heights)
  _Requirements: ALL_

### 20. التوثيق والتسليم

- [ ] 20.1 تحديث README.md مع screenshots جديدة
  _Requirements: ALL_

- [ ] 20.2 توثيق CSS variables وكيفية تخصيصها
  _Requirements: 2.1_

- [ ] 20.3 عمل demo video أو GIFs للـ features الرئيسية
  _Requirements: ALL_

## Notes

- المهام المميزة بـ `*` اختيارية (optional) ويمكن تنفيذها لاحقاً
- يجب اختبار كل مهمة بعد الانتهاء منها قبل الانتقال للتالية
- يُفضل commit بعد كل مجموعة مهام مكتملة (مثلاً بعد 2.3، 3.6، 5.6، إلخ)

## Task Dependency Graph

```json
{
  "waves": [
    { "id": 0, "tasks": ["1.1", "1.2", "1.3", "1.4"] },
    { "id": 1, "tasks": ["2.1", "2.2", "2.3", "3.1", "3.2", "13.1", "13.2", "13.3"] },
    { "id": 2, "tasks": ["3.3", "3.4", "3.5", "3.6", "4.1", "4.2", "4.3", "4.4"] },
    { "id": 3, "tasks": ["5.1", "5.2", "5.3", "5.4", "5.5", "5.6", "6.1", "6.2", "6.3", "6.4", "6.5"] },
    { "id": 4, "tasks": ["7.1", "7.2", "7.3", "7.4", "8.1", "8.2", "8.3", "9.1", "9.2", "9.3", "9.4", "9.5"] },
    { "id": 5, "tasks": ["10.1", "10.2", "10.3", "10.4", "10.5", "10.6", "11.1", "11.2", "11.3"] },
    { "id": 6, "tasks": ["12.1", "12.2", "12.3", "12.4"] },
    { "id": 7, "tasks": ["14.1", "14.2", "14.3", "14.4", "14.5", "15.1", "15.2"] },
    { "id": 8, "tasks": ["16.1", "16.2", "16.3"] },
    { "id": 9, "tasks": ["17.1", "17.2", "17.3"] },
    { "id": 10, "tasks": ["18.1", "18.2", "18.3", "18.4", "18.5", "19.1", "19.2", "19.3"] },
    { "id": 11, "tasks": ["20.1", "20.2", "20.3"] }
  ]
}
```
