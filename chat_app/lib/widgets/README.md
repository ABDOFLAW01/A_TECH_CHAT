# Avatar Widget

A flexible and feature-rich avatar component for displaying user profile images with fallback initials, online status indicators, and loading states.

## Features

- **Multiple Size Variants**: xs (32px), sm (40px), md (60px), lg (200px)
- **Fallback Initials**: Automatically generates initials from names when no image is available
- **International Support**: Handles both English and Arabic names correctly
- **Online Status Indicator**: Shows a green dot for online users
- **Loading State**: Displays a pulse animation while loading
- **Custom Styling**: Supports custom background colors
- **Accessibility**: Includes proper alt text for screen readers

## Requirements Validation

This component validates the following requirements:
- **Requirement 4.3**: User profile display
- **Requirement 5.1**: Chat list visual elements
- **Requirement 8.2**: Responsive UI components

## Usage

### Basic Usage

```dart
import 'package:chat_app/widgets/avatar.dart';

Avatar(
  alt: 'John Doe',
  fallbackName: 'John Doe',
  size: AvatarSize.md,
)
```

### With Image

```dart
Avatar(
  src: 'https://example.com/avatar.jpg',
  alt: 'John Doe',
  fallbackName: 'John Doe',
  size: AvatarSize.sm,
)
```

### With Online Status

```dart
Avatar(
  alt: 'Jane Smith',
  fallbackName: 'Jane Smith',
  size: AvatarSize.md,
  isOnline: true,
)
```

### Loading State

```dart
Avatar(
  alt: 'Loading User',
  fallbackName: 'Loading User',
  size: AvatarSize.md,
  loading: true,
)
```

### Custom Background Color

```dart
Avatar(
  alt: 'Custom User',
  fallbackName: 'Custom User',
  size: AvatarSize.md,
  backgroundColor: Colors.purple,
)
```

## Integration Examples

### In Chat List

```dart
ListTile(
  leading: Avatar(
    alt: chatUser.name,
    fallbackName: chatUser.name,
    size: AvatarSize.sm,
    isOnline: chatUser.isOnline,
  ),
  title: Text(chatUser.name),
  subtitle: Text('Last message...'),
)
```

### In Chat Header

```dart
AppBar(
  leading: Avatar(
    alt: chatName,
    fallbackName: chatName,
    size: AvatarSize.md,
    isOnline: isUserOnline,
  ),
  title: Text(chatName),
)
```

### In Group Member List

```dart
Row(
  children: [
    Avatar(
      alt: member.name,
      fallbackName: member.name,
      size: AvatarSize.xs,
    ),
    SizedBox(width: 8),
    Text(member.name),
  ],
)
```

### In Profile Panel

```dart
Center(
  child: Avatar(
    src: user.avatarUrl,
    alt: user.name,
    fallbackName: user.name,
    size: AvatarSize.lg,
    isOnline: user.isOnline,
  ),
)
```

## Migrating from CircleAvatar

Replace existing `CircleAvatar` widgets with the new `Avatar` component:

**Before:**
```dart
CircleAvatar(
  child: Text(name.isNotEmpty ? name[0] : '?'),
)
```

**After:**
```dart
Avatar(
  alt: name,
  fallbackName: name,
  size: AvatarSize.sm,
)
```

## Props

| Prop | Type | Default | Description |
|------|------|---------|-------------|
| `src` | `String?` | `null` | URL for the avatar image |
| `alt` | `String` | required | Accessibility label (user's name) |
| `size` | `AvatarSize` | `AvatarSize.md` | Size variant (xs, sm, md, lg) |
| `fallbackName` | `String?` | `null` | Name to generate initials from |
| `isOnline` | `bool` | `false` | Show online status indicator |
| `loading` | `bool` | `false` | Show loading state |
| `role` | `String?` | `null` | Optional role indicator (future use) |
| `backgroundColor` | `Color?` | `null` | Custom background color |

## Size Reference

The avatar sizes correspond to these CSS-like variables:

- `AvatarSize.xs` → 32px (var(--avatar-xs))
- `AvatarSize.sm` → 40px (var(--avatar-sm))
- `AvatarSize.md` → 60px (var(--avatar-md))
- `AvatarSize.lg` → 200px (var(--avatar-lg))

These sizes are also available as constants in `AvatarSizes`:

```dart
import 'package:chat_app/theme/whatsapp_theme.dart';

AvatarSizes.xs  // 32.0
AvatarSizes.sm  // 40.0
AvatarSizes.md  // 60.0
AvatarSizes.lg  // 200.0
```

## Internationalization

The Avatar component properly handles names in different languages:

### English Names
```dart
Avatar(
  alt: 'John Doe',
  fallbackName: 'John Doe',  // Shows: JD
  size: AvatarSize.md,
)
```

### Arabic Names
```dart
Avatar(
  alt: 'محمد أحمد',
  fallbackName: 'محمد أحمد',  // Shows: مأ
  size: AvatarSize.md,
)
```

### Single Word Names
```dart
Avatar(
  alt: 'Superman',
  fallbackName: 'Superman',  // Shows: SU (first 2 chars)
  size: AvatarSize.md,
)
```

## Testing

Run the test suite to verify functionality:

```bash
flutter test test/widgets/avatar_test.dart
```

The test suite includes:
- Initials generation for English and Arabic names
- Size variants validation
- Online status indicator visibility
- Loading state display
- Custom background colors
- Edge case handling (empty names, whitespace, etc.)

## Demo

To see the Avatar component in action, run the demo screen:

```dart
import 'package:chat_app/widgets/avatar_demo.dart';

Navigator.push(
  context,
  MaterialPageRoute(builder: (_) => AvatarDemoScreen()),
);
```
