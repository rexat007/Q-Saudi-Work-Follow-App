import {startRuntimeGeneration} from './runtime/pwaUpdate';
import {StrictMode} from 'react';
import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import './index.css';
import { applyTheme, storedTheme } from './theme/theme';
import { AuthProvider } from './firebase/authContext';
import { I18nProvider } from './i18n';
import { ErrorBoundary } from './components/common/ErrorBoundary';

startRuntimeGeneration();
applyTheme(storedTheme());

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ErrorBoundary>
      <AuthProvider>
        <I18nProvider>
          <App />
        </I18nProvider>
      </AuthProvider>
    </ErrorBoundary>
  </StrictMode>,
);
