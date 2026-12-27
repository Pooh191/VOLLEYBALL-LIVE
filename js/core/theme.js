/**
 * Dynamic Theme & Custom Branding Manager
 * Stores UI preferences only (no auth, no match data) in localStorage.
 */

import { APP_CONFIG } from './config.js';

const STORAGE_KEY = 'vl_ui_preferences_v1';

function hexToRgba(hex, alpha) {
  const clean = String(hex).replace('#', '');
  if (!/^[0-9a-fA-F]{6}$/.test(clean)) return `rgba(14, 165, 233, ${alpha})`;
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

export function loadPreferences() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { ...APP_CONFIG.defaultBrand, studentMode: false, sidebarCollapsed: false };
    return {
      ...APP_CONFIG.defaultBrand,
      studentMode: false,
      sidebarCollapsed: false,
      ...JSON.parse(raw),
    };
  } catch {
    return { ...APP_CONFIG.defaultBrand, studentMode: false, sidebarCollapsed: false };
  }
}

export function savePreferences(prefs) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(prefs));
  } catch {
    // Ignore storage quota/privacy mode errors cleanly
  }
}

export function applyPreferences(prefs) {
  const root = document.documentElement;
  root.dataset.theme = prefs.mode === 'light' ? 'light' : 'dark';
  root.dataset.graphicTheme = prefs.graphicTheme || 'broadcast-sky';
  root.dataset.studentMode = prefs.studentMode ? 'true' : 'false';

  if (prefs.primary) {
    root.style.setProperty('--brand-primary', prefs.primary);
    root.style.setProperty('--brand-primary-hover', prefs.primary);
    root.style.setProperty('--brand-primary-soft', hexToRgba(prefs.primary, 0.14));
  }
  if (prefs.secondary) {
    root.style.setProperty('--brand-secondary', prefs.secondary);
  }
  if (prefs.accent) {
    root.style.setProperty('--brand-accent', prefs.accent);
    root.style.setProperty('--brand-accent-soft', hexToRgba(prefs.accent, 0.16));
  }
  if (prefs.teamA) {
    root.style.setProperty('--team-a-color', prefs.teamA);
  }
  if (prefs.teamB) {
    root.style.setProperty('--team-b-color', prefs.teamB);
  }
  if (prefs.fontFamily) {
    root.style.setProperty(
      '--font-sans',
      `'${prefs.fontFamily}', 'Noto Sans Thai', -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif`
    );
  }
}

export function initTheme() {
  const prefs = loadPreferences();
  applyPreferences(prefs);
  return prefs;
}

export function toggleColorMode() {
  const prefs = loadPreferences();
  prefs.mode = prefs.mode === 'light' ? 'dark' : 'light';
  savePreferences(prefs);
  applyPreferences(prefs);
  return prefs.mode;
}

export function toggleStudentMode() {
  const prefs = loadPreferences();
  prefs.studentMode = !prefs.studentMode;
  savePreferences(prefs);
  applyPreferences(prefs);
  return prefs.studentMode;
}

export function updateBrandSettings(partial) {
  const prefs = { ...loadPreferences(), ...partial };
  savePreferences(prefs);
  applyPreferences(prefs);
  return prefs;
}

export function resetBrandSettings() {
  const current = loadPreferences();
  const next = {
    ...APP_CONFIG.defaultBrand,
    mode: current.mode,
    studentMode: current.studentMode,
    sidebarCollapsed: current.sidebarCollapsed,
  };
  savePreferences(next);
  applyPreferences(next);
  return next;
}
