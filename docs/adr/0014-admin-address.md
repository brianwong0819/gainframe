# ADR-0014: Give the admin page an address of its own

- Status: accepted
- Date: 2026-12-29

## Context

bw added `/admin` to the iPhone's home screen twice, and both times the icon opened Today. The second time, after M2-21, the icon and name were the admin page's own, its manifest said `start_url: /admin`, and no code or route leads from `/admin` to `/`. Adding and launching an icon cannot be reproduced off the phone, and no Apple documentation or WebKit bug was found that explains it, so the cause inside iOS is not known.

The page shared its origin with the installed app, whose scope is `/`. Google's guidance rates an app nested in another app's path "strongly not recommended" and advises a separate origin ([Build multiple Progressive Web Apps on the same domain](https://web.dev/articles/building-multiple-pwas-on-the-same-domain)).

## Options considered

1. **Change the manifest again**, or leave it out. Small, but one more guess that only bw's phone can test.
2. **A second CloudFront distribution over the same bucket.** An origin where every page address leads to the admin page, so even an icon that opens `/` opens it. Billed by request only, inside the always-free tier.
3. **A second Cloudflare Pages site.** Also free, but uploaded by hand at each release, and its calls to the API would cross origins.
4. **No icon, a Safari bookmark.** Nothing to build.

## Decision

Option 2, chosen by bw over option 4 on 2026-12-29. `infra/modules/site/admin.tf` holds the distribution. Its route function serves `/admin` and the page's files, and sends every other page address to `/admin`; the app's pages and service worker are not served there. The app's own `/admin` redirects to it, so `https://gainframe.pages.dev/admin` stays the address to remember.

## Consequences

- The admin page and the app share no storage, service worker or home-screen identity.
- A deploy invalidates and checks two distributions.
- The app's distribution still forwards `/api/admin/*`. Removing it deletes resources, which holds a prod deploy for approval, so it goes with the next change that needs one.
