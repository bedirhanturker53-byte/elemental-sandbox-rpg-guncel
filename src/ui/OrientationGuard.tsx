import { soundEngine } from '../audio/SoundEngine';

interface OrientationGuardProps {
  readonly visible: boolean;
  readonly onDismiss: () => void;
}

/**
 * v4.0.2 Mobile Portrait Orientation Guard Overlay.
 * Shown ONLY on touch small screens held in portrait orientation; NEVER rendered on desktop.
 */
export function OrientationGuard({ visible, onDismiss }: OrientationGuardProps) {
  if (!visible) {
    return null;
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="orientation-guard-title"
      data-testid="orientation-guard-overlay"
      className="safe-area-modal fixed inset-0 z-[60] flex flex-col items-center justify-center bg-[#080d18]/96 text-center backdrop-blur-xs"
    >
      <div className="rpg-panel rpg-modal-panel flex w-full max-w-xs flex-col items-center p-5 text-[#f4f7fb]">
        <div
          aria-hidden="true"
          className="flex h-14 w-14 items-center justify-center border-2 border-[#f2b749] bg-[#16233d] text-3xl shadow-[0_4px_0_rgba(4,7,15,0.85)]"
        >
          📱
        </div>
        <h2
          id="orientation-guard-title"
          className="mt-3.5 text-sm font-extrabold tracking-wide text-[#fef08a]"
        >
          📱 En iyi deneyim için telefonu yatay çevir
        </h2>
        <p className="mt-2 text-xs leading-relaxed text-[#a9bbd6]">
          Kontroller, envanter ve savaş arayüzü yatay ekran için tasarlandı. Telefonunu yan
          çevirdiğinde oyun otomatik olarak tam alana yerleşir.
        </p>
        <button
          type="button"
          data-testid="orientation-guard-dismiss-btn"
          onClick={(event) => {
            event.currentTarget.blur();
            soundEngine.playSfx('ui_click', { fromUserGesture: true });
            onDismiss();
          }}
          className="mt-4 cursor-pointer border-b border-[#64748b] px-2 py-1 text-[11px] font-medium text-[#9fb2cf] transition-colors hover:border-[#f2b749] hover:text-[#fde68a]"
        >
          Yine de devam et
        </button>
      </div>
    </div>
  );
}
