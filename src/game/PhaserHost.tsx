import { memo, useEffect, useRef } from 'react';
import Phaser from 'phaser';
import { errorLogger } from '../core/ErrorLogger';
import { BootScene } from './BootScene';
import { GameScene } from './GameScene';
import {
  IOS_DELAYED_RESIZE_MS,
  isWebGLFramebufferError,
  resolveSafePhaserViewport,
  resolveVisualViewportSize,
} from './phaserViewportLogic';

interface WebGLProbeResult {
  readonly ok: boolean;
  readonly maxTextureSize?: number;
}

/**
 * Lightweight offscreen WebGL FBO health probe.
 * Verifies that creating and attaching a 2D RGBA texture to a WebGL framebuffer succeeds
 * before Phaser boots WebGLRenderer (prevents uncaught async "Incomplete Attachment" errors).
 */
function probeWebGLFramebufferSupport(): WebGLProbeResult {
  if (typeof document === 'undefined') {
    return { ok: false };
  }
  const canvas = document.createElement('canvas');
  canvas.width = 16;
  canvas.height = 16;
  let gl: WebGLRenderingContext | null = null;
  try {
    const ctx =
      canvas.getContext('webgl2', { failIfMajorPerformanceCaveat: false }) ??
      canvas.getContext('webgl', { failIfMajorPerformanceCaveat: false }) ??
      canvas.getContext('experimental-webgl');
    if (!ctx || !('createFramebuffer' in ctx)) {
      return { ok: false };
    }
    gl = ctx as WebGLRenderingContext;
    if (gl.isContextLost()) {
      return { ok: false };
    }

    const maxTextureSize = Number(gl.getParameter(gl.MAX_TEXTURE_SIZE)) || 4096;
    const tex = gl.createTexture();
    const fbo = gl.createFramebuffer();
    if (!tex || !fbo) {
      return { ok: false };
    }

    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texImage2D(
      gl.TEXTURE_2D,
      0,
      gl.RGBA,
      16,
      16,
      0,
      gl.RGBA,
      gl.UNSIGNED_BYTE,
      null
    );

    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
    gl.framebufferTexture2D(
      gl.FRAMEBUFFER,
      gl.COLOR_ATTACHMENT0,
      gl.TEXTURE_2D,
      tex,
      0
    );
    const status = gl.checkFramebufferStatus(gl.FRAMEBUFFER);

    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.bindTexture(gl.TEXTURE_2D, null);
    gl.deleteFramebuffer(fbo);
    gl.deleteTexture(tex);

    return {
      ok: status === gl.FRAMEBUFFER_COMPLETE,
      maxTextureSize,
    };
  } catch (err: unknown) {
    errorLogger.capture('PhaserHost.webglProbe', err);
    return { ok: false };
  } finally {
    try {
      const loseCtx = gl?.getExtension('WEBGL_lose_context');
      loseCtx?.loseContext();
    } catch (cleanupErr: unknown) {
      errorLogger.capture('PhaserHost.webglProbeCleanup', cleanupErr);
    }
  }
}

export const PhaserHost = memo(function PhaserHost() {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const gameRef = useRef<Phaser.Game | null>(null);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) {
      return;
    }

    let isDisposed = false;
    let bootTimerId: number | null = null;
    let resizeTimerId: number | null = null;
    const delayedResizeTimers = new Set<number>();
    let resizeObserver: ResizeObserver | null = null;
    let bootErrorHandler: ((event: ErrorEvent) => void) | null = null;

    const detachBootErrorHandler = () => {
      if (bootErrorHandler) {
        window.removeEventListener('error', bootErrorHandler);
        bootErrorHandler = null;
      }
    };

    const destroyActiveGame = () => {
      detachBootErrorHandler();
      if (gameRef.current) {
        try {
          gameRef.current.destroy(true);
        } catch (err: unknown) {
          errorLogger.capture('PhaserHost.destroy', err);
        }
        gameRef.current = null;
      }
      container.replaceChildren();
    };

    // Defensive cleanup before creating a fresh instance (StrictMode double-mount safety).
    destroyActiveGame();

    const probe = probeWebGLFramebufferSupport();

    const createGameInstance = (forceCanvas: boolean) => {
      if (isDisposed) {
        return;
      }
      destroyActiveGame();

      const liveWin = resolveVisualViewportSize(
        window.innerWidth,
        window.innerHeight,
        window.visualViewport
      );
      const viewport = resolveSafePhaserViewport(
        container.clientWidth,
        container.clientHeight,
        liveWin.width,
        liveWin.height,
        probe.maxTextureSize
      );

      const useCanvas = forceCanvas || !probe.ok;
      const config: Phaser.Types.Core.GameConfig = {
        type: useCanvas ? Phaser.CANVAS : Phaser.AUTO,
        parent: container,
        width: viewport.width,
        height: viewport.height,
        backgroundColor: '#10192b',
        pixelArt: true,
        antialias: false,
        roundPixels: true,
        // Keep Phaser WebAudio disabled so SoundEngine owns all Web Audio lifecycle
        // and React StrictMode cleanup never trips closed AudioContext resume().
        audio: {
          noAudio: true,
        },
        input: {
          activePointers: 3,
        },
        scale: {
          mode: Phaser.Scale.RESIZE,
          autoCenter: Phaser.Scale.NO_CENTER,
          min: {
            width: viewport.minWidth,
            height: viewport.minHeight,
          },
          max: {
            width: viewport.maxWidth,
            height: viewport.maxHeight,
          },
        },
        scene: [BootScene, GameScene],
      };

      // Catch asynchronous WebGLRenderer.boot() RenderTarget failures during TextureManager init
      if (!useCanvas) {
        bootErrorHandler = (event: ErrorEvent) => {
          if (isDisposed) {
            return;
          }
          if (isWebGLFramebufferError(event.error ?? event.message)) {
            event.preventDefault();
            errorLogger.capture('PhaserHost.asyncWebglFallback', event.error ?? event.message);
            detachBootErrorHandler();
            createGameInstance(true);
          }
        };
        window.addEventListener('error', bootErrorHandler);
      }

      let game: Phaser.Game;
      try {
        game = new Phaser.Game(config);
      } catch (err: unknown) {
        errorLogger.capture('PhaserHost.webglFallback', err);
        detachBootErrorHandler();
        container.replaceChildren();
        game = new Phaser.Game({
          ...config,
          type: Phaser.CANVAS,
        });
      }

      game.events.once(Phaser.Core.Events.READY, () => {
        detachBootErrorHandler();
      });

      gameRef.current = game;
    };

    const syncScaleToContainer = () => {
      const activeGame = gameRef.current;
      if (isDisposed || !activeGame || !activeGame.scale) {
        return;
      }
      // Never resize Phaser to 0x0 while a hidden/collapsed tab or iframe is invisible
      if (container.clientWidth <= 0 || container.clientHeight <= 0) {
        return;
      }
      const liveWin = resolveVisualViewportSize(
        window.innerWidth,
        window.innerHeight,
        window.visualViewport
      );
      const next = resolveSafePhaserViewport(
        container.clientWidth,
        container.clientHeight,
        liveWin.width,
        liveWin.height,
        probe.maxTextureSize
      );
      if (activeGame.scale.width !== next.width || activeGame.scale.height !== next.height) {
        activeGame.scale.resize(next.width, next.height);
      }
    };

    const clearDelayedResizeTimers = () => {
      for (const timerId of delayedResizeTimers) {
        window.clearTimeout(timerId);
      }
      delayedResizeTimers.clear();
    };

    const scheduleViewportResize = () => {
      if (isDisposed) {
        return;
      }
      if (resizeTimerId !== null) {
        window.clearTimeout(resizeTimerId);
      }
      resizeTimerId = window.setTimeout(() => {
        resizeTimerId = null;
        syncScaleToContainer();
      }, 50);
    };

    // iOS Safari settles visualViewport & address-bar height asynchronously after rotation/resize.
    const scheduleDelayedIosViewportResize = () => {
      if (isDisposed) {
        return;
      }
      scheduleViewportResize();
      clearDelayedResizeTimers();
      for (const delayMs of IOS_DELAYED_RESIZE_MS) {
        const timerId = window.setTimeout(() => {
          delayedResizeTimers.delete(timerId);
          syncScaleToContainer();
        }, delayMs);
        delayedResizeTimers.add(timerId);
      }
    };

    // Defer boot by 0ms so React StrictMode's synchronous mount->cleanup->mount cancels
    // the throwaway first mount before allocating a WebGL context or async TextureManager boot.
    bootTimerId = window.setTimeout(() => {
      bootTimerId = null;
      createGameInstance(false);
    }, 0);

    const visualViewport = window.visualViewport ?? null;
    window.addEventListener('resize', scheduleViewportResize);
    window.addEventListener('orientationchange', scheduleDelayedIosViewportResize);
    visualViewport?.addEventListener('resize', scheduleDelayedIosViewportResize);
    visualViewport?.addEventListener('scroll', scheduleViewportResize);
    if (typeof ResizeObserver !== 'undefined') {
      resizeObserver = new ResizeObserver(() => {
        scheduleViewportResize();
      });
      resizeObserver.observe(container);
    }

    return () => {
      isDisposed = true;
      if (bootTimerId !== null) {
        window.clearTimeout(bootTimerId);
        bootTimerId = null;
      }
      if (resizeTimerId !== null) {
        window.clearTimeout(resizeTimerId);
        resizeTimerId = null;
      }
      clearDelayedResizeTimers();
      if (resizeObserver) {
        resizeObserver.disconnect();
        resizeObserver = null;
      }
      window.removeEventListener('resize', scheduleViewportResize);
      window.removeEventListener('orientationchange', scheduleDelayedIosViewportResize);
      visualViewport?.removeEventListener('resize', scheduleDelayedIosViewportResize);
      visualViewport?.removeEventListener('scroll', scheduleViewportResize);
      destroyActiveGame();
    };
  }, []);

  return (
    <div
      ref={containerRef}
      data-testid="phaser-host"
      className="phaser-canvas-host fixed inset-0 z-0 h-full h-[100dvh] w-full touch-none overflow-hidden"
    />
  );
});
