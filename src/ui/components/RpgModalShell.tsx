import { useEffect, type ReactNode } from 'react';

export interface RpgModalShellProps {
  readonly open?: boolean;
  readonly testId: string;
  readonly closeBtnTestId?: string;
  readonly icon?: ReactNode;
  readonly title: string;
  readonly subtitle?: string;
  readonly accentHex?: string;
  readonly headerRight?: ReactNode;
  readonly footer?: ReactNode;
  readonly maxWidthClass?: string;
  readonly heightClass?: string;
  readonly bodyClassName?: string;
  readonly zIndexClass?: string;
  readonly onClose: () => void;
  readonly closeOnBackdrop?: boolean;
  readonly closeOnEscape?: boolean;
  readonly children: ReactNode;
}

/**
 * Shared v2.3.0 Pixel-RPG modal frame used by Inventory, Spellbook, Crafting, Enchant & Forge.
 * Provides consistent midnight-slate layered panel, inset bevel border, header/footer bars,
 * Escape close handling, and responsive max-h-[92dvh] scroll containment.
 */
export function RpgModalShell({
  open = true,
  testId,
  closeBtnTestId,
  icon,
  title,
  subtitle,
  accentHex = '#f2b749',
  headerRight,
  footer,
  maxWidthClass = 'max-w-5xl',
  heightClass = 'max-h-[92dvh]',
  bodyClassName = 'rpg-scroll min-h-0 flex-1 overflow-y-auto overflow-x-hidden',
  zIndexClass = 'z-30',
  onClose,
  closeOnBackdrop = true,
  closeOnEscape = true,
  children,
}: RpgModalShellProps) {
  useEffect(() => {
    if (!open || !closeOnEscape) {
      return;
    }
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown, true);
    return () => {
      window.removeEventListener('keydown', handleKeyDown, true);
    };
  }, [open, closeOnEscape, onClose]);

  if (!open) {
    return null;
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={title}
      data-testid={testId}
      className={`rpg-backdrop safe-area-modal fixed inset-0 ${zIndexClass} flex items-center justify-center select-none`}
      onMouseDown={(event) => {
        if (closeOnBackdrop && event.target === event.currentTarget) {
          onClose();
        }
      }}
    >
      <div
        className={`rpg-panel rpg-modal-panel flex w-full ${maxWidthClass} ${heightClass} flex-col overflow-hidden text-[#e6eefb]`}
        onMouseDown={(event) => event.stopPropagation()}
      >
        {/* Top Pixel-RPG Header Bar */}
        <header
          className="rpg-header flex shrink-0 items-center justify-between gap-3 px-4 py-2.5 sm:px-5 sm:py-3"
          style={{ borderBottomColor: `${accentHex}48` }}
        >
          <div className="flex min-w-0 items-center gap-3">
            {icon && (
              <div
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md border bg-[#0c1528]"
                style={{
                  borderColor: `${accentHex}75`,
                  boxShadow: `inset 0 0 10px ${accentHex}22`,
                }}
              >
                {icon}
              </div>
            )}
            <div className="min-w-0">
              <h2
                className="truncate text-sm font-extrabold tracking-wide sm:text-base"
                style={{ color: accentHex }}
              >
                {title}
              </h2>
              {subtitle && (
                <p className="truncate text-xs text-[#9cb3d4]">{subtitle}</p>
              )}
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            {headerRight}
            <button
              type="button"
              data-testid={closeBtnTestId}
              aria-label="Kapat"
              onClick={onClose}
              className="rpg-btn flex h-8 w-8 cursor-pointer items-center justify-center rounded-md text-sm font-extrabold text-[#cbd5e1] hover:border-[#f87171] hover:text-[#fecaca]"
            >
              ✕
            </button>
          </div>
        </header>

        {/* Scrollable Content Body */}
        <div
          data-testid={`${testId}-body`}
          className={bodyClassName}
        >
          {children}
        </div>

        {/* Optional Footer Bar */}
        {footer && (
          <footer className="rpg-footer shrink-0 px-4 py-2.5 sm:px-5">{footer}</footer>
        )}
      </div>
    </div>
  );
}
