import { useState, useEffect, useCallback } from 'react';
import { useIsClient } from './useIsClient';

type Theme = 'light' | 'dark';

/** Tema salvo; sem ele, a preferência do sistema. */
function readInitialTheme(): Theme {
  const saved = localStorage.getItem('theme');
  if (saved === 'light' || saved === 'dark') return saved;
  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

export function useTheme() {
  // Initialize theme state to undefined or null to indicate it hasn't been determined yet
  const [theme, setTheme] = useState<Theme | undefined>(undefined);

  // Lido uma vez, no primeiro render do navegador (nunca no servidor nem na hidratação).
  const isClient = useIsClient();
  if (isClient && theme === undefined) setTheme(readInitialTheme());

  useEffect(() => {
    // This effect now primarily handles changes initiated by toggleTheme
    // and ensures localStorage is updated.
    if (theme) { // Only run if theme is determined
      const root = window.document.documentElement;
      if (theme === 'dark') {
        if (!root.classList.contains('dark')) root.classList.add('dark');
      } else {
        if (root.classList.contains('dark')) root.classList.remove('dark');
      }
      localStorage.setItem('theme', theme);
    }
  }, [theme]); // Runs when theme state changes

  const toggleTheme = useCallback(() => {
    setTheme((prevTheme) => {
      const newTheme = prevTheme === 'light' ? 'dark' : 'light';
      // The useEffect above will handle class and localStorage update
      return newTheme;
    });
  }, []);

  return { theme: theme || 'light', toggleTheme }; // Return a default if still undefined, or handle loading state
} 