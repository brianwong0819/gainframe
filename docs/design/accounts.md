# Accounts and backup screens

Part of the [design system](../design-system.md).

## Accounts and backup

Designed ahead of M2 (2026-11-17); the reference is the design canvas at https://claude.ai/artifact/SKxZkgdarw9cfk5AffeB7q (a clickable prototype in light and dark, and one artboard per state). bw chose the recommended option of each of the four decisions on 2026-11-17; the rest follows from [ADR-0003](../adr/0003-data-model-and-sync.md).

**Wording.** The user-facing word is "备份 / backup", never "同步 / sync", "outbox" or "queue" (Usability rule 5). Diagnostics may use the internal terms. Sample copy: "已备份", "正在备份 3 条改动", "现在离线", "备份没成功", "需要重新登录".

**Signing in is optional.** The app keeps working without an account, as in M1. Three entry points lead to the same sign-in page: the account row that leads Settings, a one-line card at the end of Today once the device holds a finished workout ("12 次训练只存在这台手机", a "登录" button and a dismiss button; dismissed for good), and the first use of a feature that needs the server (the photo estimate in M3), which explains why before sending the user there.

**Sign-in page (`/settings/sign-in`).** Back link to Settings. One card states what is at stake in numbers: the workouts and plans that exist only on this device, and one sentence on what an account changes. The actions sit in the thumb zone: "用 Google 继续 / Continue with Google" (ink-filled, with the Google mark on a white disc, as Google's branding rules require), "用邮箱继续 / Continue with email" (`--sunk`), and the line "不登录也能一直用". No `--accent` on this page: signing in is not progress toward a training goal. When the session of the account on the device has expired, only that account can sign in again; for another one the page names the email the records belong to and points to signing out (M7-49).

- Google goes straight to Google: the authorize request carries `identity_provider=Google`, which bypasses managed login ([authorize endpoint](https://docs.aws.amazon.com/cognito/latest/developerguide/authorization-endpoint.html)).
- Email opens Cognito's managed login page (chosen over option B), which provides sign-up, email verification and password reset. Its colours and logo are set to the tokens; its layout cannot be changed. Option B, an in-app form, needs three more screens (sign-up, verification code, reset) and puts password handling in our code. A passwordless email code is not proposed: it requires an Amazon SES email configuration ([user pool email settings](https://docs.aws.amazon.com/cognito/latest/developerguide/user-pool-email.html)), a new AWS resource.
- Main job: sign in. Two taps from Today (the card's button, then Google) plus Google's own account chooser.

**First sign-in (M2-06).** After the redirect back, a screen names the account and shows the upload as a number that rolls ("8 / 12 次训练") over a `soft` bar, with "先去用 App / Use the app now": the upload continues in the background and never blocks. When it finishes the screen states what the account now holds (workouts, plans, custom exercises) and one sentence saying later changes are backed up automatically. On a device with nothing local the same screen reports the download instead.

**Backup status (quiet).** One cloud icon beside the settings gear in Today's header, shown only when signed in. It opens the backup sheet.

| State | Icon | Sheet title and sentence | Action |
|---|---|---|---|
| Backed up | cloud with a tick, `--ink-2` | "已备份": changes are backed up automatically | Back up now |
| Backing up | cloud with an arrow, `--ink` | "正在备份 n 条改动": keep using the app | none |
| Offline | cloud with a stroke, `--ink-2`, and the count of waiting changes beside it | "现在离线": n changes are kept on this device and are backed up when a connection returns | none |
| Failed, retrying | cloud with an exclamation mark, `--ink` | "备份没成功": n changes are still on this device; the app retries | Retry now |
| Refused by the server (M2-13), nothing else waiting | cloud with an exclamation mark, `--ink` | "n 条改动没备份成功": the account did not accept them, they are still on this phone, the app tries again daily and after an update | none |
| Account full (M2-15) | cloud with an exclamation mark, `--ink`, plus a card that leads Today | "备份空间满了": n changes are only on this phone, nothing is lost, new changes are no longer backed up; export a copy | Go to export |
| Backup paused by the owner (M2-17) | the same mark and card as a full account | "备份暂停了": the administrator paused it, n changes are only on this phone, nothing is lost; export a copy | Go to export |
| Needs the user (sign-in expired, app too old for the server) | the same, plus a card that leads Today | "需要重新登录" / "需要更新 App" | Sign in again / Update |

The sheet lists the account, the last successful backup and the number of changes waiting. Offline is ordinary at a gym: it never uses `--short`, never interrupts and has no banner. Only a state that needs the user puts a card on Today, outlined in `--ink`. A failure that has been retried for a day is treated as needing the user. Option B, a status line under Today's date, is drawn on the canvas for comparison; it is always visible and nearly always says the same thing.

**Account page (`/settings/account`).** Back link to Settings. The email and the sign-in method; a backup card with the same title, sentence, last backup time and action as the sheet; "退出登录 / Sign out"; and "删除账号和全部记录 / Delete account and all records", which asks twice (`ConfirmButton`) and states that nothing can be restored.

**Sign out.** A sheet with the standard close button. With nothing waiting: the device's records are removed, they are in the account and return on the next sign-in; one button. With changes waiting: the title is the count ("还有 3 条改动没备份"), the sentence names what they are, the main button is "先备份再退出" (dimmed with a line of explanation while offline), and "仍然退出，丢掉 3 条" asks twice. Signing out is never refused, because a refusal while backup is broken leaves no way out (Usability rule 4). When the server refused every waiting change (M2-13), "先备份再退出" would do nothing, so the sheet leaves it out and names the export instead; the clear card does the same.

**Settings.** One card of rows, each named for what the user wants to do: "每日目标 / Daily targets" opens the sheet of that name in place (the same sheet as on the Food tab), "数据和备份 / Data and backup" (`/settings/data`) exports, imports and clears the records, and "诊断 / Diagnostics" is last, with only the version, the storage state and the errors (M7-20).

**Clear all data (Data and backup).** The words on this page, on this card and above the export button, say only what is known about the records (M2-12): sample data, signed out, signed in with no backup finished on this phone, changes waiting, or backed up. The sample never reads as backed up; no sentence shows until the state is read. Signed out: with the advice to export first. Signed in with everything backed up: "只清空这台手机", stating what stays in the account and that it is downloaded again. Signed in with changes waiting: the same count, main button and two-tap override as sign out. Diagnostics also shows the outbox size and the last successful sync in the internal terms.

**Import from a file (Data and backup).** A secondary button under "Export all data" opens the file picker. Nothing is written until the sheet has shown the file's name, export date, what it holds and how many records are new or newer than on the device; the main button names that count ("导入 12 条记录"). A refused file (not an export, from a newer app, damaged) says why in the sheet and offers another file. Records the app cannot read are left out with what belongs to them, and the sheet names them by kind, before the import and in its result ("2 条记录无法导入 · 1 个计划 · 计划里的 1 项内容"), with the advice to keep the file (M2-14). After importing, the sheet states the count and whether the records back up now (signed in) or stay on this phone (signed out).

**Admin page (`/admin`, M2-20).** For the owner only, opened by its address: no link in the app leads to it, and nothing on it leads into the app: no back link, no tab bar, and signing out or an ended session stays on its own sign-in (bw, 2026-12-29, M2-21). It has an address of its own, to which `/admin` in the app leads (ADR-0014). Added to a home screen it is an app of its own, "Gainframe Admin" on iOS, with the mark in white on the accent (`src/pwa/web-manifest.ts`). Search engines are told not to list it (`noindex`); `robots.txt` must not name it, since that would publish the address. Its main job is the daily look, "is everything all right?", which takes no tap: requests today with a verdict that names errors first, the database against its free limit, and this month's AI cost. The bars pick another day. Below, the accounts, the one used last first; `--short` marks an account that is nearly full (from `adminConfig.nearLimitShare`), full or paused.

- A row opens a sheet with the three settings: AI, the space limit, and the pause, which asks for a second tap. A change shows at once. Changes go out one at a time in the order of the taps; when the server does not confirm one, the page reads the settings again and says so, since a lost answer does not tell whether the change was made. Turning AI off stops it at once; turned on, it shows when the user reopens the app (M6-08). While an account asks for AI, "批准 / Approve" and "拒绝 / Decline" stand in the switch's place, and the open requests lead the page, oldest first (M6-09).
- Signed out: one card says that the app's own accounts do not work here. The session is kept on the device for 7 days, so the page opens signed in; signing out revokes it (M2-24).
- A failed read says so, with the cause and the request ID, since the installed page has no way to Diagnostics, and offers to try again. The service worker keeps no copy of the page, so each visit is the current release.
- The page says what it does not show: nobody's meals, weight or workouts.
