import React, { useState } from 'react';
import AppHeader from './AppHeader';

/**
 * AppHeader Usage Examples
 * 
 * This file demonstrates various ways to use the AppHeader component.
 * You can import and adapt these examples in your application.
 */

// Example 1: Basic Usage with Arabic (default)
export const BasicArabicExample = () => {
  const handleSearch = (query) => {
    console.log('Search query:', query);
  };

  const handleMenuClick = () => {
    console.log('Menu clicked');
  };

  return (
    <AppHeader
      onSearch={handleSearch}
      onMenuClick={handleMenuClick}
      language="ar"
    />
  );
};

// Example 2: English Version
export const EnglishExample = () => {
  const handleSearch = (query) => {
    console.log('Search query:', query);
  };

  const handleMenuClick = () => {
    console.log('Menu clicked');
  };

  return (
    <AppHeader
      onSearch={handleSearch}
      onMenuClick={handleMenuClick}
      language="en"
      appName="Tech Chat"
    />
  );
};

// Example 3: With Custom Logo
export const CustomLogoExample = () => {
  return (
    <AppHeader
      logoUrl="https://example.com/logo.png"
      appName="My Custom Chat"
      language="en"
      onSearch={(query) => console.log('Searching:', query)}
      onMenuClick={() => console.log('Open menu')}
    />
  );
};

// Example 4: With State Management (Complete Example)
export const StatefulExample = () => {
  const [searchResults, setSearchResults] = useState([]);
  const [isMenuOpen, setIsMenuOpen] = useState(false);

  const handleSearch = (query) => {
    if (query.trim() === '') {
      setSearchResults([]);
      return;
    }

    // Simulate search functionality
    const mockResults = [
      { id: 1, name: 'محمد', message: 'مرحبا' },
      { id: 2, name: 'فاطمة', message: 'كيف حالك؟' },
      { id: 3, name: 'أحمد', message: 'صباح الخير' },
    ].filter(item => 
      item.name.includes(query) || item.message.includes(query)
    );

    setSearchResults(mockResults);
    console.log('Search results:', mockResults);
  };

  const handleMenuClick = () => {
    setIsMenuOpen(!isMenuOpen);
    console.log('Menu toggled:', !isMenuOpen);
  };

  return (
    <div>
      <AppHeader
        onSearch={handleSearch}
        onMenuClick={handleMenuClick}
        language="ar"
      />
      
      {/* Display search results */}
      {searchResults.length > 0 && (
        <div style={{ padding: '20px', backgroundColor: '#202c33' }}>
          <h3 style={{ color: '#e9edef' }}>نتائج البحث:</h3>
          <ul style={{ color: '#8696a0' }}>
            {searchResults.map(result => (
              <li key={result.id}>
                {result.name}: {result.message}
              </li>
            ))}
          </ul>
        </div>
      )}
      
      {/* Display menu state */}
      {isMenuOpen && (
        <div style={{ padding: '20px', backgroundColor: '#111b21', color: '#e9edef' }}>
          <p>القائمة مفتوحة</p>
        </div>
      )}
    </div>
  );
};

// Example 5: With Debounced Search (Performance Optimization)
export const DebouncedSearchExample = () => {
  const [, setSearchQuery] = useState('');

  // Debounce search to avoid too many API calls
  const handleSearch = (query) => {
    setSearchQuery(query);
    
    // Clear previous timeout
    if (window.searchTimeout) {
      clearTimeout(window.searchTimeout);
    }

    // Set new timeout
    window.searchTimeout = setTimeout(() => {
      if (query.trim()) {
        // Perform actual search here
        console.log('Performing search for:', query);
        // Example: fetch(`/api/search?q=${encodeURIComponent(query)}`)
      }
    }, 300); // 300ms delay
  };

  return (
    <AppHeader
      onSearch={handleSearch}
      onMenuClick={() => console.log('Menu clicked')}
      language="ar"
    />
  );
};

// Example 6: Integration with Router (React Router)
export const RouterIntegratedExample = () => {
  // Note: This assumes you have react-router-dom installed
  // import { useNavigate } from 'react-router-dom';
  // const navigate = useNavigate();

  const handleSearch = (query) => {
    if (query.trim()) {
      // Navigate to search results page
      // navigate(`/search?q=${encodeURIComponent(query)}`);
      console.log('Navigate to search page with query:', query);
    }
  };

  const handleMenuClick = () => {
    // Navigate to settings page
    // navigate('/settings');
    console.log('Navigate to settings page');
  };

  return (
    <AppHeader
      onSearch={handleSearch}
      onMenuClick={handleMenuClick}
      language="ar"
    />
  );
};

// Example 7: With Analytics Tracking
export const AnalyticsExample = () => {
  const handleSearch = (query) => {
    // Track search event
    if (window.gtag) {
      window.gtag('event', 'search', {
        search_term: query
      });
    }
    
    console.log('Search tracked:', query);
  };

  const handleMenuClick = () => {
    // Track menu click
    if (window.gtag) {
      window.gtag('event', 'menu_click', {
        location: 'header'
      });
    }
    
    console.log('Menu click tracked');
  };

  return (
    <AppHeader
      onSearch={handleSearch}
      onMenuClick={handleMenuClick}
      language="ar"
    />
  );
};

// Example 8: Dynamic Language Switching
export const LanguageSwitchExample = () => {
  const [language, setLanguage] = useState('ar');

  const toggleLanguage = () => {
    setLanguage(lang => lang === 'ar' ? 'en' : 'ar');
  };

  return (
    <div>
      <button 
        onClick={toggleLanguage}
        style={{
          margin: '10px',
          padding: '10px 20px',
          backgroundColor: '#00a884',
          color: 'white',
          border: 'none',
          borderRadius: '8px',
          cursor: 'pointer'
        }}
      >
        {language === 'ar' ? 'Switch to English' : 'التبديل إلى العربية'}
      </button>
      
      <AppHeader
        language={language}
        appName={language === 'ar' ? 'تِك شات' : 'Tech Chat'}
        onSearch={(query) => console.log('Search:', query)}
        onMenuClick={() => console.log('Menu clicked')}
      />
    </div>
  );
};

