# AI features

Three uses only: estimate food from a photo or a one-sentence description; write the weekly report and plateau analysis; answer fitness questions using the user's own data. **Rules find problems; AI explains them. The model looks; code counts.** No model training.

Plan reviewed 2026-11-22 (bw chose every recommendation): food estimates take their nutrients from the bundled food table, the OpenAI provider and bring-your-own key left the MVP, the topic guard is part of the coach prompt instead of a separate model, and numbers in generated text are filled in by code.

## Rules

- All provider calls go through `apps/api/src/ai`. Nothing else imports a provider SDK.
- One model family, Claude, through the Messages API, from one of two endpoints chosen by `aiConfig.provider`: Anthropic's API (`Anthropic` from `@anthropic-ai/sdk`, the current choice, [ADR-0008](adr/0008-anthropic-api-provider.md)) or Amazon Bedrock (`AnthropicBedrockMantle` from `@anthropic-ai/bedrock-sdk`). Both are built by `claudeProvider` in `apps/api/src/ai/claude.ts`; the `AiProvider` interface's other implementation is the fake used by unit tests and evals of the pipeline code.
- Model IDs, effort, max tokens, timeouts and daily caps live in config (`apps/api/src/ai/config.ts`), never inline. No `temperature`, `top_p` or `top_k`: current models reject them. Look up current model IDs and Bedrock inference-profile IDs in the docs (context7 / AWS console); do not guess.
- Responses that code consumes use structured outputs (`output_config.format` with a JSON schema generated from the Zod schema in `packages/shared`, passed through the SDK's `transformJSONSchema`, which moves limits the format does not support, such as `maximum` and `maxLength`, into descriptions), and are still validated with Zod. On validation failure: retry once with the error message, then fail cleanly. Do not force a tool call to get JSON (`tool_choice` `any` / `tool` is rejected by current models).
- Check `stop_reason` before reading content: `refusal` and `max_tokens` are outcomes, not crashes.
- Timeouts on every call. One `info` log line per call with `requestId`, feature, provider, model, prompt version, latency, tokens in/out (including cache reads and writes) and outcome (`ok`, `retried`, `invalid`, `refused`, `timeout`, `capped`, `provider_error`). On invalid output, log the Zod issue paths, not the output. Never log the image, prompts or model text.
- Bedrock model invocation logging stays off: it would store images and prompts. To debug a bad answer, use what the product already keeps (`meal_items.ai_raw`, `weekly_summaries`, `nudges.analysis`), each stored with model and prompt version.
- Daily caps are enforced server-side in `ai_usage` before the call is made: one statement counts the call only while the count is under the cap, per user, feature and UTC day. A failed call still counts. Entry point: `createAi` in `apps/api/src/ai/generate.ts`.
- The coach's tools are read-only and get `userId` from the server context; the model can never choose whose data to read.
- Health safety: injury, medication, eating-disorder or extreme-diet topics → suggest a professional. UI states "not medical advice".
- Photos are re-encoded on the device before upload (long edge ≤ 1600 px), which drops EXIF data such as location. The image sent to the model may be smaller still; its size is set in config and chosen with `pnpm eval:vision`.

## When to use AI

Most of what makes the app smart is arithmetic on the user's own data, and that is done by rules (Usability rule 8 in [design-system.md](design-system.md)): progression, plateaus, target checks, suggestions and verdicts are pure functions in `packages/shared/src/domain`, run on the device, free, offline and testable. A model call is justified only when the input is unstructured (a photo, a sentence, a free question) or the output is prose a rule cannot write (the weekly report, a plateau explanation, the coach). Even then, code computes every number and the model only words it ("Prompts" below). A feature that a rule can do is never given to a model to save writing the rule.

## Who can use AI

AI calls cost money per call, so the AI features are open only to members of the Cognito group `ai` (bw, 2026-11-24). Everyone else, signed in or not, keeps every other feature.

- The API reads the groups from the verified access token (`cognito:groups`, `AI_GROUP` in `packages/shared/src/ai-access.ts`) and answers 403 `ai_not_enabled` before any model call or cap count (`apps/api/src/routes/food.ts`). Later AI routes (coach, weekly report) use the same check.
- The web app reads the same claim from the stored token (`src/auth/groups.ts`) only to choose what to show: the AI entry points are greyed out with one line saying how to get them (signed out: sign in, then ask the administrator; signed in: ask the administrator). A 403 that still arrives, for example after a removal, shows its own problem state.
- The group is created by Terraform (`infra/modules/auth`); bw adds a member in the Cognito console (User pool, Groups, `ai`, Add user). A new member's access token carries the group from its next refresh, within an hour, or at once after signing out and in.
- The per-user daily caps stay in place for members.

## Models and cost

Each feature's model is chosen with its eval, comparing accuracy and cost per call; the eval report has a cost column. Rough cost per food photo at Anthropic's list prices (Bedrock's may differ): with the food table in the prompt (48,034 input tokens for vision v3, measured 2026-11-27), Claude Haiku 5.5 about $0.005, Claude Sonnet 5.5 about $0.10, Claude Opus 5.5 about $0.19. At four photos a day that is roughly $0.6, $12 or $23 a month against the $5 budget, so the cheapest model that holds the eval's accuracy wins. The weekly report and plateau analysis run once a week per user and can use a larger model.

- Token figures come from Anthropic's counting endpoint (`messages.count_tokens`, free), never from a character count; re-measure when a prompt version or the food table changes ([L-057](LESSONS.md)).
- Effort: `low` for food estimates (latency matters, the task is short), the default for the coach, report and analysis. Set effort explicitly; defaults differ by model.
- Prompt caching: only where requests repeat within five minutes, which is the coach's tool loop (cache the system prompt and tool definitions). Meals are hours apart, so food estimates are not designed around caching: a cache write costs 1.25 times input and lasts five minutes, so it pays only when more than about a quarter of calls reuse it (checked 2026-11-27).
- Neither endpoint gets a refusal fallback for Claude Haiku 5.5; a refusal is logged as `refused` and the user sees the manual entry path.
- AWS promotional credits do not pay for Anthropic's API; on Bedrock, check whether they cover Anthropic models (sold through AWS Marketplace) before assuming they do.

## Food estimates: the model looks, the table counts

The photo (M3-05) and text (M3-10) estimates return, per item: a food table entry id, or a name when nothing in the table fits; estimated grams; a confidence (`high`, `medium`, `low`); and alternative entries for the tap-to-correct list.

- Protein and energy come from the bundled Malaysian food table (per 100 g, with a default serving and a source column) and are computed in code from the grams. Only an item with no table entry carries model-estimated nutrients, and it is tagged as such on the confirm screen.
- The prompt carries the table's names (not its nutrients), so the model picks an entry instead of inventing values. Since vision v3 and text-meal v2 each entry is named by its position in the table (`1`, `2` …) instead of its id (`sgfoodid-F05040011`); `PromptIds` in `apps/api/src/food/estimate.ts` maps the reply back to table ids before it is checked against the user's entries, counted or stored, so `aiRaw` and remembered corrections keep table ids. The numbers hold only within one request. Since vision v4 each photo item also carries `entryName`, the entry's English name copied before its number; a reply whose number belongs to another name fails `nameIssues` and gets the one retry, so a slip between the food the model meant and the number it wrote is caught instead of counted. The name is dropped before the item is stored. Measured with the counting endpoint on 2026-11-27, the photo system prompt for 3,117 foods went from 74,718 tokens (v2, ids) to 48,034 (v3, positions), about $0.0075 to $0.0048 per call at Claude Haiku 5.5's first-party price; the text prompt from 74,762 to 48,078. The list sits in the system prompt and nothing per request comes before it, so prompt caching can be added if traffic ever makes it pay.
- Endpoint: `POST /api/food/estimate` (`apps/api/src/routes/food.ts`) takes the re-encoded photo as base64 in the body (1.5 MB at most), so an estimate does not wait for the S3 upload of M3-03. A reply whose entry id is not in the table, or whose item without an entry lacks its own figures, fails validation and gets the one retry (`visionReplyIssues`); `resolveEstimate` in `packages/shared/src/domain/food-estimate.ts` computes the figures. Failures map to `ai_capped` (429), `ai_refused` (422), `ai_unavailable` (503, the model cannot be reached: an outage or missing model access), `ai_timeout` (504) and `ai_failed` (502, no valid answer), so the device can say which happened. Since prompt v2 the reply also carries `photoIssue` (`no_food`, `dark`, `blurry`, `cut_off` or null); with no items the confirm screen turns it into advice on retaking the photo, and with items it adds a line asking the user to check them. v1 was never served and was replaced, not kept.
- The user's edits of table entries (the synced `foods` table, M3-12) replace those entries' names and figures when the estimate is resolved (`withFoodEdits`), so an estimate counts what the user's library says. The model still sees the bundled names.
- Corrections: up to `visionCorrectionsMax` of the user's most recent remembered corrections (estimated items whose `aiRaw.remember` is true, written by the confirm screen in M3-06) are sent with the photo as reference, scoped by the user from the token.
- An item with `low` confidence shows a small / regular / large choice on the confirm screen; one tap sets the grams from the default serving.
- Text estimate (M3-10): `POST /api/food/estimate-text` takes the sentence (300 characters at most), the app's language and any answers. The reply (`textMealReplySchema`) has the same items as a photo, plus `assumptions` (one sentence in the user's language) and up to two `questions`, each with 2 to 4 answer options, asked only when the answer would move protein or energy by about a fifth. The items are always the model's best guess, so skipping the questions costs nothing; answering sends the sentence again with the answers, and the endpoint then returns no further questions. Same corrections, user edits and figures from the table as a photo; feature `textMeal`, with its own daily cap of the same size. Since text-meal v3 an entry is chosen only for the same food cooked the same way as described: a cooking style, coating or sauce the table lacks for that food (salted egg fried tilapia when the table has only sambal fried tilapia) gets the model's own figures, tagged as such, never another dish's, and the item keeps the user's own words as its name ([L-062](LESSONS.md)). Since text-meal v4 the text prompt's table lines also carry each entry's Chinese name (about 20,700 more characters than the photo prompt's lines, not yet measured with the counting endpoint), a description is read as Malaysian and Singaporean food first (肉干面包 is a bak kwa bun), nothing the user did not name is added (a part takes its plain entry, never one with butter or kaya), and a part is weighed as the local food holds it ([L-063](LESSONS.md)).
- Oil and sauce stay a choice the user makes (`docs/design-system.md`, "Food logging"); the model cannot see them.
- The user's own and frequent foods are the most accurate path and stay one tap away.

## Providers

- **Anthropic's API** (`provider: 'anthropic'`, since 2026-11-25, ADR-0008). Model IDs without a prefix, for example `claude-haiku-5-5`. The key is the SecureString `/gainframe/<env>/anthropic-api-key`, read at cold start (`loadLambdaEnv`); locally `ANTHROPIC_API_KEY` in `apps/api/.env`. Without a key, or with Terraform's placeholder, every call fails as `provider_error` and the device shows `ai_unavailable`. The account is prepaid with auto-reload off, so the balance caps spend; check usage in the Anthropic Console.
- **Amazon Bedrock** (`provider: 'bedrock'`). Not usable while the account lacks Claude Haiku 5.5 (below). To switch back: set the provider, prefix the model IDs with `anthropic.`, keep `ai_models` in `infra/modules/api` equal to them, redeploy and confirm the deploy's AI check.

## Bedrock model availability (ap-southeast-1)

Checked 2026-11-02 with `aws bedrock list-inference-profiles` in the workload account. Anthropic use-case details were submitted once (Bedrock console), which unlocks Anthropic models for the account.

- The API calls Claude through Bedrock's Messages API endpoint (`bedrock-mantle`, `https://bedrock-mantle.ap-southeast-1.api.aws/anthropic`), not `bedrock-runtime`. Its model IDs carry only the `anthropic.` prefix, for example `anthropic.claude-haiku-5-5`, `anthropic.claude-sonnet-5-5`, `anthropic.claude-opus-5-5` (Anthropic's "Claude in Amazon Bedrock" page, checked 2026-11-23). In ap-southeast-1 the endpoint routes globally, at no premium; a regional endpoint would cost 10 % more and is not offered there.
- The `global.` and `apac.` inference-profile IDs belong to `bedrock-runtime` (InvokeModel, Converse) and are not used.
- IAM: `bedrock-mantle:CreateInference` on `project/*`, with the condition key `bedrock-mantle:Model` limiting the role to the configured models (AWS Service Authorization Reference, "Amazon Bedrock powered by AWS Mantle"). `bedrock:InvokeModel` does not apply to this endpoint.
- The deploy smoke test makes one call (`{ "check": "ai" }`, feature `check`); a failure is a warning, because model access and credits are account settings.
- 2026-11-23: dev calls to Claude Haiku 5.5 answered 404 "model does not exist" with both the `anthropic.` and the `global.` ID. In the Bedrock playground every Anthropic model first failed with `INVALID_PAYMENT_INSTRUMENT`: Anthropic models are sold through AWS Marketplace, which subscribes the account on first use and needs a payment method on the organization's payer account. With one added, Claude Haiku 4.5 answered, while Claude Haiku 5.5 and Claude Sonnet 5.5 answered "not available for this account", which an AWS Support case (Account and billing) asks to lift. With no answer by 2026-11-25, the config moved to Anthropic's API (ADR-0008); `anthropic.claude-haiku-5-5` is the ID to return to.
- Claude Haiku 4.5 is not a stopgap: it is served only on `bedrock-runtime` (Anthropic's "Claude on Amazon Bedrock (legacy)" page), and Bedrock accepts the SDK's API version `2026-10-21` only for Claude 4.7 and later, so it would need a second client, other IAM actions and a version override.
- Re-check the model table before changing a model ID; models launch and retire.

## Prompts

- Prompts are files: `apps/api/prompts/<feature>/v<N>.ts`, each exporting functions that return the prompt text. TypeScript rather than Markdown, so the Lambda bundle, the Node dev server and the tests import them the same way without a loader or a copy step. Changing a prompt means adding a new version, not editing the old one in place.
- The active version per feature is set in config, and its number is stored with every result (`weekly_summaries.model`, `meal_items.ai_raw`, `nudges.model` / `nudges.prompt_version`).
- Generated text never states a number itself. The weekly report and plateau analysis return text with references to fields of the stats snapshot (for example `{protein_avg_g}`), and code fills in the values. An unknown reference fails validation.

## Evals (the AI part of the portfolio)

| Command | Data | Metric |
|---|---|---|
| `pnpm eval:vision` | 30–50 labelled food photos (on the owner's computer, not in git) + labels JSON; from M3-10 also the same meals described in a sentence | per prompt version and model: mean absolute error and signed bias for protein g and kcal, share within ±20 %, cost per call; photo and text reported separately; baseline: table lookup at the default serving, no AI |
| `pnpm eval:summary` | fixed stats snapshots | every reference resolves to a snapshot field; no digits outside references |
| `pnpm eval:coach` | fixed user data + questions, including ≥ 50 in-scope and out-of-scope questions | correct tool chosen, cites real numbers, off-topic accuracy and false-refusal rate |

- Running `pnpm eval:vision` (M3-08, `apps/api/evals/vision`): put the photos, re-encoded as the device does (long edge ≤ 1568 px, JPEG), and `labels.json` in a folder outside the repository. Each case has `id`, `split` (`dev` or `test`), `photo` (file name), the true `proteinG` and `kcal`, `entryIds` (the food table entries of its foods, for the baseline) and optionally `description` and `locale` for the text set (`evals/vision/labels.ts`). In PowerShell: `cd C:\dev\gainframe`, `$env:ANTHROPIC_API_KEY = aws ssm get-parameter --name /gainframe/dev/anthropic-api-key --with-decryption --query Parameter.Value --output text --profile gainframe` after `aws login --profile gainframe` (the provider is Anthropic's API, ADR-0008; for `bedrock`, `$env:AWS_PROFILE = "gainframe"` and `anthropic.` model IDs), then `pnpm eval:vision --data C:\eval\meals --models "claude-haiku-5-5,claude-sonnet-5-5"`. Options: `--prompts 2,3`, `--runs 3`, `--split test|dev|all`, `--out <file>`. The report is written next to the labels as `vision-report-<date>.md`; each call also prints its `ai call` line. Calls go through the API's own pipeline (schema checks, timeout, one retry) with no daily cap, one at a time; about 50 photos × 3 runs is 150 photo calls per model, roughly $0.6 on Claude Haiku 5.5 and $11 on Claude Sonnet 5.5 at list prices (the text set costs far less).
- A photo bw reports as wrongly estimated becomes a `dev` case of the set (with bw's labels, marked as estimated when nothing was weighed) before the prompt changes, so the fix is measured on it and the test split stays unseen ([L-061](LESSONS.md)).
- Signed bias matters more than error size for a bulking user: an estimate that is too high makes them eat too little.
- Each case runs three times; the report shows the spread.
- A fixed test split (about a third of the cases) is never used while writing a prompt; the headline figure comes from it.
- Any PR that changes a prompt, model or AI schema must include the before/after eval output in its description. A regression needs bw's explicit OK.

## Learning from corrections (not training)

When the user corrects a food item and keeps "remember this correction" on, store the correction. On the next estimate, send the few most relevant past corrections as reference context. Corrections also become new eval cases.
