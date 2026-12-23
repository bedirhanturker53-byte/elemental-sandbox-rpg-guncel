import { useEffect, useState } from 'react';
import { soundEngine } from '../audio/SoundEngine';
import {
  IOS_FULLSCREEN_HINT,
  isDocumentFullscreen,
  isFullscreenSupported,
  isIosDevice,
  shouldShowFullscreenButton,
  toggleAppFullscreen,
} from '../core/fullscreenLogic';

interface FullscreenToggleButtonProps {
  readonly compact?: boolean;
  readonly testId?: string;
  readonly className?: string;
}

/**
 * v4.6.2 Compact Fullscreen + Landscape Orientation Lock toggle button.
 * Renders when Fullscreen API is supported OR on non-standalone iOS Safari (where it shows
 * the safe Add-to-Home-Screen tip instead of failing).
 */
export function FullscreenToggleButton({
  compact = false,
  testId = 'fullscreen-toggle-btn',
  className = '',
}: FullscreenToggleButtonProps) {
  const [visible] = useState<boolean>(() => shouldShowFullscreenButton());
  const [isFullscreen, setIsFullscreen] = useState<boolean>(() => isDocumentFullscreen());
  const [showIosTip, setShowIosTip] = useState<boolean>(false);

  useEffect(() => {
    if (!visible || typeof document === 'undefined') {
      return;
    }
    const syncState = () => {
      const active = isDocumentFullscreen();
      setIsFullscreen(active);
      if (active) {
        setShowIosTip(false);
      }
    };
    document.addEventListener('fullscreenchange', syncState);
    document.addEventListener('webkitfullscreenchange', syncState);
    return () => {
      document.removeEventListener('fullscreenchange', syncState);
      document.removeEventListener('webkitfullscreenchange', syncState);
    };
  }, [visible]);

  if (!visible) {
    return null;
  }

  const handleClick = async () => {
    soundEngine.playSfx('ui_click', { fromUserGesture: true });
    if (!isFullscreenSupported()) {
      setShowIosTip((prev) => !prev);
      return;
    }
    const res = await toggleAppFullscreen();
    setIsFullscreen(res.active);
    if (!res.supported || (!res.active && isIosDevice())) {
      setShowIosTip(true);
    } else {
      setShowIosTip(false);
    }
  };

  return (
    <div className={`flex flex-col gap-1 ${className}`}>
      <button
        type="button"
        data-testid={testId}
        onClick={(event) => {
          event.currentTarget.blur();
          void handleClick();
        }}
        className={`w-full cursor-pointer border font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-[#f2b749] ${
          isFullscreen
            ? 'border-[#f59e0b] bg-[#2c1f0a] text-[#fde68a] hover:border-[#fde68a] hover:bg-[#3d2a0d] hover:text-white'
            : 'border-[#38bdf8]/75 bg-[#0f2438] text-[#bae6fd] hover:border-[#7dd3fc] hover:bg-[#163450] hover:text-white'
        } ${compact ? 'px-2.5 py-1.5 text-xs' : 'px-3 py-2 text-xs sm:text-sm'}`}
        title={isFullscreen ? 'Tam ekrandan çık' : 'Tam ekran ve yatay görünümü aç'}
      >
        {isFullscreen ? '✕ Tam Ekrandan Çık' : '⛶ Tam Ekran'}
      </button>
      {showIosTip && (
        <div
          role="status"
          data-testid={`${testId}-ios-tip`}
          className="flex items-center justify-between gap-2 border border-[#38bdf8]/70 bg-[#0b1c30]/95 px-2.5 py-1.5 text-left font-mono text-[10.5px] leading-snug text-[#bae6fd]"
        >
          <span>{IOS_FULLSCREEN_HINT}</span>
          <button
            type="button"
            aria-label="İpucunu kapat"
            onClick={() => setShowIosTip(false)}
            className="shrink-0 cursor-pointer border border-[#324a6e] bg-[#132540] px-1.5 py-0.5 text-[10px] font-bold text-[#e2e8f0] hover:border-[#f2b749] hover:text-white"
          >
            ✕
          </button>
        </div>
      )}
    </div>
  );
}
