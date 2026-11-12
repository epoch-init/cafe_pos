// @vitest-environment jsdom
import { describe, it, expect, beforeEach, vi } from 'vitest';
import useThemeStore, { getInitialTheme, applyThemeToDOM } from './themeStore';

describe('useThemeStore and theme helpers', () => {
  beforeEach(() => {
    localStorage.clear();
    document.documentElement.className = '';
    useThemeStore.setState({ theme: 'light' });
  });

  describe('getInitialTheme', () => {
    it('returns stored theme if dark or light', () => {
      localStorage.setItem('theme', 'dark');
      expect(getInitialTheme()).toBe('dark');

      localStorage.setItem('theme', 'light');
      expect(getInitialTheme()).toBe('light');
    });

    it('returns default light if invalid or empty in storage', () => {
      localStorage.setItem('theme', 'invalid_theme');
      expect(getInitialTheme()).toBe('light');

      localStorage.clear();
      expect(getInitialTheme()).toBe('light');
    });
  });

  describe('applyThemeToDOM', () => {
    it('adds dark class for dark theme', () => {
      applyThemeToDOM('dark');
      expect(document.documentElement.classList.contains('dark')).toBe(true);
    });

    it('removes dark class for light theme', () => {
      document.documentElement.classList.add('dark');
      applyThemeToDOM('light');
      expect(document.documentElement.classList.contains('dark')).toBe(false);
    });
  });

  describe('Zustand store actions', () => {
    it('sets theme to dark, updates storage, and adds class', () => {
      useThemeStore.getState().setTheme('dark');

      expect(useThemeStore.getState().theme).toBe('dark');
      expect(localStorage.getItem('theme')).toBe('dark');
      expect(document.documentElement.classList.contains('dark')).toBe(true);
    });

    it('sets theme to light, updates storage, and removes class', () => {
      document.documentElement.classList.add('dark');
      useThemeStore.getState().setTheme('light');

      expect(useThemeStore.getState().theme).toBe('light');
      expect(localStorage.getItem('theme')).toBe('light');
      expect(document.documentElement.classList.contains('dark')).toBe(false);
    });

    it('toggles theme back and forth', () => {
      useThemeStore.getState().setTheme('light');

      useThemeStore.getState().toggleTheme();
      expect(useThemeStore.getState().theme).toBe('dark');
      expect(document.documentElement.classList.contains('dark')).toBe(true);

      useThemeStore.getState().toggleTheme();
      expect(useThemeStore.getState().theme).toBe('light');
      expect(document.documentElement.classList.contains('dark')).toBe(false);
    });

    it('initTheme applies current theme from state to DOM', () => {
      useThemeStore.setState({ theme: 'dark' });
      useThemeStore.getState().initTheme();
      expect(document.documentElement.classList.contains('dark')).toBe(true);

      useThemeStore.setState({ theme: 'light' });
      useThemeStore.getState().initTheme();
      expect(document.documentElement.classList.contains('dark')).toBe(false);
    });
  });
});