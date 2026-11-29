import { useState } from 'react';
import { Moon, Sun } from 'lucide-react';
import { useI18n } from '../../i18n';
import { setTheme, storedTheme, type Theme } from '../../theme/theme';

/** Light / dark switch. Dark mode is applied by palette tokens in index.css. */
export function ThemeToggle() {
  const { t } = useI18n();
  const [theme, setState] = useState<Theme>(storedTheme);
  const next: Theme = theme === 'dark' ? 'light' : 'dark';
  return (
    <button
      id="theme-toggle-btn"
      type="button"
      onClick={() => { setTheme(next); setState(next); }}
      className="flex items-center justify-center min-h-8 min-w-8 px-2 py-1.5 rounded-lg bg-stone-100 hover:bg-stone-200/70 border border-stone-200/80 text-stone-800 transition-colors cursor-pointer shrink-0"
      aria-label={t(next === 'dark' ? 'navigation.theme_dark' : 'navigation.theme_light')}
      title={t(next === 'dark' ? 'navigation.theme_dark' : 'navigation.theme_light')}
    >
      {theme === 'dark' ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
    </button>
  );
}
