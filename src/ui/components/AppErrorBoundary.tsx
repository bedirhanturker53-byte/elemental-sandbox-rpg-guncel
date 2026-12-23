import { Component, type ErrorInfo, type ReactNode } from 'react';
import { errorLogger } from '../../core/ErrorLogger';

interface AppErrorBoundaryProps {
  readonly children: ReactNode;
}

interface AppErrorBoundaryState {
  readonly hasError: boolean;
  readonly errorMessage: string;
}

/**
 * Top-level React Error Boundary so an unexpected UI runtime exception
 * never collapses the screen into an unrecoverable blank white page.
 */
export class AppErrorBoundary extends Component<AppErrorBoundaryProps, AppErrorBoundaryState> {
  public constructor(props: AppErrorBoundaryProps) {
    super(props);
    this.state = {
      hasError: false,
      errorMessage: '',
    };
  }

  public static getDerivedStateFromError(error: Error): AppErrorBoundaryState {
    return {
      hasError: true,
      errorMessage: error?.message || 'Beklenmeyen bir arayüz hatası oluştu.',
    };
  }

  public componentDidCatch(error: Error, info: ErrorInfo): void {
    errorLogger.capture('AppErrorBoundary', error);
    if (info.componentStack) {
      errorLogger.capture('AppErrorBoundary.stack', info.componentStack);
    }
  }

  private readonly handleReload = (): void => {
    window.location.reload();
  };

  private readonly handleRetry = (): void => {
    this.setState({ hasError: false, errorMessage: '' });
  };

  public render(): ReactNode {
    if (!this.state.hasError) {
      return this.props.children;
    }

    return (
      <div
        data-testid="app-error-boundary"
        className="fixed inset-0 flex items-center justify-center bg-[#0b1020] p-4 text-[#e8eef7]"
      >
        <div className="rpg-panel w-full max-w-md p-5 text-center">
          <div className="text-base font-extrabold tracking-wide text-[#f87171]">
            ⚠ Bir Görüntüleme Hatası Oluştu
          </div>
          <p className="mt-2 text-xs leading-relaxed text-[#cbd5e1]">
            Oyun güvenli moda alındı; kayıtlı dünyaların korunuyor. Sayfayı yenileyerek kaldığın
            yerden devam edebilirsin.
          </p>
          {this.state.errorMessage && (
            <div className="mt-3 max-h-24 overflow-y-auto border border-[#354c73] bg-[#080e1c] px-2.5 py-2 text-left font-mono text-[10.5px] text-[#fca5a5]">
              {this.state.errorMessage}
            </div>
          )}
          <div className="mt-4 flex items-center justify-center gap-2">
            <button
              type="button"
              onClick={this.handleRetry}
              className="rpg-btn-slate cursor-pointer px-3 py-2 text-xs font-bold"
            >
              Tekrar Dene
            </button>
            <button
              type="button"
              onClick={this.handleReload}
              className="rpg-btn-gold cursor-pointer px-4 py-2 text-xs font-extrabold"
            >
              🔄 Sayfayı Yenile
            </button>
          </div>
        </div>
      </div>
    );
  }
}
