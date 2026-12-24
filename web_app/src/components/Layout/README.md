# Layout Components

This directory contains the main layout components for the A_TECH_CHAT application.

## Components

### AppHeader

The main application header component with WhatsApp-inspired design.

**Location:** `AppHeader.jsx`

**Validates Requirements:** 3.1, 3.2, 3.3, 3.4, 3.5

#### Features

- **Logo and App Name** (far right in RTL, far left in LTR) - Requirement 3.1
- **Search Functionality** - Icon that expands to full search bar - Requirement 3.2
- **Menu Button** (far left in RTL, far right in LTR) - Three-dot menu - Requirement 3.3
- **Fixed Positioning** - Stays at top during scrolling - Requirement 3.5
- **Proper Styling** - Background color `var(--bg-secondary)`, height `60px` - Requirement 3.4
- **RTL/LTR Support** - Full bidirectional text support
- **Smooth Animations** - Expand/collapse transitions for search
- **Touch-Friendly** - 44px minimum touch targets for mobile
- **Keyboard Accessible** - Full keyboard navigation support
- **Responsive Design** - Adapts to mobile, tablet, and desktop

#### Props

| Prop | Type | Required | Default | Description |
|------|------|----------|---------|-------------|
| `onSearch` | `Function` | No | - | Callback function called when user types in search. Receives search query string as parameter. |
| `onMenuClick` | `Function` | No | - | Callback function called when menu button is clicked. |
| `language` | `String` | No | `'ar'` | Current language. `'ar'` for Arabic (RTL), `'en'` for English (LTR). |
| `logoUrl` | `String` | No | `null` | URL of custom logo image. If not provided, displays default chat icon. |
| `appName` | `String` | No | `'A_TECH_CHAT'` | Application name to display next to logo. |

#### Usage Examples

##### Basic Usage (Arabic/RTL)

```jsx
import AppHeader from './components/Layout/AppHeader';

function App() {
  const handleSearch = (query) => {
    console.log('Search query:', query);
    // Perform search logic here
  };

  const handleMenuClick = () => {
    console.log('Menu clicked');
    // Open settings/menu here
  };

  return (
    <AppHeader
      onSearch={handleSearch}
      onMenuClick={handleMenuClick}
      language="ar"
    />
  );
}
```

##### English/LTR Version

```jsx
<AppHeader
  onSearch={handleSearch}
  onMenuClick={handleMenuClick}
  language="en"
  appName="Tech Chat"
/>
```

##### With Custom Logo

```jsx
<AppHeader
  logoUrl="/path/to/logo.png"
  appName="My Custom Chat"
  onSearch={handleSearch}
  onMenuClick={handleMenuClick}
  language="en"
/>
```

##### With State Management

```jsx
import { useState } from 'react';

function App() {
  const [searchResults, setSearchResults] = useState([]);
  const [isMenuOpen, setIsMenuOpen] = useState(false);

  const handleSearch = (query) => {
    if (!query.trim()) {
      setSearchResults([]);
      return;
    }
    // Fetch search results
    fetchSearchResults(query).then(setSearchResults);
  };

  const handleMenuClick = () => {
    setIsMenuOpen(prev => !prev);
  };

  return (
    <>
      <AppHeader
        onSearch={handleSearch}
        onMenuClick={handleMenuClick}
        language="ar"
      />
      {/* Render search results or menu */}
    </>
  );
}
```

##### With Debounced Search (Performance)

```jsx
import { useState, useCallback } from 'react';

function App() {
  const [debouncedSearch] = useDebounce(); // Your debounce hook

  const handleSearch = useCallback((query) => {
    debouncedSearch(() => {
      // Perform API call
      fetch(`/api/search?q=${encodeURIComponent(query)}`)
        .then(res => res.json())
        .then(data => console.log(data));
    }, 300);
  }, []);

  return (
    <AppHeader
      onSearch={handleSearch}
      onMenuClick={() => {/* ... */}}
      language="ar"
    />
  );
}
```

#### Styling

The component uses CSS variables from `styles/variables.css`:

- `--bg-secondary` - Header background color
- `--header-height` - Header height (60px)
- `--color-text-primary` - Primary text color
- `--color-icon-primary` - Icon color
- `--color-accent` - Accent color for focus states
- `--transition-hover` - Hover transition timing
- `--transition-normal` - Normal transition timing
- And many more...

Custom styles can be overridden in `AppHeader.css`.

#### Animations

- **Search Expansion** - Smooth scale and fade animation (200ms)
- **Hover Effects** - Icons lighten on hover (150ms)
- **Focus States** - Accent-colored outline for accessibility
- **Button Press** - Slight scale-down on active state

All animations respect `prefers-reduced-motion` for accessibility.

#### Accessibility

- **ARIA Labels** - All buttons have proper `aria-label` attributes
- **Keyboard Navigation** - Full keyboard support with Tab/Enter
- **Focus Indicators** - Clear focus outlines for keyboard users
- **Screen Reader Support** - Semantic HTML with proper roles
- **Touch Targets** - Minimum 44x44px for mobile users
- **Reduced Motion** - Respects user's motion preferences

#### Browser Support

- Modern browsers (Chrome, Firefox, Safari, Edge)
- Mobile browsers (iOS Safari, Chrome Android)
- RTL text support for Arabic and other RTL languages

#### CSS Classes

Main classes you can use for styling customization:

- `.app-header` - Main header container
- `.app-header-container` - Inner container with max-width
- `.app-header-left` - Left section (menu)
- `.app-header-center` - Center section (search)
- `.app-header-right` - Right section (logo + name)
- `.app-header-menu-button` - Menu button
- `.app-header-search-button` - Search button (before expansion)
- `.app-header-search-form` - Expanded search form
- `.search-input` - Search text input
- `.app-logo-image` / `.app-logo-placeholder` - Logo
- `.app-name` - App name text

#### Testing

Unit tests are available in `AppHeader.test.jsx`. Run tests with:

```bash
npm test
```

Tests cover:
- Basic rendering
- Search functionality
- Menu button interaction
- RTL/LTR layout
- Accessibility features
- Edge cases

#### Notes

- The component is fully controlled - parent component manages search state
- Search input auto-focuses when expanded for better UX
- Clear button appears only when search has text
- Logo uses a default chat icon if no `logoUrl` provided
- App name is hidden on very small screens (<768px) to save space

#### Requirements Mapping

- **Requirement 3.1** ✓ - Display app logo and name on the far right (RTL)
- **Requirement 3.2** ✓ - Search icon that expands to full search bar when clicked
- **Requirement 3.3** ✓ - Three-dot menu icon on far left for settings/options
- **Requirement 3.4** ✓ - Background color `var(--bg-secondary)`, height `60px`
- **Requirement 3.5** ✓ - Fixed positioning at top during scrolling

---

## Future Components

The following components will be added to this directory:

- `ChatSidebar.jsx` - Chat list sidebar (Tasks 3.1-3.6)
- `MessageArea.jsx` - Message display area (Tasks 4.1-4.4)
- `DetailsPanel.jsx` - Contact/group details panel (Tasks 10.1-10.6)

Each component will follow the same structure with:
- Main component file (.jsx)
- Styles file (.css)
- Test file (.test.jsx)
- Usage examples (.example.jsx)
- Documentation in this README
