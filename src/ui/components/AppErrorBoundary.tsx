import { Component, type ErrorInfo, type ReactNode } from 'react';
import { errorLogger } from '../../core/ErrorLogger';
import { unregisterAndClearPwaCaches } from '../../core/pwaLogic';

interface AppErrorBoundaryProps {
  readonly children: ReactNode;
}

interface AppErrorBoundaryState {
  readonly hasError: boolean;
  readonly errorName: string;
  readonly errorMessage: string;
  readonly errorLocation: string;
  readonly errorStack: string;
  readonly componentStack: string;
  readonly isClearingCache: boolean;
}

function extractFirstStackLocation(stack?: string): string {
  if (!stack) {
    return '';
  }
  const lines = stack
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line.length > 0);
  const frameLine = lines.find((line) => line.startsWith('at ') || line.includes('.tsx:') || line.includes('.ts:') || line.includes('.js:'));
  return frameLine ?? lines[0] ?? '';
}

/**
 * Top-level React Error Boundary so an unexpected UI or runtime exception
 * never collapses the screen into a silent blank navy page — shows the exact
 * error name, location, stack, and a one-click cache-clearing recovery action.
 */
export class AppErrorBoundary extends Component<AppErrorBoundaryProps, AppErrorBoundaryState> {
  public constructor(props: AppErrorBoundaryProps) {
    super(props);
    this.state = {
      hasError: false,
      errorName: '',
      errorMessage: '',
      errorLocation: '',
      errorStack: '',
      componentStack: '',
      isClearingCache: false,
    };
  }

  public static getDerivedStateFromError(error: Error): Partial<AppErrorBoundaryState> {
    const errorName = error?.name || 'RuntimeError';
    const errorMessage = error?.message || 'Beklenmeyen bir arayüz hatası oluştu.';
    const errorStack = typeof error?.stack === 'string' ? error.stack : '';
    const errorLocation = extractFirstStackLocation(errorStack);
    return {
      hasError: true,
      errorName,
      errorMessage,
      errorLocation,
      errorStack,
    };
  }

  public componentDidCatch(error: Error, info: ErrorInfo): void {
    errorLogger.capture('AppErrorBoundary', error);
    if (info.componentStack) {
      errorLogger.capture('AppErrorBoundary.stack', info.componentStack);
      this.setState({ componentStack: info.componentStack.trim() });
    }
  }

  private readonly handleClearCacheAndReload = (): void => {
    this.setState({ isClearingCache: true });
    void unregisterAndClearPwaCaches().finally(() => {
      try {
        const url = new URL(window.location.href);
        url.searchParams.set('_cb', String(Date.now()));
        window.location.replace(url.toString());
      } catch {
        window.location.reload();
      }
    });
  };

  private readonly handleRetry = (): void => {
    this.setState({
      hasError: false,
      errorName: '',
      errorMessage: '',
      errorLocation: '',
      errorStack: '',
      componentStack: '',
      isClearingCache: false,
    });
  };

  public render(): ReactNode {
    if (!this.state.hasError) {
      return this.props.children;
    }

    return (
      <div
        data-testid="app-error-boundary"
        className="fixed inset-0 z-[9999] flex items-center justify-center bg-[#0b1120] p-4 text-[#e8eef7]"
      >
        <div className="rpg-panel w-full max-w-lg rounded-lg border border-[#ef4444]/60 bg-[#0f172a] p-5 text-left shadow-2xl">
          <div className="flex items-center gap-2 text-base font-extrabold tracking-wide text-[#f87171]">
            <span aria-hidden="true">⚠</span>
            <span>Uygulama Çalışma Zamanı Hatası</span>
          </div>
          <p className="mt-2 text-xs leading-relaxed text-[#cbd5e1]">
            Boş ekranı önlemek için kurtarma modu açıldı. Kayıtlı dünyaların güvende; önbelleği
            temizleyip yeniden başlatabilirsin.
          </p>

          <div className="mt-3 rounded border border-[#354c73] bg-[#080e1c] p-3 font-mono text-xs text-[#fca5a5]">
            <div className="font-bold text-[#fecaca]">
              {this.state.errorName}: {this.state.errorMessage}
            </div>
            {this.state.errorLocation && (
              <div className="mt-1 break-all text-[11px] text-[#fde68a]">
                Konum: {this.state.errorLocation}
              </div>
            )}
            {(this.state.errorStack || this.state.componentStack) && (
              <pre className="mt-2 max-h-36 overflow-auto whitespace-pre-wrap break-all border-t border-[#1e293b] pt-2 text-[11px] leading-snug text-[#94a3b8]">
                {this.state.errorStack || this.state.componentStack}
              </pre>
            )}
          </div>

          <div className="mt-4 flex flex-wrap items-center justify-end gap-2">
            <button
              type="button"
              onClick={this.handleRetry}
              disabled={this.state.isClearingCache}
              className="rpg-btn-slate cursor-pointer px-3.5 py-2 text-xs font-bold disabled:opacity-60"
            >
              Tekrar Dene
            </button>
            <button
              type="button"
              data-testid="error-boundary-clear-cache-btn"
              onClick={this.handleClearCacheAndReload}
              disabled={this.state.isClearingCache}
              className="rpg-btn-gold cursor-pointer px-4 py-2 text-xs font-extrabold disabled:opacity-60"
            >
              {this.state.isClearingCache
                ? 'Temizleniyor...'
                : '🧹 Önbelleği Temizle & Yeniden Başlat'}
            </button>
          </div>
        </div>
      </div>
    );
  }
}
