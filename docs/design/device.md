# Layout and devices

Part of the [design system](../design-system.md).

## Wide layout

**Wide layout** (M4-05, for reviewers on laptops; ADR-0004). From 64rem (1024 px: a laptop, an iPad in landscape) the tab bar stands upright at the left edge, the same capsule turned on its side (`--tab-bar-height` wide, centred vertically), and its selected capsule slides down instead of across. Docks then stand on the screen's bottom edge (`--tab-bar-top` is 0) and keep their place while typing. Pages are centred between equal side margins that clear the bar: a page is one column of `--measure` (640 px), so no list or form stretches across the screen; Today, Progress and Food set their cards in two columns of `--measure-wide` (1040 px), for which their `<main>` takes `wide-page`, Today and Food with `WideColumns` (`src/ui/wide-columns.tsx`): Today the day's tasks (protein, workout) and the trends (weight, progress, week, records), Progress the body and food parts beside training (`.progress-columns`, a grid that keeps the reading order), Food the day card and the ways to add beside the meals. On a phone the two columns drop out of the layout (`display: contents`) and the cards stack in the same order as before, so the phone layout does not change. A sheet rises at `--measure` in the middle instead of across the screen. Below 64rem everything is the phone layout. `e2e/wide-layout.spec.ts` checks every page at 1440 px.

## Screen edges

The app runs full screen (`viewport-fit=cover`), under the status bar and the home indicator. Screen content is padded by `--safe-top` + `--space-20` at the top, `--safe-bottom` + `--space-20` at the bottom (plus the tab bar once it exists), and `max(--space-20, inset)` at each side, as in the prototype. iOS 26 and later draw a home-screen web app full screen and blur a band below the status bar (the "scroll pocket") unless an opaque fixed element touches the top edge across most of the width; the root layout's `.status-bar-fill` strip (the status bar's height, `--bg` under `--glow`) is that element and must stay.

The `--safe-*` tokens are the only place that reads `env(safe-area-inset-*)` (a unit test enforces it), so the device tests can replace them with real values.

## Device QA

Desktop browsers and emulators report zero safe-area insets, so they cannot show content hidden under a notch or the Dynamic Island. Three layers cover it:

1. **Device layout tests (CI).** `apps/web/e2e/layout.spec.ts` opens every page on the matrix in `apps/web/e2e/devices.ts` (iPhone SE, 17e, 17, 17 Pro Max in WebKit; Pixel 7 and Galaxy S24 in Chromium), light and dark, with each device's real insets injected through the `--safe-*` tokens. A test fails when the page scrolls sideways or a text, image or control element sits inside an inset (decorative `aria-hidden` layers are allowed there). Screenshots, with the insets shaded, are in the `device-layout-report-<shard>` artifacts of the CI run (one shard per device). Locally: `pnpm --filter web build` with `GAINFRAME_DEV_PAGES=1`, then `pnpm test:e2e`. A new page is added to the list at the top of the spec. To save Actions minutes, a pull request runs every e2e spec on iPhone SE and Galaxy S24 only (one WebKit and one Chromium device, the smallest screens), `main` runs the full matrix after the merge, and a pull request that changes only `docs/` or Markdown skips the tests (the job still reports, so the required check passes). A change that depends on a particular screen size, such as safe areas or a sticky panel, is run locally on the full matrix before pushing.
2. **Android in Chrome DevTools (manual, when a screen changes).** Device toolbar (Ctrl+Shift+M) at 360 and 412 px wide, light and dark. No install needed.
3. **The iPhone (manual, before a UI task is done).** The installed app from the home screen, light and dark, Reduce Motion on and off. This is the only check of the real status bar, scroll blur and keyboard.

A picture taken with the viewport as tall as the page shows a sticky dock at the end of the page. Confirm a fault about where something stands on the screen at a phone's viewport (L-126).

Not used: pixel-diff baselines (screens still change every task; revisit after M1), paid device clouds, and the Android Studio emulator (about 10 GB; Chrome covers layout).

## Launch

The iOS splash screen shows the mark centred at 42% of the screen width (`src/pwa/mark.ts`). The installed app's static HTML opens on the same mark at the same place (`<LaunchScreen>`), which holds for a moment, lifts with `soft` and dissolves into the page with `dissolve` (the backdrop fades while the mark grows slightly; a spring fades fastest at the start and read as a cut) once the page is interactive, about 1.6 s in all, so the splash continues into the app instead of cutting to it. Under Reduce Motion only the fade remains. Browser tabs never show it.

## Adding the app to the home screen

One sheet, "加到手机桌面 / Add to your phone" (`src/features/install`, M7-40), opened from the last row of the welcome card on an empty Today, from `/about` and from Settings. It shows only what applies to this device, so it stays short:

| Device | What it shows |
|---|---|
| iPhone Safari 27 / 26 | Three steps, the first naming where Share is: behind the page menu left of the address (27), or behind "⋯" right of it (26). With the Bottom or Top tab layout Share is in the toolbar, which a page cannot tell, so a hint says so. |
| Earlier Safari, iPad, Chrome on iOS | The same steps, starting at the Share button |
| Android | One button when Chrome has offered to install (`beforeinstallprompt`); otherwise three steps |
| A browser inside another app, or one with menus of its own (Firefox, Edge on iOS) | The address with a copy button, to open in Safari or Chrome. One built on Apple's Safari view looks like Safari to a page, so a hint at the second step covers it. |
| Computer | That the app is made for phones, with a QR code of the short address |

- The picture above the steps is drawn with our tokens, not filmed: it follows the language and colour scheme, runs through the steps twice and stops, and shows a step when that step is tapped. A recorded or linked video would be long, in one language, and out of date with the next iOS.
- On iOS the sheet says to add the app before logging, because a home-screen app does not share its storage with Safari ([WebKit bug 181849](https://bugs.webkit.org/show_bug.cgi?id=181849)).
- Why there is no store version is one folded line at the end. The decision is [ADR-0004](../adr/0004-pwa-over-native.md).
- The installed app hides every way in with `.browser-only`, in CSS, so nothing moves on hydration.
- `public/about/phone-qr.svg` holds `SITE_ADDRESS`; draw it again if the address changes.
- Sources of the steps: Apple's iPhone User Guide, [Turn a website into an app](https://support.apple.com/guide/iphone/open-as-web-app-iphea86e5236/ios) (iOS 27 and 26), and [Use web apps](https://support.google.com/chrome/answer/9658361) in Google Chrome Help, read 2026-12-27.
