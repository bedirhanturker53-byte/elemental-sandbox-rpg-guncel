import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import { registerPwaServiceWorker, unregisterAndClearPwaCaches } from './core/pwaLogic';
import './index.css';
import { AppErrorBoundary } from './ui/components/AppErrorBoundary.tsx';

console.info('[boot] main.tsx loaded');

function renderBootFallbackError(target: HTMLElement, error: unknown): void {
  const errObj = error instanceof Error ? error : new Error(String(error));
  const firstLine = (errObj.stack ?? '')
    .split('\n')
    .map((line) => line.trim())
    .find((line) => line.startsWith('at ') || line.includes('.tsx:') || line.includes('.ts:'));

  target.replaceChildren();

  const wrapper = document.createElement('div');
  wrapper.className =
    'fixed inset-0 z-[9999] flex items-center justify-center bg-[#0b1120] p-4 text-[#e8eef7]';

  const card = document.createElement('div');
  card.className =
    'w-full max-w-lg rounded-lg border border-[#ef4444]/60 bg-[#0f172a] p-5 text-left shadow-2xl';

  const heading = document.createElement('div');
  heading.className = 'text-base font-extrabold text-[#f87171]';
  heading.textContent = '⚠ Başlatma Hatası';

  const details = document.createElement('pre');
  details.className =
    'mt-3 max-h-48 overflow-auto whitespace-pre-wrap break-all rounded border border-[#354c73] bg-[#080e1c] p-3 font-mono text-xs text-[#fca5a5]';
  details.textContent = `${errObj.name}: ${errObj.message}${firstLine ? `\nKonum: ${firstLine}` : ''}${errObj.stack ? `\n\n${errObj.stack}` : ''}`;

  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className =
    'mt-4 cursor-pointer rounded border border-[#f59e0b] bg-[#78350f] px-4 py-2 text-xs font-extrabold text-[#fef3c7]';
  btn.textContent = '🧹 Önbelleği Temizle & Yeniden Başlat';
  btn.addEventListener('click', () => {
    void unregisterAndClearPwaCaches().finally(() => {
      window.location.reload();
    });
  });

  card.append(heading, details, btn);
  wrapper.append(card);
  target.append(wrapper);
}

const rootElement = document.getElementById('root');
if (!rootElement) {
  throw new Error('Root element #root bulunamadı.');
}

try {
  createRoot(rootElement).render(
    <StrictMode>
      <AppErrorBoundary>
        <App />
      </AppErrorBoundary>
    </StrictMode>
  );
  console.info('[boot] React root.render() dispatched');
} catch (bootErr: unknown) {
  console.error('[boot] Fatal React mount error:', bootErr);
  renderBootFallbackError(rootElement, bootErr);
}

// Strictly non-blocking post-mount Service Worker / cache sync
if (typeof window !== 'undefined') {
  window.setTimeout(() => {
    try {
      registerPwaServiceWorker(import.meta.env.PROD);
    } catch (swErr: unknown) {
      console.warn('[boot] Non-blocking SW setup error:', swErr);
    }
  }, 0);
}
