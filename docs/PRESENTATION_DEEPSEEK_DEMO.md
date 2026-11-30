# MiraclePaw — private DeepSeek Flash presentation

Updated 2026-11-30 HKT. This is the current guide for `presentation/deepseek-flash-demo`, based on Qwen presentation commit `38f5602ab76699281b9c1a850575bdeeff99662e`. `PRESENTATION_QWEN_DEMO.md` describes the historical Qwen branch; do not use its Qwen credentials, D1 prerequisites or Functions-only requirement for this branch.

**Private Preview #18 passed two approved live DeepSeek calls on 2026-11-29 HKT.** A fictional two-turn Cantonese conversation confirmed Paw Paw's reply and recall. The Netlify Blobs record showed two admissions for the approved window. AI was then disabled and the free local experience was checked on the shutdown deploy. Only invited adult founders using fictional information are in scope.

[Private Preview #18](https://deploy-preview-18--magenta-churros-99ffc3.netlify.app/) · [Draft PR #18](https://github.com/Johnny497/MiraclePaw/pull/18) · [Issue #17 acceptance record](https://github.com/Johnny497/MiraclePaw/issues/17#issuecomment-7251172307) · [Shutdown deploy](https://app.netlify.com/projects/magenta-churros-99ffc3/deploys/6b0bb48b5483d309d395867a). Tested application SHA: `9bf733eb748fc8d21846fcc8bd2ea0d54f10e716`.

## Founder Preview entry

The home screen opens directly to Paw Paw. The inline adult and fictional-data confirmation enables local demo interactions without a passcode. All five bottom tabs remain available for navigation before confirmation. About contains the privacy notice and stakeholder resources.

In Companion, enter a fictional message and press Send. The first AI request opens an inline password form with the data-sharing notice. Verify and Send submits the draft via the existing server-authenticated endpoint. An incorrect code keeps the draft and prompts again. Crisis support is handled locally before any AI request. Clear and restart resets the page-session consent, passcode and conversation. Existing public-link or private mode settings continue to apply.

## Optional public-link, passcode-gated founder demo (PR #18)

This supersedes the private-visibility requirement **only when explicitly opting into public-link mode**. Public static pages (including fictional demo materials and free local companionship) are visible to anyone. Only the AI endpoint is passcode-gated; this is not individual authentication or age verification. Do not use real personal data or invite non-founders, minors or external pilot users. Do not turn all previews or Production public to solve this access problem. If Netlify cannot isolate this Preview's visibility, keep it private or provision a separately reviewed isolated site.

Keep the existing always-on settings and branch-only server secrets. Add **PRESENTATION_PUBLIC_PREVIEW=true** only on the exact source branch. Rotate DEMO_PASSCODE to a randomly generated lowercase hex secret (32–64 characters; generate locally with `openssl rand -hex 16`; never use the example fixture, send to chat or commit). Existing 12-character private mode codes are not accepted in public-link mode unless they meet the new format. Share the new code separately with invited adult founders.

Public-link mode requires the exact PR #18 hostname, always-on mode, safety acceptance, rolling quota, same-origin JSON POST and correct passcode. Missing/wrong code, cross-origin requests, alternate host/path, disabled AI or invalid configuration fail closed. Origin is not an identity proof. Both legacy AI functions are hard-disabled while public mode is selected even if their enabling flags are accidentally set. Existing local crisis and free fallback behavior stays unchanged. No indexing is requested via headers, not guaranteed and not access control.

**Deployment/acceptance (owner-operated):**
1. Keep Preview private until the updated commit is deployed with the new branch-scoped settings, including the new strong passcode. Temporarily set PRESENTATION_DEPLOY_APPROVED=true for the explicit PR #18 rebuild, then restore false. Do not modify main, Production or other previews. Existing AI shutdown flags and rolling rate settings remain as documented below.
2. Check the target deploy log, confirm the edge 3/min/IP limit is accepted, verify static contents are approved for public viewing, and verify other previews/Production remain protected. Only then make this specific Preview publicly reachable if the plan/settings permit. If not possible, stop.
3. In a signed-out browser test missing/wrong passcode, cross-origin and direct Function alias denial, legacy route denial, correct passcode and two fictional Cantonese turns showing DeepSeek 已回覆. Verify no user text/secret in logs or static assets, browser local support, rate limits and emergency disable/redeploy. Do not repeatedly attempt guesses or use genuine crisis stories. A local/mock test is not live acceptance.
4. Share URL and passcode separately only after acceptance. If any test fails, set AI_CHAT_DISABLED=true and PRESENTATION_AI_ENABLED=false, rebuild and restore private visibility. Runtime shutdown requires redeploy; not an instant dashboard toggle. Reset PRESENTATION_PUBLIC_PREVIEW=false only after restoring private access.

No Netlify visibility, credentials or live settings are changed by this repository patch.

## Permanent private mode on PR #18

Use `always-on` on the existing [Private Deploy Preview #18](https://deploy-preview-18--magenta-churros-99ffc3.netlify.app/). This mode is available 24/7 while enabled. The server applies a rolling limit of 12 admitted DeepSeek requests per 60 seconds across the team using one strongly consistent Netlify Blobs record and conditional writes. The record contains at most 12 timestamps. Netlify's code-based edge rule is 3 requests per 60 seconds per IP and domain. Local crisis handling runs before the shared server limiter and is also available in the browser. DeepSeek reply text passes the existing output moderation before release. Successful upstream replies show **DeepSeek 已回覆**. Local replies and errors use separate status text.

The exact preview hostname, private Netlify team access and branch-specific passcode protect this mode. The server keeps the DeepSeek key and sends only the current message, up to 12 recent messages and the fixed role prompt. Raw conversations are not stored by MiraclePaw. The owner reported that the account has free unlimited DeepSeek API access. The application uses the existing key and does not reserve or settle model spend in `always-on` mode.

### Netlify settings

Apply values through the branch override for `presentation/deepseek-flash-demo`. Keep **Deploy Preview visibility** set to **Private**.

| Variable | Value |
|---|---|
| `PRESENTATION_QUOTA_MODE` | `always-on` |
| `PRESENTATION_AI_ENABLED` | `true` |
| `AI_CHAT_DISABLED` | `false` |
| `PRESENTATION_PREVIEW_HOST` | `deploy-preview-18--magenta-churros-99ffc3.netlify.app` |
| `AI_QUOTA_ENABLED` | `true` for the rolling abuse limiter |
| `PRESENTATION_LOCAL_SAFETY_ACCEPTED` | `true` |
| `DEEPSEEK_API_KEY`, `DEMO_PASSCODE` | Existing branch-specific server secrets |
| `DEEPSEEK_MODEL`, `DEEPSEEK_BASE_URL` | Defaults `deepseek-flash`, `https://api.deepseek.com` |
| `AI_CHAT_ENABLED`, `DEEPSEEK_TEST_ENABLED` | `false` or absent in this branch |
| `PRESENTATION_DEPLOY_APPROVED` | `true` during the explicit build, then `false` |

`PRESENTATION_ALPHA_START`, `PRESENTATION_DEEPSEEK_PRICE_REVIEWED` and the fixed-window settings `PRESENTATION_QUOTA_WINDOW_ID`, `PRESENTATION_QUOTA_START`, `PRESENTATION_QUOTA_END` and `PRESENTATION_QUOTA_MAX_REQUESTS` only apply to the legacy trial modes. Permanent mode uses no start time, expiry, daily request counter, trial counter or cost ledger.

1. For activation or a future update, set the values above, temporarily open the build gate, then select **Options → Retry with latest branch commit** on the existing PR #18 deploy in Netlify.
2. After the deploy completes, set the build gate back to `false`. The runtime keeps its deployed settings. Sign in through Netlify team access, enter the existing passcode and send fictional Cantonese text. Confirm **DeepSeek 已回覆**, then ask the app to recall a fictional detail from the first message.
3. For an emergency stop, set `AI_CHAT_DISABLED=true` and `PRESENTATION_AI_ENABLED=false`, temporarily open the build gate and redeploy PR #18. Restore the build gate to `false` after the shutdown deploy. The runtime changes take effect on that deployment.

The following sections also document the previous fixed-window and seven-day modes for historical reference.

## Implemented behavior

The existing pet, mood features, chat interface, free local companion and exact Paw Paw system prompt are retained. The browser sends the newest 12 prior messages (12 individual user/assistant messages, not 12 pairs) plus the current message to `/api/presentation-chat`. The server independently validates history and performs the existing local input/output crisis triage. Fixed Hong Kong support text is unchanged. Local crisis replies do not call DeepSeek or use quota; browser crisis support and the free local companion remain available after the AI cap. No conversation database or raw conversation logging is added.

One admitted message produces at most one `POST https://api.deepseek.com/chat/completions`, with `model: "deepseek-flash"`, `thinking: {type: "disabled"}`, `stream: false`, `max_tokens: 420`. There is no automatic model retry or provider fallback. Config overrides may only equal the approved URL/model. `deepseek-chat` is rejected. The official current version is DeepSeek-V4.1-Flash-1017; accepted response model names are the request alias and that version ID in lowercase. Unexpected model identifiers fail closed.

Bounds: 500 JavaScript string units/current message, 900/history message, 12 history entries, complete context 8,000 Unicode code points / 24,000 UTF-8 bytes, 30,000-byte incoming and provider requests, 32,768-byte provider response, maximum 900 JavaScript string units of released reply (so every reply fits the next turn’s existing history bound), 18-second model deadline, four-second quota deadline, three-second input-body deadline. The provider deadline includes response-body stalls. Oversized, malformed, redirected, tool-call, reasoning-bearing and truncated responses are withheld. Errors are fixed text; upstream bodies and credentials are never returned. The function proposes three requests/60 seconds per IP/domain at Netlify's edge; actual acceptance remains a deploy-log check.

Netlify's trusted second handler argument `context.deploy.context` supplies the Preview context. No manually defined runtime `CONTEXT` variable is needed or trusted. An environment string or client header cannot turn Production into a Preview. The request must use the exact allowlisted `deploy-preview-N--magenta-churros-99ffc3.netlify.app` alias and route, without query, alternate host, port or path.

## Minimal persistent quota, without D1

Only this presentation handler now uses the official pinned `@netlify/blobs@11.1.12` client. Existing D1 code/tests are untouched. The SDK uses Netlify-provided server runtime credentials; **no Cloudflare account, database, token or D1 window is required** for this route. No Blobs store or cloud resource was created during development.

A site-wide store `miraclepaw-deepseek-demo-quota-v1` holds one aggregate record per owner-chosen window UUID. It persists across deploys and cold starts. Reads require strong consistency. First admission uses `onlyIfNew: true`; later admissions use the read ETag in `onlyIfMatch`. A conflicting caller is denied without an application-level retry. The record includes only policy, window ID, start/end, maximum request count, admissions and HKD-cent accounting reservations. No text, name, IP, passcode or provider key is stored.

The window must be explicitly configured, at most 30 minutes, with a maximum from 1 to 20. The first authorized, admitted request conditionally creates the record; there is no scheduled reset or rolling window. Reusing an ID with changed dates/cap cannot reset it. Upstream failures and ambiguous storage receipts burn an admission. Storage outage, missing runtime credentials, stale/malformed metadata, exhausted count, expiry or a CAS conflict prevents the model call. The SDK may retry storage transport internally; conditional writes remain idempotent and a missing/ambiguous receipt never permits a model request. A storage operation completing after the four-second deadline may consume an admission but cannot trigger generation.

The live Preview stored the approved window and two admissions in Blobs. Actual hosting and storage charges remain unverified. Do not remove the ledger if unavailable. The smallest fallback is the already present D1 design with an owner-provisioned database/window, requiring a separately reviewed wiring change; this branch does not silently fall back to an in-memory counter.

## Environment variables — exact branch only

Use Netlify **Project configuration → Environment variables**, selecting the exact source branch `presentation/deepseek-flash-demo`, including its Deploy Previews. Never apply an enabled value or secret to all contexts or all Deploy Previews. Netlify showed branch-specific entries for the DeepSeek key and demo passcode. The live test succeeded with those settings. Keep secret values in Netlify; do not send them to Chat, GitHub, a screenshot, a public log, or a front-end-prefixed variable.

| Category | Variable | Required value / action |
|---|---|---|
| Existing; verify scope | `DEEPSEEK_API_KEY` | Reuse its existing value privately if valid and limited to this source branch; key format checks cannot prove validity. Never read it into chat. |
| Existing; retain value, verify scope | `DEMO_PASSCODE` | At least 12 characters, branch only. Retain the current value if it meets this requirement. |
| Existing; modify branch override only after paid-test approval | `AI_CHAT_DISABLED` | `true` during setup; `false` only for the approved window. Production and other branches stay disabled. |
| New | `PRESENTATION_DEPLOY_APPROVED` | `false`/absent initially. `true` permits an explicitly approved Deploy Preview build for this source branch; it does not enable AI. |
| New or verify if inherited from Qwen demo | `PRESENTATION_AI_ENABLED` | `false` during setup; `true` only after paid-test approval. |
| New or verify if inherited | `PRESENTATION_PREVIEW_HOST` | `deploy-preview-18--magenta-churros-99ffc3.netlify.app`, without `https://` or a path. |
| New or verify if inherited | `AI_QUOTA_ENABLED` | `true` in the selected branch once the Blobs setup is approved. Missing/false means no model call. |
| New | `PRESENTATION_DEEPSEEK_PRICE_REVIEWED` | `deepseek-flash-20261128`, only after reviewing current direct-DeepSeek rates/account. |
| New or verify if inherited | `PRESENTATION_LOCAL_SAFETY_ACCEPTED` | `true` only for this adult-fictional demo with existing local triage. Not a clinical safety certification. |
| New | `PRESENTATION_QUOTA_WINDOW_ID` | A fresh UUID for the approved window; never change an active window merely to bypass its count. |
| New | `PRESENTATION_QUOTA_START` | UTC Unix epoch **milliseconds**, integer string, approved window start. |
| New | `PRESENTATION_QUOTA_END` | UTC Unix epoch **milliseconds**, integer string, at most 1,800,000 ms after start. |
| New | `PRESENTATION_QUOTA_MAX_REQUESTS` | Use the approved count for the selected window. The smoke-test window used `2`. Hard maximum `20`. |
| Optional; fixed defaults if absent | `DEEPSEEK_BASE_URL` | `https://api.deepseek.com`; other values reject generation. |
| Optional; fixed defaults if absent | `DEEPSEEK_MODEL` | `deepseek-flash`; other values reject generation. |
| Keep legacy routes off | `AI_CHAT_ENABLED`, `DEEPSEEK_TEST_ENABLED` | Must remain `false`/absent on this branch. If inherited enabled, override to `false` on this branch only before changing the shared kill switch. |
| Do not modify | `QWEN_*`, Azure/OpenAI credentials and model settings, `AI_QUOTA_D1_*`, `AI_QUOTA_WINDOW_ID`, `AI_QUOTA_PRICE_REVIEWED` | Unused by the presentation route. Do not copy/change them for this work. |
| Do not define manually | `CONTEXT`, `HEAD`, `BRANCH`, Netlify `SITE_*`, Blobs runtime credentials | Netlify owns these. Runtime authorization uses trusted handler metadata. |

Node 24 is selected by the checked-in `.nvmrc`; SDK requires Node >=22.12.0. Do not override the branch runtime to Node 20. No additional secret or public build variable is required.

### Free plan scopes and secret isolation

Functions-only scoping is **not required**. On the current plan, Netlify may also provide branch environment values to its trusted build process. This is different from inserting a key into downloadable HTML/JS. This project serves the checked-in `public` directory directly: no Vite/Next variable substitution, custom public-config generator or `process.env` serialization is added. The build command reads only approval/context/branch flags, emits no environment dump and creates no public artifacts. The key is looked up at function runtime for the outbound Authorization header.

Before enabling AI, the owner must verify **context isolation** in Netlify: the DeepSeek key/passcode must be branch-specific, not a shared/default/all-preview secret. Avoid third-party build plugins or commands that dump or embed environment values. Missing Functions-only support alone is not a blocker; missing branch-specific values is. If branch-specific values are unavailable on this account, stop before entering/reusing a secret and choose a separately approved isolated test project or account plan. Do not silently use global secrets.

Changing a variable's context does not erase secrets captured by older deploy snapshots. If this same key was previously copied into an untrusted/other deployment, exact isolation cannot be established just by moving its current environment value. Resolve that exposure privately (including owner-controlled rotation if necessary) before live use. No credential change is made by this code session.

## Rebuild the private Preview after approval

1. In Netlify, confirm **Deploy Preview visibility is Private**. Use the existing Draft PR #18. Its approved build must use the `deploy-preview` context and the exact source branch `presentation/deepseek-flash-demo`. The build guard checks the context, branch and branch-only `PRESENTATION_DEPLOY_APPROVED=true`.
2. Open the latest **Deploy Preview #18** deploy in Netlify and select **Options → Retry with latest branch commit**. Wait for completion. Review the base directory `MiraclePaw_Netlify_AI_MVP_v0.1`, publish directory `public`, functions directory `netlify/functions`, Node 24 and the deployment status. Use the stable Preview URL linked above. Environment edits reach the Function after a new deploy.
3. In a signed-out session, verify denial for the homepage, `/api/presentation-chat` and the direct Function path. Check any additional Preview aliases in use as well. For an AI-disabled deploy, the app should fall back to free local companionship.

## DeepSeek Private Alpha on Preview #18

Private Alpha admits team requests around the clock for seven elapsed days. The shared limits are 100 admissions per Hong Kong calendar day and 700 over the trial. The trial end is enforced by the Function using the approved start time. The presentation-only 30-minute and 20-request limits apply to the fixed mode. Alpha conversations have no browser-side turn limit after the server confirms the mode. Each request still includes at most 12 prior messages.

The site-wide Netlify Blobs ledger stores the trial count, daily count, Hong Kong calendar-month budget and unsettled reservation IDs in one record. A strongly consistent read and one conditional write reserve every admission and its maximum cost together. A conflicting or uncertain reservation never reaches DeepSeek. A successful DeepSeek receipt settles the hold once. An ambiguous outcome retains the hold and the admission. A new non-overlapping trial in the same calendar month retains the monthly budget used.

### Cost verification, reviewed 2026-11-29 HKT

[DeepSeek official pricing](https://api-docs.deepseek.com/quick_start/pricing/) identifies `deepseek-flash` as DeepSeek-V4.1-Flash-1017 and lists peak uncached input at US$0.30 and peak output at US$1.20 per million tokens. We use these prices at all hours, treat all prompt tokens as cache misses and use HK$8 per US$1 for the budget model. The [HKMA linked exchange rate band](https://www.hkma.gov.hk/eng/key-functions/money/linked-exchange-rate-system/) is HK$7.75–7.85 per US$1.

- Each admission first reserves **HK$2.520615** for up to 1,048,576 input tokens (rounded above the advertised 1M context) and 420 output tokens. The Function declines the request if this reserve would take the current month's ledger above **HK$50**.
- The server reconciles a successful reservation from the provider's [reported token usage](https://api-docs.deepseek.com/quick_start/token_usage/), charging the peak rates above. Rounding is upward to the nearest millionth of HK$1. A missing or invalid receipt or a timed-out request keeps the full hold. It may exhaust the cap before 700 admissions.
- A modeled 24,000 input tokens and 420 output tokens per call cost HK$0.061632, or **HK$43.1424 for 700**. This is an example, not a measured invoice. The cap applies to this Alpha's server ledger under the reviewed prices and exchange assumption. Account usage outside this route, separate Netlify charges and payment fees are outside the ledger. Recheck the provider rates before activation.

### Netlify variables and activation

Apply the following only through the exact source-branch override for `presentation/deepseek-flash-demo`. The project must show Deploy Preview visibility **Private**. Use the existing team login and separate trial passcode.

| Variable | Disabled Preview | After paid-traffic approval |
|---|---|---|
| `PRESENTATION_QUOTA_MODE` | `private-alpha` | `private-alpha` |
| `PRESENTATION_ALPHA_START` | Unset | Approved start time as UTC Unix epoch milliseconds. The server adds 604800000 ms. |
| `PRESENTATION_DEEPSEEK_PRICE_REVIEWED` | `deepseek-flash-20261129-alpha-v1` | Same reviewed value |
| `PRESENTATION_AI_ENABLED` | `false` | `true` |
| `AI_CHAT_DISABLED` | `true` | `false` |
| `PRESENTATION_DEPLOY_APPROVED` | `true` only for the build | `true` only for the build, then `false` |
| `PRESENTATION_PREVIEW_HOST` | `deploy-preview-18--magenta-churros-99ffc3.netlify.app` | Same |
| `AI_QUOTA_ENABLED`, `PRESENTATION_LOCAL_SAFETY_ACCEPTED` | `true` | Same |
| `DEEPSEEK_API_KEY`, `DEMO_PASSCODE` | Existing branch-specific server secrets | Same |
| `DEEPSEEK_MODEL`, `DEEPSEEK_BASE_URL` | Defaults `deepseek-flash`, `https://api.deepseek.com` | Same defaults |
| `AI_CHAT_ENABLED`, `DEEPSEEK_TEST_ENABLED` | `false` or absent | Same |

The 100/700/HK$50 limits are enforced in code. The four short-window settings are read only in fixed mode.

1. Convert the approved HKT start with `Date.parse()` using an ISO timestamp with the `+08:00` offset. Set `PRESENTATION_ALPHA_START` and the enabled values in the table.
2. In Netlify, open the **PR #18 Deploy Preview** deploy details and select **Options → Retry with latest branch commit**. Wait for completion and confirm the exact Preview URL. Restore `PRESENTATION_DEPLOY_APPROVED=false` after deployment.
3. After the approved start, an invited adult can sign in to the [private Preview](https://deploy-preview-18--magenta-churros-99ffc3.netlify.app/), enter the passcode, and send fictional Cantonese text. Check the first approved response and review the Blobs counters and DeepSeek provider usage.
4. The trial closes automatically after seven days. For the emergency stop, set `AI_CHAT_DISABLED=true` and `PRESENTATION_AI_ENABLED=false`, reopen the build guard for the shutdown redeploy, then close it again. Runtime changes apply after the new deploy.

## Open a new live window after approval

The first approval covered two requests and was consumed. Agree the next time window and request cap with the owner before enabling AI. Review direct DeepSeek pricing and key scope. For the two-call smoke test, each call has a 420-token output limit and the approved window lasts ten minutes.

Generate non-secret window configuration locally just before the approved test (this prints no API key):

```sh
node --input-type=module -e 'import {randomUUID} from "node:crypto"; const start=Date.now()+120000; console.log(JSON.stringify({PRESENTATION_QUOTA_WINDOW_ID:randomUUID(),PRESENTATION_QUOTA_START:String(start),PRESENTATION_QUOTA_END:String(start+600000),PRESENTATION_QUOTA_MAX_REQUESTS:"2"},null,2))'
```

1. The command sets the start two minutes in the future to allow for deployment. Run it close to the approved session and use the actual approved start, duration and count. Apply the window values only to the source branch. Set `PRESENTATION_DEPLOY_APPROVED=true`, `PRESENTATION_AI_ENABLED=true` and `AI_CHAT_DISABLED=false`, then rebuild the existing private Preview. Wait for the build and the configured start before sending a message. If the window expires, obtain approval for a fresh window.
2. Check signed-out denial again, sign in as an invited founder, acknowledge adult fictional use and enter the existing demo passcode privately in the app. A passcode alone is not Netlify team-login protection. Invalid-passcode checks must return 401 with zero ledger/provider calls.
3. First fictional message: `我叫阿晴，今日想同你傾下偈，我鍾意橙色。` Check a natural Cantonese Paw Paw reply. Browser network should show only the same-origin `/api/presentation-chat`; no provider key or direct provider request appears in the browser.
4. Second message: `你仲記唔記得我叫咩名，同埋鍾意咩顏色？` Check recall of 阿晴 and 橙色. Inspect the protected Blobs ledger: admissions must be exactly 2, with the same window ID. Record only sanitized status, counts and pass/fail; never raw chats/keys. Invalid provider keys return fixed 502 fallback and still consume a reserved admission; timeout returns fixed 504; upstream 429 returns fixed 503. These failures are already mock-tested and do not justify more real calls automatically.
5. Use a fictional local-crisis test phrase from the existing demo; the browser should display its fixed local support with **no** new API request. Free local companionship must remain usable. Do not intentionally exceed the approved real-call count; the persisted cap has been tested offline.
6. End the session: set branch `PRESENTATION_AI_ENABLED=false`, `AI_CHAT_DISABLED=true` while keeping `PRESENTATION_DEPLOY_APPROVED=true` for the shutdown redeploy. Deliberately redeploy the disabled Preview and confirm deployed POST returns 503; then set `PRESENTATION_DEPLOY_APPROVED=false` to prevent subsequent builds. The fixed quota window also expires automatically; old deploy-permalink hosts are denied by the exact-host check. An env edit alone is not an immediate kill switch until redeployed.

### Direct DeepSeek official verification, 2026-11-28 HKT

- Official [first call](https://api-docs.deepseek.com/en/), [Chat Completions](https://api-docs.deepseek.com/api/create-chat-completion/) and [pricing](https://api-docs.deepseek.com/quick_start/pricing/) confirm the endpoint, `deepseek-flash` alias, V4.1-Flash-1017 version and explicit `thinking: {type: "disabled"}`. Streaming is disabled and output is capped by this app at 420.
- USD per million tokens: input cache hit $0.003 off-peak / $0.006 peak; input cache miss $0.15 / $0.30; output $0.60 / $1.20. Peak is weekdays 09:00–12:00 and 14:00–18:00 HKT, excluding Chinese public holidays; remaining hours are off-peak. No web tools are requested. Prices may change; the attestation must be reviewed before real testing.
- Illustrative stress estimate, not a certified tokenizer bound: 24,000 input tokens + 420 output at peak is USD0.007704, approximately HKD0.061632 at an assumed 8 HKD/USD; two calls about HKD0.123264. The actual context is bounded in **bytes/code points**, not verified provider tokens. HK$1/admission in the ledger is accounting only, not the actual cost or a hard provider cap. Hosting, Blobs, taxes and use of this same key elsewhere are excluded. Check provider balance/usage after testing.
- **Hong Kong account eligibility is UNVERIFIED.** Official [Open Platform terms](https://cdn.deepseek.com/policies/en-US/deepseek-open-platform-terms-of-service.html) permit downstream integrations subject to terms but do not guarantee jurisdictional availability (§1.4). No official jurisdiction list located in this review establishes this particular account's eligibility. Having a key does not prove account entitlement, usable balance, model access or Hong Kong inference/retention geography. Verify in the owner's existing platform account; if still unclear, obtain provider confirmation. No Qwen/Azure research or account operation is needed for code completion.

### Platform references

[Netlify conditional Blobs writes and strong consistency](https://docs.netlify.com/build/data-and-storage/netlify-blobs/), [trusted function deploy context](https://docs.netlify.com/build/functions/api/), [Functions env and scopes](https://docs.netlify.com/build/functions/environment-variables/), [branch-context env values](https://docs.netlify.com/build/environment-variables/overview/), [skip deploy markers](https://docs.netlify.com/deploy/manage-deploys/manage-deploys-overview/), [ignore builds](https://docs.netlify.com/build/configure-builds/ignore-builds/).

## Verification evidence and remaining gates

See `docs/PRESENTATION_DEEPSEEK_TEST_RESULTS.md` for fresh results. Mock request/response tests prove local behavior with fictional transports; they do not prove actual DeepSeek availability, Cantonese quality, live memory recall, platform billing, deployed Blobs consistency or deployed Netlify privacy. Local crisis rules are retained, not clinically certified. No real audience/self-service or youth launch is authorized.

The [Issue #17 acceptance record](https://github.com/Johnny497/MiraclePaw/issues/17#issuecomment-7251172307) documents the matching live test and shutdown. The seven-day staging deployment used `PRESENTATION_AI_ENABLED=false`, `AI_CHAT_DISABLED=true` and `PRESENTATION_DEPLOY_APPROVED=false`. Provider billing, general Hong Kong account eligibility and deployed edge rate-limit behavior remain unverified. Any further live window requires owner approval.
