import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import { registerPwaServiceWorker } from './core/pwaLogic';
import './index.css';
import { AppErrorBoundary } from './ui/components/AppErrorBoundary.tsx';

const rootElement = document.getElementById('root');
if (!rootElement) {
  throw new Error('Root element #root bulunamadı.');
}

createRoot(rootElement).render(
  <StrictMode>
    <AppErrorBoundary>
      <App />
    </AppErrorBoundary>
  </StrictMode>
);

registerPwaServiceWorker(import.meta.env.PROD);
