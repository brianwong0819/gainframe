import localFont from 'next/font/local'

// Martian Mono (SIL OFL 1.1, see ./fonts/OFL.txt), latin subset, variable
// weight. Self-hosted: no third-party request, and it works offline. Two glyph
// changes for large figures (docs/design/credits.md): no slash in the zero, and
// a narrower point, comma and colon. Digits keep their one width.
export const martianMono = localFont({
  src: './fonts/martian-mono-latin.woff2',
  weight: '300 600',
  display: 'swap',
  variable: '--font-martian-mono',
})
