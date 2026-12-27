import { assetRegistry } from '../assets/AssetRegistry';

export interface PixelIconProps {
  readonly iconKey: string;
  readonly size?: number;
  readonly alt: string;
  readonly className?: string;
}

/**
 * Crisp 16x16 pixelated icon wrapper backed by AssetRegistry / ProceduralAtlas.
 */
export function PixelIcon({
  iconKey,
  size = 24,
  alt,
  className = 'pixel-icon',
}: PixelIconProps) {
  const url = assetRegistry.getIconDataUrl(iconKey);
  if (!url) {
    return (
      <span
        style={{ width: `${size}px`, height: `${size}px` }}
        className={`inline-flex items-center justify-center font-mono text-[10px] text-[#8ba5c9] ${className}`}
        aria-label={alt}
      >
        ?
      </span>
    );
  }
  return (
    <img
      src={url}
      alt={alt}
      width={size}
      height={size}
      draggable={false}
      onError={(e) => assetRegistry.handleIconImgError(iconKey, e.currentTarget)}
      style={{ width: `${size}px`, height: `${size}px`, imageRendering: 'pixelated' }}
      className={`pixel-icon shrink-0 object-contain ${className}`}
    />
  );
}
