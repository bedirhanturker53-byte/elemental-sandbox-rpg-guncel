import { useEffect, useState } from 'react';
import { ErrorLogger } from '../core/ErrorLogger';

interface BeforeInstallPromptEvent extends Event {
  readonly platforms: readonly string[];
  readonly userChoice: Promise<{ readonly outcome: 'accepted' | 'dismissed'; readonly platform: string }>;
  prompt(): Promise<void>;
}

interface NavigatorWithStandalone extends Navigator {
  readonly standalone?: boolean;
}

function isRunningStandalone(): boolean {
  if (typeof window === 'undefined') {
    return false;
  }
  const nav = window.navigator as NavigatorWithStandalone;
  return (
    window.matchMedia('(display-mode: standalone)').matches ||
    window.matchMedia('(display-mode: fullscreen)').matches ||
    nav.standalone === true
  );
}

function isIosSafari(): boolean {
  if (typeof window === 'undefined') {
    return false;
  }
  const ua = window.navigator.userAgent;
  return /iPhone|iPad|iPod/i.test(ua) && !/CriOS|FxiOS/i.test(ua);
}

interface PWAInstallButtonProps {
  readonly compact?: boolean;
}

export function PWAInstallButton({ compact = false }: PWAInstallButtonProps) {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [installed, setInstalled] = useState<boolean>(() => isRunningStandalone());
  const [showIosGuide, setShowIosGuide] = useState<boolean>(false);

  useEffect(() => {
    if (installed) {
      return;
    }

    const handleBeforeInstall = (event: Event) => {
      event.preventDefault();
      setDeferredPrompt(event as BeforeInstallPromptEvent);
    };

    const handleAppInstalled = () => {
      setInstalled(true);
      setDeferredPrompt(null);
      setShowIosGuide(false);
    };

    window.addEventListener('beforeinstallprompt', handleBeforeInstall);
    window.addEventListener('appinstalled', handleAppInstalled);
    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstall);
      window.removeEventListener('appinstalled', handleAppInstalled);
    };
  }, [installed]);

  if (installed) {
    return null;
  }

  const ios = isIosSafari();
  if (!deferredPrompt && !ios) {
    return null;
  }

  const handleInstallClick = async () => {
    if (deferredPrompt) {
      try {
        await deferredPrompt.prompt();
        const choice = await deferredPrompt.userChoice;
        if (choice.outcome === 'accepted') {
          setInstalled(true);
        }
      } catch (err: unknown) {
        ErrorLogger.capture('PWAInstallButton.prompt', err);
      } finally {
        setDeferredPrompt(null);
      }
      return;
    }
    if (ios) {
      setShowIosGuide((prev) => !prev);
    }
  };

  return (
    <div className="space-y-1.5">
      <button
        type="button"
        data-testid="pwa-install-btn"
        onClick={(e) => {
          e.currentTarget.blur();
          void handleInstallClick();
        }}
        className={`w-full cursor-pointer border border-[#2dd4bf] bg-[#0f2f2b] font-semibold text-[#99f6e4] transition-colors hover:border-[#5eead4] hover:bg-[#14403a] ${
          compact ? 'px-2.5 py-1.5 text-xs' : 'px-3 py-2 text-xs'
        }`}
      >
        {deferredPrompt ? '📲 Uygulamayı Kur' : '📲 Uygulamayı Kur (Ana Ekrana Ekle)'}
      </button>
      {showIosGuide && (
        <div
          data-testid="pwa-ios-guide"
          className="border border-[#2b4266] bg-[#0b1526] px-2.5 py-2 text-[11px] leading-relaxed text-[#cbd8eb]"
        >
          Safari alt çubuğundaki <span className="font-bold text-[#fde68a]">Paylaş</span> simgesine
          dokun ve <span className="font-bold text-[#6ee7b7]">&quot;Ana Ekrana Ekle&quot;</span>{' '}
          seçeneğini seç.
        </div>
      )}
    </div>
  );
}
