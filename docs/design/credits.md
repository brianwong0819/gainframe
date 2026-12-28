# Design credits

Sources of UI patterns, components or effects we adapted. Required for anything derived from someone else's code (see "Learning from great UI" in `docs/design-system.md`).

| What we built | Source (URL) | Licence | Notes |
|---|---|---|---|
| Number font (self-hosted latin subset, `apps/web/src/styles/fonts/`) | Martian Mono, https://github.com/evilmartians/mono | SIL OFL 1.1 (`OFL.txt` alongside) | woff2 from Google Fonts, changed with fontTools (M7-60): the slash contour of `zero` is removed, and `period`, `comma` and `colon` are 500 units wide instead of 700, with their outlines moved 100 units left. The licence names no reserved font name |
| Type in the intro film (`apps/web/public/about/film.mp4`), not used in the app | Hanken Grotesk, https://github.com/marcologous/hanken-grotesk | SIL OFL 1.1 | Drawn into the picture; no font file in the repository. The film's music is synthesised, with no sampled or licensed audio |
| Settings gear icon (`apps/web/src/features/settings/settings-link.tsx`) | Feather "settings", https://github.com/feathericons/feather | MIT | Path copied; stroke width matches the tab icons |
| Google mark on the sign-in button (`apps/web/public/brand/google-g.svg`) | Google Sign-In branding guidelines, https://developers.google.com/identity/branding-guidelines | Google brand terms (used as the guidelines require: unaltered colours, on white) | Standard four-colour "G" |
| Muscle figure, front and back (`MuscleMap`, M4-08) | vue-human-muscle-anatomy by Luca Wahlen, https://github.com/LucaWahlen/vue-human-muscle-anatomy (npm `@lucawahlen/vue-human-muscle-anatomy` 1.1.0) | MIT (notice kept at the top of the paths file) | Male figure's SVG paths only; recoloured with our tokens and merged into our eleven muscle groups |

## Data sources

The bundled food table (`packages/shared/src/food-table`). Each entry keeps its source; the app names the sources in Settings.

| Source | Used for | Terms | Notes |
|---|---|---|---|
| Malaysian Food Composition Database (MyFCD), Ministry of Health Malaysia, https://myfcd.moh.gov.my/ | Malaysian foods, dishes and kuih (`sources/myfcd.json`) | No licence stated; used by bw's decision (2026-11-23) | Read on 2026-11-23 from Internet Archive copies of the food pages, because the live site refused connections. Each row keeps the original page URL. |
| Singapore Food Insights Database (SG FoodID), Health Promotion Board, Singapore, https://pphtpc.hpb.gov.sg/web/sgfoodid | Hawker dishes, economy rice, noodles, porridge, kopitiam drinks and kueh (`sources/sgfoodid.json`) | Terms of use https://go.gov.sg/termsofuse-hpbsgfoodid: free use, change and redistribution, commercial included, with a visible attribution notice and a link to the terms, and no implied endorsement | Read on 2026-11-23 from the site's public food pages (2,692 foods). English names only; the Chinese names are ours. A food the table already has from MyFCD or USDA is left out. Drinks are per 100 ml and taken as grams. |
| USDA FoodData Central, SR Legacy (April 2018), https://fdc.nal.usda.gov/ | Cooked meats, dairy and gym staples (`sources/usda.json`) | US public domain (CC0 1.0) | The citation USDA asks for is in the app's data sources line. |

## Cardio energy

| Source | Used for | Terms | Notes |
|---|---|---|---|
| 2024 Adult Compendium of Physical Activities, Herrmann et al. 2024, J Sport Health Sci, https://pubmed.ncbi.nlm.nih.gov/38242596/ (tables at https://pacompendium.com/) | MET values of the built-in cardio entries (`domainConfig.cardioMet`), for MET × body weight × hours | Published reference values | Read on 2026-12-21. Moderate effort where the Compendium splits by effort; the activity code is beside each value. |

## Strength norms

| Source | Used for | Terms | Notes |
|---|---|---|---|
| OpenPowerlifting, https://www.openpowerlifting.org (data at https://gitlab.com/openpowerlifting/opl-data) | The percentile table `packages/shared/src/strength-norms.ts` (ADR-0006) | Public domain; attribution asked for, not required | Snapshot of 2026-12-19: raw, drug-tested, sanctioned entries with an age and a body weight, without para powerlifting, reduced by `packages/shared/scripts/strength-norms.ts` |
| van den Hoek et al. 2024, J Sci Med Sport 27(10), https://ro.ecu.edu.au/ecuworks2022-2026/4617 | The check on that table (90th percentile, men aged 18 to 35) | Published reference values | The script fails when a figure is more than 5% away |

## Plan templates

The ready-made plans (`packages/shared/src/plan-templates.ts`) are original layouts: no named or paid programme is copied. They follow these findings.

| Finding | Source | How the templates use it |
|---|---|---|
| More weekly sets per muscle grow more muscle, with diminishing returns; under 5, 5 to 9 and 10 or more weekly sets compared | Schoenfeld, Ogborn and Krieger 2017, J Sports Sci, https://pubmed.ncbi.nlm.nih.gov/27433992/ | Main groups reach the effective band (5) in beginner templates and the target zone (10) in the others; every other muscle with its own exercise reaches 5 |
| Volume and frequency dose-response; indirect sets counted as a fraction | Pelland et al. 2024, SportRxiv, https://sportrxiv.org/index.php/server/preprint/view/460 | Weekly sets count secondary muscles at `secondaryShare`, and no group goes past the high band (20) |
| Training a muscle twice a week grows more than once | Schoenfeld, Ogborn and Krieger 2016, Sports Med, https://pubmed.ncbi.nlm.nih.gov/27102172/ | Every split trains each main group about twice a week |
| Low and high loads build similar muscle when sets go close to failure | Schoenfeld et al. 2017, J Strength Cond Res, https://pubmed.ncbi.nlm.nih.gov/28834797/ | Compounds at 4–10 reps, isolation at 10–20 |
| Longer rests between sets of compound lifts build more muscle | Schoenfeld et al. 2016, J Strength Cond Res, https://pubmed.ncbi.nlm.nih.gov/26605807/ | Rests are left to each exercise's default (180 s for heavy barbell compounds) |
