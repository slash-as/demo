import { icon } from './icons';

export type Theme = 'light' | 'dark';

const STORAGE_KEY = 'nebula:theme';
const THEME_COLORS: Record<Theme, string> = {
  light: '#f6f6f8',
  dark: '#0b0b0f',
};

export function getTheme(): Theme {
  try {
    return localStorage.getItem(STORAGE_KEY) === 'dark' ? 'dark' : 'light';
  } catch {
    return 'light';
  }
}

export function applyTheme(theme: Theme): void {
  document.documentElement.dataset.theme = theme;
  document.documentElement.style.colorScheme = theme;

  const meta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
  if (meta) meta.content = THEME_COLORS[theme];

  try {
    localStorage.setItem(STORAGE_KEY, theme);
  } catch {
    // La preferenza resta valida per la sessione corrente.
  }
}

export function initTheme(): void {
  applyTheme(getTheme());
}

export function toggleTheme(): Theme {
  const next: Theme = getTheme() === 'light' ? 'dark' : 'light';
  applyTheme(next);
  return next;
}

export function themeIcon(theme: Theme, size = 19): string {
  return icon(theme === 'light' ? 'moon' : 'sun', size);
}

export function themeLabel(theme: Theme): string {
  return theme === 'light' ? 'Attiva tema scuro' : 'Attiva tema chiaro';
}
