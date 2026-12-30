import React, { useState } from 'react';
import { textDirection, uiTextPair } from '../../constants/i18n';
import './AppHeader.css';

/**
 * AppHeader Component
 * 
 * The main header for A_TECH_CHAT application.
 * Features a WhatsApp-inspired design with RTL support.
 * 
 * Validates: Requirements 3.1, 3.2, 3.3, 3.4, 3.5
 * 
 * @param {Object} props
 * @param {Function} props.onSearch - Callback when search is performed
 * @param {Function} props.onMenuClick - Callback when menu button is clicked
 * @param {string} props.language - Current language ('ar' for Arabic, 'en' for English)
 * @param {string} props.logoUrl - Optional custom logo URL
 * @param {string} props.appName - App name to display (default: 'A_TECH_CHAT')
 */
const AppHeader = ({
  onSearch,
  onMenuClick,
  language = 'ar',
  logoUrl = null,
  appName = 'A_TECH_CHAT'
}) => {
  const [isSearchExpanded, setIsSearchExpanded] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');

  /**
   * Handle search icon click - expand the search bar
   */
  const handleSearchIconClick = () => {
    setIsSearchExpanded(true);
  };

  /**
   * Handle search input change
   */
  const handleSearchChange = (e) => {
    const query = e.target.value;
    setSearchQuery(query);
    
    // Call onSearch callback if provided
    if (onSearch) {
      onSearch(query);
    }
  };

  /**
   * Handle search form submission
   */
  const handleSearchSubmit = (e) => {
    e.preventDefault();
    
    // Call onSearch callback if provided
    if (onSearch) {
      onSearch(searchQuery);
    }
  };

  /**
   * Handle search close (clear and collapse)
   */
  const handleSearchClose = () => {
    setSearchQuery('');
    setIsSearchExpanded(false);
    
    // Notify parent that search was closed
    if (onSearch) {
      onSearch('');
    }
  };

  /**
   * Handle menu button click
   */
  const handleMenuClick = () => {
    if (onMenuClick) {
      onMenuClick();
    }
  };

  /**
   * Get placeholder text based on language
   */
  const getSearchPlaceholder = () => {
    return uiTextPair('ابحث...', 'Search...', language);
  };

  return (
    <header className="app-header" dir={textDirection(language)}>
      <div className="app-header-container">
        {/* Left section (menu on the far left) */}
        <div className="app-header-left">
          <button
            className="app-header-menu-button icon-button"
            onClick={handleMenuClick}
            aria-label={uiTextPair('القائمة', 'Menu', language)}
            title={uiTextPair('الإعدادات والخيارات', 'Settings and options', language)}
          >
            <svg
              className="icon"
              viewBox="0 0 24 24"
              width="24"
              height="24"
              fill="currentColor"
            >
              <path d="M12 8c1.1 0 2-.9 2-2s-.9-2-2-2-2 .9-2 2 .9 2 2 2zm0 2c-1.1 0-2 .9-2 2s.9 2 2 2 2-.9 2-2-.9-2-2-2zm0 6c-1.1 0-2 .9-2 2s.9 2 2 2 2-.9 2-2-.9-2-2-2z"/>
            </svg>
          </button>
        </div>

        {/* Center section (search) */}
        <div className="app-header-center">
          {!isSearchExpanded ? (
            <button
              className="app-header-search-button icon-button"
              onClick={handleSearchIconClick}
              aria-label={uiTextPair('بحث', 'Search', language)}
              title={uiTextPair('البحث في المحادثات', 'Search conversations', language)}
            >
              <svg
                className="icon"
                viewBox="0 0 24 24"
                width="24"
                height="24"
                fill="currentColor"
              >
                <path d="M15.5 14h-.79l-.28-.27A6.471 6.471 0 0 0 16 9.5 6.5 6.5 0 1 0 9.5 16c1.61 0 3.09-.59 4.23-1.57l.27.28v.79l5 4.99L20.49 19l-4.99-5zm-6 0C7.01 14 5 11.99 5 9.5S7.01 5 9.5 5 14 7.01 14 9.5 11.99 14 9.5 14z"/>
              </svg>
            </button>
          ) : (
            <form 
              className="app-header-search-form" 
              onSubmit={handleSearchSubmit}
            >
              <div className="search-input-container">
                <svg
                  className="search-icon"
                  viewBox="0 0 24 24"
                  width="20"
                  height="20"
                  fill="currentColor"
                >
                  <path d="M15.5 14h-.79l-.28-.27A6.471 6.471 0 0 0 16 9.5 6.5 6.5 0 1 0 9.5 16c1.61 0 3.09-.59 4.23-1.57l.27.28v.79l5 4.99L20.49 19l-4.99-5zm-6 0C7.01 14 5 11.99 5 9.5S7.01 5 9.5 5 14 7.01 14 9.5 11.99 14 9.5 14z"/>
                </svg>
                <input
                  type="text"
                  className="search-input"
                  placeholder={getSearchPlaceholder()}
                  value={searchQuery}
                  onChange={handleSearchChange}
                  autoFocus
                  aria-label={uiTextPair('حقل البحث', 'Search field', language)}
                />
                {searchQuery && (
                  <button
                    type="button"
                    className="search-clear-button icon-button"
                    onClick={handleSearchClose}
                    aria-label={uiTextPair('مسح البحث', 'Clear search', language)}
                  >
                    <svg
                      className="icon"
                      viewBox="0 0 24 24"
                      width="20"
                      height="20"
                      fill="currentColor"
                    >
                      <path d="M19 6.41L17.59 5 12 10.59 6.41 5 5 6.41 10.59 12 5 17.59 6.41 19 12 13.41 17.59 19 19 17.59 13.41 12z"/>
                    </svg>
                  </button>
                )}
                <button
                  type="button"
                  className="search-close-button icon-button"
                  onClick={handleSearchClose}
                  aria-label={uiTextPair('إغلاق البحث', 'Close search', language)}
                >
                  <svg
                    className="icon"
                    viewBox="0 0 24 24"
                    width="20"
                    height="20"
                    fill="currentColor"
                  >
                    <path d="M19 6.41L17.59 5 12 10.59 6.41 5 5 6.41 10.59 12 5 17.59 6.41 19 12 13.41 17.59 19 19 17.59 13.41 12z"/>
                  </svg>
                </button>
              </div>
            </form>
          )}
        </div>

        {/* Right section (logo and app name on the far right) */}
        <div className="app-header-right">
          <div className="app-header-logo-container">
            {logoUrl ? (
              <img 
                src={logoUrl} 
                alt={appName} 
                className="app-logo-image"
              />
            ) : (
              <div className="app-logo-placeholder">
                <svg
                  className="logo-icon"
                  viewBox="0 0 24 24"
                  width="32"
                  height="32"
                  fill="currentColor"
                >
                  <path d="M20 2H4c-1.1 0-2 .9-2 2v18l4-4h14c1.1 0 2-.9 2-2V4c0-1.1-.9-2-2-2zm0 14H6l-2 2V4h16v12z"/>
                  <path d="M7 9h2v2H7zm4 0h2v2h-2zm4 0h2v2h-2z"/>
                </svg>
              </div>
            )}
            <h1 className="app-name">{appName}</h1>
          </div>
        </div>
      </div>
    </header>
  );
};

export default AppHeader;
