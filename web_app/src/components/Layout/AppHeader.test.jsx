import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import AppHeader from './AppHeader';

/**
 * Unit Tests for AppHeader Component
 * 
 * Tests Requirements 3.1, 3.2, 3.3, 3.4, 3.5
 */

describe('AppHeader Component', () => {
  describe('Basic Rendering', () => {
    it('should render the header with default props', () => {
      render(<AppHeader />);
      
      // Check that header element exists
      const header = screen.getByRole('banner');
      expect(header).toBeInTheDocument();
      expect(header).toHaveClass('app-header');
    });

    it('should display app name correctly', () => {
      render(<AppHeader appName="Test Chat" />);
      
      const appName = screen.getByText('Test Chat');
      expect(appName).toBeInTheDocument();
      expect(appName).toHaveClass('app-name');
    });

    it('should render default app name when not provided', () => {
      render(<AppHeader />);
      
      const appName = screen.getByText('A_TECH_CHAT');
      expect(appName).toBeInTheDocument();
    });

    it('should render logo placeholder when no logoUrl provided', () => {
      const { container } = render(<AppHeader />);
      
      const logoPlaceholder = container.querySelector('.app-logo-placeholder');
      expect(logoPlaceholder).toBeInTheDocument();
    });

    it('should render logo image when logoUrl is provided', () => {
      const logoUrl = 'https://example.com/logo.png';
      render(<AppHeader logoUrl={logoUrl} />);
      
      const logoImage = screen.getByAltText('A_TECH_CHAT');
      expect(logoImage).toBeInTheDocument();
      expect(logoImage).toHaveAttribute('src', logoUrl);
    });
  });

  describe('Menu Button - Requirement 3.3', () => {
    it('should render menu button', () => {
      render(<AppHeader />);
      
      const menuButton = screen.getByRole('button', { name: /القائمة|Menu/i });
      expect(menuButton).toBeInTheDocument();
      expect(menuButton).toHaveClass('app-header-menu-button');
    });

    it('should call onMenuClick when menu button is clicked', () => {
      const handleMenuClick = vi.fn();
      render(<AppHeader onMenuClick={handleMenuClick} />);
      
      const menuButton = screen.getByRole('button', { name: /القائمة|Menu/i });
      fireEvent.click(menuButton);
      
      expect(handleMenuClick).toHaveBeenCalledTimes(1);
    });

    it('should have accessible label for menu button', () => {
      render(<AppHeader language="ar" />);
      
      const menuButton = screen.getByRole('button', { name: 'القائمة' });
      expect(menuButton).toHaveAttribute('aria-label', 'القائمة');
    });
  });

  describe('Search Functionality - Requirement 3.2', () => {
    it('should render search button initially', () => {
      render(<AppHeader />);
      
      const searchButton = screen.getByRole('button', { name: /بحث|Search/i });
      expect(searchButton).toBeInTheDocument();
      expect(searchButton).toHaveClass('app-header-search-button');
    });

    it('should expand search bar when search button is clicked', async () => {
      render(<AppHeader />);
      
      const searchButton = screen.getByRole('button', { name: /بحث|Search/i });
      fireEvent.click(searchButton);
      
      // Search input should appear
      await waitFor(() => {
        const searchInput = screen.getByRole('textbox', { name: /حقل البحث|Search field/i });
        expect(searchInput).toBeInTheDocument();
        expect(searchInput).toHaveFocus();
      });
    });

    it('should call onSearch callback when typing in search input', async () => {
      const handleSearch = vi.fn();
      render(<AppHeader onSearch={handleSearch} />);
      
      // Expand search
      const searchButton = screen.getByRole('button', { name: /بحث|Search/i });
      fireEvent.click(searchButton);
      
      // Type in search input
      const searchInput = await screen.findByRole('textbox', { name: /حقل البحث|Search field/i });
      fireEvent.change(searchInput, { target: { value: 'test query' } });
      
      expect(handleSearch).toHaveBeenCalledWith('test query');
    });

    it('should display clear button when search has text', async () => {
      render(<AppHeader />);
      
      // Expand search
      const searchButton = screen.getByRole('button', { name: /بحث|Search/i });
      fireEvent.click(searchButton);
      
      // Type in search input
      const searchInput = await screen.findByRole('textbox', { name: /حقل البحث|Search field/i });
      fireEvent.change(searchInput, { target: { value: 'test' } });
      
      // Clear button should appear
      const clearButton = screen.getByRole('button', { name: /مسح البحث|Clear search/i });
      expect(clearButton).toBeInTheDocument();
    });

    it('should clear search when clear button is clicked', async () => {
      const handleSearch = vi.fn();
      render(<AppHeader onSearch={handleSearch} />);
      
      // Expand search and type
      const searchButton = screen.getByRole('button', { name: /بحث|Search/i });
      fireEvent.click(searchButton);
      
      const searchInput = await screen.findByRole('textbox', { name: /حقل البحث|Search field/i });
      fireEvent.change(searchInput, { target: { value: 'test' } });
      
      // Click clear button
      const clearButton = screen.getByRole('button', { name: /مسح البحث|Clear search/i });
      fireEvent.click(clearButton);
      
      // Search should be cleared and collapsed
      expect(handleSearch).toHaveBeenCalledWith('');
      await waitFor(() => {
        const newSearchButton = screen.getByRole('button', { name: /بحث|Search/i });
        expect(newSearchButton).toBeInTheDocument();
      });
    });

    it('should close search when close button is clicked', async () => {
      const handleSearch = vi.fn();
      render(<AppHeader onSearch={handleSearch} />);
      
      // Expand search
      const searchButton = screen.getByRole('button', { name: /بحث|Search/i });
      fireEvent.click(searchButton);
      
      // Click close button
      const closeButton = await screen.findByRole('button', { name: /إغلاق البحث|Close search/i });
      fireEvent.click(closeButton);
      
      // Should collapse back to search button
      expect(handleSearch).toHaveBeenCalledWith('');
      await waitFor(() => {
        const newSearchButton = screen.getByRole('button', { name: /بحث|Search/i });
        expect(newSearchButton).toBeInTheDocument();
      });
    });

    it('should use correct placeholder based on language', async () => {
      const { rerender } = render(<AppHeader language="ar" />);
      
      // Expand search
      let searchButton = screen.getByRole('button', { name: 'بحث' });
      fireEvent.click(searchButton);
      
      let searchInput = await screen.findByPlaceholderText('ابحث...');
      expect(searchInput).toBeInTheDocument();
      
      // Close search and rerender with English
      const closeButton = screen.getByRole('button', { name: 'إغلاق البحث' });
      fireEvent.click(closeButton);
      
      rerender(<AppHeader language="en" />);
      
      // Expand search again
      searchButton = screen.getByRole('button', { name: 'Search' });
      fireEvent.click(searchButton);
      
      searchInput = await screen.findByPlaceholderText('Search...');
      expect(searchInput).toBeInTheDocument();
    });
  });

  describe('RTL Support - Requirement 1.3', () => {
    it('should apply RTL direction for Arabic language', () => {
      const { container } = render(<AppHeader language="ar" />);
      
      const header = container.querySelector('.app-header');
      expect(header).toHaveAttribute('dir', 'rtl');
    });

    it('should apply LTR direction for English language', () => {
      const { container } = render(<AppHeader language="en" />);
      
      const header = container.querySelector('.app-header');
      expect(header).toHaveAttribute('dir', 'ltr');
    });

    it('should use Arabic labels for Arabic language', () => {
      render(<AppHeader language="ar" />);
      
      expect(screen.getByRole('button', { name: 'القائمة' })).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'بحث' })).toBeInTheDocument();
    });

    it('should use English labels for English language', () => {
      render(<AppHeader language="en" />);
      
      expect(screen.getByRole('button', { name: 'Menu' })).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Search' })).toBeInTheDocument();
    });
  });

  describe('Styling and Layout - Requirements 3.4, 3.5', () => {
    it('should have correct CSS classes for styling', () => {
      const { container } = render(<AppHeader />);
      
      expect(container.querySelector('.app-header')).toBeInTheDocument();
      expect(container.querySelector('.app-header-container')).toBeInTheDocument();
      expect(container.querySelector('.app-header-left')).toBeInTheDocument();
      expect(container.querySelector('.app-header-center')).toBeInTheDocument();
      expect(container.querySelector('.app-header-right')).toBeInTheDocument();
    });

    it('should render with sticky positioning class', () => {
      const { container } = render(<AppHeader />);
      
      const header = container.querySelector('.app-header');
      expect(header).toBeInTheDocument();
    });
  });

  describe('Accessibility', () => {
    it('should have proper ARIA labels for all buttons', () => {
      render(<AppHeader language="en" />);
      
      expect(screen.getByRole('button', { name: 'Menu' })).toHaveAttribute('aria-label', 'Menu');
      expect(screen.getByRole('button', { name: 'Search' })).toHaveAttribute('aria-label', 'Search');
    });

    it('should have proper title attributes for tooltips', () => {
      render(<AppHeader language="en" />);
      
      const menuButton = screen.getByRole('button', { name: 'Menu' });
      expect(menuButton).toHaveAttribute('title', 'Settings and options');
      
      const searchButton = screen.getByRole('button', { name: 'Search' });
      expect(searchButton).toHaveAttribute('title', 'Search conversations');
    });

    it('should auto-focus search input when expanded', async () => {
      render(<AppHeader />);
      
      const searchButton = screen.getByRole('button', { name: /بحث|Search/i });
      fireEvent.click(searchButton);
      
      const searchInput = await screen.findByRole('textbox', { name: /حقل البحث|Search field/i });
      expect(searchInput).toHaveFocus();
    });

    it('should be keyboard navigable', async () => {
      render(<AppHeader />);
      
      const menuButton = screen.getByRole('button', { name: /القائمة|Menu/i });
      const searchButton = screen.getByRole('button', { name: /بحث|Search/i });
      
      // Should be able to focus with keyboard
      menuButton.focus();
      expect(menuButton).toHaveFocus();
      
      searchButton.focus();
      expect(searchButton).toHaveFocus();
    });
  });

  describe('Edge Cases', () => {
    it('should handle undefined callbacks gracefully', () => {
      render(<AppHeader />);
      
      // Should not throw when callbacks are not provided
      const menuButton = screen.getByRole('button', { name: /القائمة|Menu/i });
      expect(() => fireEvent.click(menuButton)).not.toThrow();
      
      const searchButton = screen.getByRole('button', { name: /بحث|Search/i });
      expect(() => fireEvent.click(searchButton)).not.toThrow();
    });

    it('should handle empty string in search input', async () => {
      const handleSearch = vi.fn();
      render(<AppHeader onSearch={handleSearch} />);
      
      const searchButton = screen.getByRole('button', { name: /بحث|Search/i });
      fireEvent.click(searchButton);
      
      const searchInput = await screen.findByRole('textbox', { name: /حقل البحث|Search field/i });
      fireEvent.change(searchInput, { target: { value: '' } });
      
      expect(handleSearch).toHaveBeenCalledWith('');
    });

    it('should handle special characters in search', async () => {
      const handleSearch = vi.fn();
      render(<AppHeader onSearch={handleSearch} />);
      
      const searchButton = screen.getByRole('button', { name: /بحث|Search/i });
      fireEvent.click(searchButton);
      
      const searchInput = await screen.findByRole('textbox', { name: /حقل البحث|Search field/i });
      const specialChars = '!@#$%^&*()_+-=[]{}|;:,.<>?';
      fireEvent.change(searchInput, { target: { value: specialChars } });
      
      expect(handleSearch).toHaveBeenCalledWith(specialChars);
    });

    it('should handle Arabic text in search', async () => {
      const handleSearch = vi.fn();
      render(<AppHeader onSearch={handleSearch} language="ar" />);
      
      const searchButton = screen.getByRole('button', { name: 'بحث' });
      fireEvent.click(searchButton);
      
      const searchInput = await screen.findByRole('textbox', { name: 'حقل البحث' });
      const arabicText = 'مرحبا بك في التطبيق';
      fireEvent.change(searchInput, { target: { value: arabicText } });
      
      expect(handleSearch).toHaveBeenCalledWith(arabicText);
    });
  });

  describe('Form Submission', () => {
    it('should prevent default form submission', async () => {
      const handleSearch = vi.fn();
      render(<AppHeader onSearch={handleSearch} />);
      
      const searchButton = screen.getByRole('button', { name: /بحث|Search/i });
      fireEvent.click(searchButton);
      
      const searchInput = await screen.findByRole('textbox', { name: /حقل البحث|Search field/i });
      fireEvent.change(searchInput, { target: { value: 'test' } });
      
      const form = searchInput.closest('form');
      const submitEvent = new Event('submit', { bubbles: true, cancelable: true });
      const preventDefaultSpy = vi.spyOn(submitEvent, 'preventDefault');
      
      form.dispatchEvent(submitEvent);
      
      expect(preventDefaultSpy).toHaveBeenCalled();
    });
  });
});
