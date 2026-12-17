import { cn } from '#/lib/utils'

export type StickerName =
  | 'mascot'
  | 'mascot-reading'
  | 'mascot-confused'
  | 'mascot-music'
  | 'mascot-writing'
  | 'mascot-building'
  | 'mascot-sleeping'
  | 'mascot-party'
  | 'sticker-cloud'
  | 'sticker-sparkle'
  | 'sticker-heart'
  | 'sticker-coffee'
  | 'sticker-lock'
  | 'sticker-rocket'

/** Die-cut sticker art generated with Gemini, served from /public/stickers. */
export function Sticker({
  name,
  className,
  alt = '',
  size = 160,
  priority,
  tilt,
}: {
  name: StickerName
  className?: string
  alt?: string
  size?: number
  priority?: boolean
  tilt?: number
}) {
  return (
    <picture className={cn('pointer-events-none block select-none', className)}>
      <source srcSet={`/stickers/${name}.webp`} type="image/webp" />
      <img
        src={`/stickers/${name}.png`}
        alt={alt}
        aria-hidden={alt ? undefined : true}
        width={size}
        height={size}
        loading={priority ? 'eager' : 'lazy'}
        decoding="async"
        draggable={false}
        style={tilt ? { rotate: `${tilt}deg` } : undefined}
        className="h-auto w-full object-contain"
      />
    </picture>
  )
}
