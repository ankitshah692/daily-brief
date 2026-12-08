'use strict';

export const THEME_STORAGE_KEY = 'morning-brief-theme';
const THEME_COLORS = {
  light: '#FAF7F2',
  dark: '#14130F',
};

function readStoredTheme() {
  try {
    const val = window.localStorage.getItem(THEME_STORAGE_KEY);
    return val === 'light' || val === 'dark' ? val : null;
  } catch {
    return null;
  }
}

function writeStoredTheme(theme) {
  try {
    window.localStorage.setItem(THEME_STORAGE_KEY, theme);
  } catch {
    // Ignore storage quota or private browsing errors.
  }
}

function readQueryTheme() {
  try {
    const val = new URLSearchParams(window.location.search).get('theme');
    return val === 'light' || val === 'dark' ? val : null;
  } catch {
    return null;
  }
}

export function resolveInitialTheme() {
  const queryTheme = readQueryTheme();
  if (queryTheme) return queryTheme;

  const stored = readStoredTheme();
  if (stored) return stored;

  const prefersDark =
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-color-scheme: dark)').matches;
  return prefersDark ? 'dark' : 'light';
}

export function getCurrentTheme() {
  const attr = document.documentElement.dataset.theme;
  return attr === 'dark' || attr === 'light' ? attr : resolveInitialTheme();
}

function updateToggleButton(btn, theme) {
  if (!btn) return;
  const isDark = theme === 'dark';
  btn.setAttribute('aria-pressed', String(isDark));
  btn.setAttribute(
    'aria-label',
    isDark ? 'Switch to light paper theme' : 'Switch to dark paper theme'
  );
  btn.setAttribute('title', isDark ? 'Switch to light theme' : 'Switch to dark theme');
  const labelEl = btn.querySelector('.theme-toggle-label');
  if (labelEl) {
    labelEl.textContent = isDark ? 'Light' : 'Dark';
  }
}

export function applyTheme(theme, { persist = false, emit = true } = {}) {
  const normalized = theme === 'dark' ? 'dark' : 'light';
  document.documentElement.dataset.theme = normalized;

  const metaTheme = document.querySelector('meta[name="theme-color"]');
  if (metaTheme) {
    metaTheme.setAttribute('content', THEME_COLORS[normalized]);
  }

  if (persist) {
    writeStoredTheme(normalized);
  }

  const toggleBtn = document.getElementById('theme-toggle');
  updateToggleButton(toggleBtn, normalized);

  if (emit) {
    window.dispatchEvent(new CustomEvent('themechange', { detail: { theme: normalized } }));
  }

  return normalized;
}

export function initTheme() {
  const initial = resolveInitialTheme();
  applyTheme(initial, { persist: false, emit: false });

  const toggleBtn = document.getElementById('theme-toggle');
  if (toggleBtn) {
    toggleBtn.addEventListener('click', () => {
      const next = getCurrentTheme() === 'dark' ? 'light' : 'dark';
      applyTheme(next, { persist: true, emit: true });
    });
  }

  if (typeof window.matchMedia === 'function') {
    const media = window.matchMedia('(prefers-color-scheme: dark)');
    const onSystemChange = (event) => {
      if (readQueryTheme() || readStoredTheme()) return;
      applyTheme(event.matches ? 'dark' : 'light', { persist: false, emit: true });
    };
    if (typeof media.addEventListener === 'function') {
      media.addEventListener('change', onSystemChange);
    }
  }

  return initial;
}
