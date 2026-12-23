export const MAX_ERROR_LOG_ENTRIES = 50;

export interface ErrorLogEntry {
  readonly id: number;
  readonly timestamp: string;
  readonly scope: string;
  readonly message: string;
  readonly stack: string | null;
}

export type ErrorLogListener = (entries: readonly ErrorLogEntry[]) => void;

function normalizeErrorPayload(error: unknown): {
  readonly message: string;
  readonly stack: string | null;
} {
  if (error instanceof Error) {
    return {
      message: error.message || error.name || 'Bilinmeyen hata',
      stack: typeof error.stack === 'string' && error.stack.length > 0 ? error.stack : null,
    };
  }

  if (typeof error === 'string') {
    return {
      message: error.length > 0 ? error : 'Boş hata mesajı',
      stack: null,
    };
  }

  if (error !== null && typeof error === 'object') {
    const maybeMessage = 'message' in error && typeof error.message === 'string'
      ? error.message
      : null;
    const maybeStack = 'stack' in error && typeof error.stack === 'string'
      ? error.stack
      : null;

    if (maybeMessage) {
      return {
        message: maybeMessage,
        stack: maybeStack,
      };
    }

    try {
      return {
        message: JSON.stringify(error),
        stack: maybeStack,
      };
    } catch (serializeError: unknown) {
      return {
        message: `Serileştirilemeyen hata nesnesi (${String(serializeError)})`,
        stack: maybeStack,
      };
    }
  }

  return {
    message: String(error),
    stack: null,
  };
}

export class ErrorLogger {
  private readonly maxEntries: number;
  private readonly entries: ErrorLogEntry[] = [];
  private readonly listeners = new Set<ErrorLogListener>();
  private nextId = 1;
  private globalListenerRefCount = 0;
  private boundWindowError: ((event: ErrorEvent) => void) | null = null;
  private boundUnhandledRejection: ((event: PromiseRejectionEvent) => void) | null = null;

  public constructor(maxEntries: number = MAX_ERROR_LOG_ENTRIES) {
    this.maxEntries = Math.max(1, Math.floor(maxEntries));
  }

  public capture(scope: string, error: unknown): ErrorLogEntry {
    const normalizedScope = scope.trim().length > 0 ? scope.trim() : 'App';
    const { message, stack } = normalizeErrorPayload(error);

    const entry: ErrorLogEntry = {
      id: this.nextId,
      timestamp: new Date().toISOString(),
      scope: normalizedScope,
      message,
      stack,
    };
    this.nextId += 1;

    this.entries.push(entry);
    if (this.entries.length > this.maxEntries) {
      this.entries.splice(0, this.entries.length - this.maxEntries);
    }

    this.notify();
    return entry;
  }

  public getEntries(): readonly ErrorLogEntry[] {
    return [...this.entries];
  }

  public subscribe(listener: ErrorLogListener): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  public clear(): void {
    if (this.entries.length === 0) {
      return;
    }
    this.entries.length = 0;
    this.notify();
  }

  public formatForClipboard(): string {
    if (this.entries.length === 0) {
      return 'Kayıtlı hata bulunmuyor.';
    }

    return this.entries
      .map((entry) => {
        const header = `[${entry.timestamp}] [${entry.scope}] ${entry.message}`;
        return entry.stack ? `${header}\n${entry.stack}` : header;
      })
      .join('\n\n');
  }

  public installGlobalListeners(): () => void {
    if (typeof window === 'undefined') {
      return () => {
        // Non-browser environment (e.g. Node unit tests)
      };
    }

    if (this.globalListenerRefCount === 0) {
      this.boundWindowError = (event: ErrorEvent) => {
        const payload = event.error instanceof Error ? event.error : event.message;
        this.capture('window.error', payload || 'Yakalanmamış çalışma zamanı hatası');
      };

      this.boundUnhandledRejection = (event: PromiseRejectionEvent) => {
        this.capture('unhandledrejection', event.reason);
      };

      window.addEventListener('error', this.boundWindowError);
      window.addEventListener('unhandledrejection', this.boundUnhandledRejection);
    }

    this.globalListenerRefCount += 1;
    let released = false;

    return () => {
      if (released) {
        return;
      }
      released = true;
      this.globalListenerRefCount = Math.max(0, this.globalListenerRefCount - 1);

      if (this.globalListenerRefCount === 0) {
        if (this.boundWindowError) {
          window.removeEventListener('error', this.boundWindowError);
          this.boundWindowError = null;
        }
        if (this.boundUnhandledRejection) {
          window.removeEventListener('unhandledrejection', this.boundUnhandledRejection);
          this.boundUnhandledRejection = null;
        }
      }
    };
  }

  private notify(): void {
    const snapshot = this.getEntries();
    for (const listener of Array.from(this.listeners)) {
      listener(snapshot);
    }
  }

  public static capture(scope: string, error: unknown): ErrorLogEntry {
    return errorLogger.capture(scope, error);
  }

  public static getEntries(): readonly ErrorLogEntry[] {
    return errorLogger.getEntries();
  }

  public static subscribe(listener: ErrorLogListener): () => void {
    return errorLogger.subscribe(listener);
  }

  public static clear(): void {
    errorLogger.clear();
  }

  public static formatForClipboard(): string {
    return errorLogger.formatForClipboard();
  }

  public static installGlobalListeners(): () => void {
    return errorLogger.installGlobalListeners();
  }
}

export const errorLogger = new ErrorLogger(MAX_ERROR_LOG_ENTRIES);
