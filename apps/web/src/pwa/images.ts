import { renderPng, ring, roundedRect, type Shape } from './png.ts'
import { bar, letterG, markSpan, plates, splashMarkShare } from './mark.ts'
import type { SchemeColors, ThemeColors } from './theme-colors.ts'

// The app icon, the admin page's and the iOS splash screens. scripts/pwa-images.ts renders them
// into public/pwa/ before `next dev` and `next build`; they are not committed.

export const pwaImageDir = 'pwa'

function mark(canvasWidth: number, canvasHeight: number, markWidth: number, colors: SchemeColors) {
  const k = markWidth / markSpan
  const [cx, cy] = [canvasWidth / 2, canvasHeight / 2]
  const centred = (x: number, width: number, height: number, radius: number, color: string) =>
    roundedRect(
      cx + (x - width / 2) * k,
      cy - (height / 2) * k,
      width * k,
      height * k,
      radius * k,
      color,
    )
  return [
    centred(0, bar.length, bar.thickness, bar.thickness / 2, colors.ink2),
    ...plates.flatMap(({ at, width, height, radius, accent }) =>
      [-at, at].map((x) => centred(x, width, height, radius, accent ? colors.accent : colors.ink2)),
    ),
    // The G: an open ring, and its crossbar from the centre out.
    ring(cx, cy, letterG.inner * k, letterG.outer * k, colors.ink, { from: letterG.open, to: 360 }),
    centred(letterG.outer / 2, letterG.outer, letterG.outer - letterG.inner, 0, colors.ink),
  ] satisfies Shape[]
}

// Home-screen and manifest icons, on a soft gradient from the surface colour.
// The mark stays inside the safe zone of a maskable icon (the central circle,
// 80% of the width), so one image serves both purposes.
const icons = [
  { file: 'apple-touch-icon.png', size: 180 },
  { file: 'icon-192.png', size: 192 },
  { file: 'icon-512.png', size: 512 },
] as const

// iOS shows a startup image only when its media query matches the device
// exactly, so each portrait screen size needs its own (CSS px, pixel ratio).
const screens = [
  { width: 440, height: 956, ratio: 3 }, // 16 Pro Max, 17 Pro Max
  { width: 420, height: 912, ratio: 3 }, // Air
  { width: 402, height: 874, ratio: 3 }, // 16 Pro, 17, 17 Pro
  { width: 430, height: 932, ratio: 3 }, // 14 Pro Max, 15 Plus / Pro Max, 16 Plus
  { width: 393, height: 852, ratio: 3 }, // 14 Pro, 15, 15 Pro, 16
  { width: 428, height: 926, ratio: 3 }, // 12 / 13 Pro Max, 14 Plus
  { width: 390, height: 844, ratio: 3 }, // 12, 13, 14, 16e
  { width: 375, height: 812, ratio: 3 }, // X, XS, 11 Pro, 12 / 13 mini
  { width: 414, height: 896, ratio: 3 }, // XS Max, 11 Pro Max
  { width: 414, height: 896, ratio: 2 }, // XR, 11
  { width: 375, height: 667, ratio: 2 }, // SE (2nd, 3rd), 8
] as const

const schemes = ['light', 'dark'] as const

const splashScreens = screens.flatMap((screen) =>
  schemes.map((scheme) => ({
    ...screen,
    scheme,
    file: `splash-${String(screen.width * screen.ratio)}x${String(screen.height * screen.ratio)}-${scheme}.png`,
  })),
)

export const startupImages = splashScreens.map(({ width, height, ratio, scheme, file }) => ({
  url: `/${pwaImageDir}/${file}`,
  media: `(device-width: ${String(width)}px) and (device-height: ${String(height)}px) and (-webkit-device-pixel-ratio: ${String(ratio)}) and (orientation: portrait) and (prefers-color-scheme: ${scheme})`,
}))

export function* renderPwaImages(colors: ThemeColors): Generator<{ file: string; png: Buffer }> {
  for (const { file, size } of icons) {
    yield {
      file,
      png: renderPng(
        size,
        size,
        { top: colors.dark.surface, bottom: colors.dark.bg },
        mark(size, size, size * 0.68, colors.dark),
      ),
    }
    // The admin page's: the mark in one colour on the accent, so that the two
    // cannot be confused on a home screen.
    const { accent, surface } = colors.light
    const oneColor = { ...colors.light, ink: surface, ink2: surface, accent: surface }
    yield {
      file: `admin-${file}`,
      png: renderPng(size, size, accent, mark(size, size, size * 0.68, oneColor)),
    }
  }
  for (const { width, height, ratio, scheme, file } of splashScreens) {
    const [w, h] = [width * ratio, height * ratio]
    const palette = colors[scheme]
    yield { file, png: renderPng(w, h, palette.bg, mark(w, h, w * splashMarkShare, palette)) }
  }
}
