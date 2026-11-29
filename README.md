# LvnChat Studio

React/TypeScript chat-story editor with OpenRouter, Gemini, OpenAI and Groq generation.

## Repository and push destination

Push LvnChat changes to [hqmdtbmw/lvnchat](https://github.com/hqmdtbmw/lvnchat) on branch `main`. The Git remote is `origin` and the GitHub account is `hqmdtbmw`.

```sh
git remote -v
npm test
npm run build
git push origin main
```

For a fresh clone, use `git clone https://github.com/hqmdtbmw/lvnchat.git`. Use Git Credential Manager or GitHub CLI to sign in. Keep keys, local data and build outputs out of commits. Deploying the built app to Firebase is a separate step.

## Run

- `npm install`
- `npm run dev`
- Open AI Settings, enter your own provider key and an available model, then Verify and Save.
- An OpenRouter key defaults to `openrouter/free`. Enter a specific model ID to use a model of your choice.
- `npm run build` creates a production build.

Keys are stored only in the browser when saved through Settings. Generation sends scenario and conversation context directly to the selected provider. No credentials are shipped in the source. For a public deployment, use an authenticated server proxy rather than a shared browser key.

## Generation behavior

Stories, sequels and live replies share one transport and validation pipeline. No API failure silently invokes template dialogue. Without a provider, existing stories and manual editing still work. Ambiguous requests return a clarification. Invalid speakers, POV, quotes, cast counts, duplicate dialogue and malformed state are rejected, with at most one output repair attempt. Normal generation uses one model call.

Prompt constraints, character goals and causal progression guide generation. This improves flexibility but is not a guarantee of semantic correctness. Models can still misinterpret instructions or produce weak prose; review generated stories before publishing.

Memory is a replacement snapshot with transcript fingerprinting. Corrections replace obsolete facts; resolved conflicts are not merged back from prior episodes. Appending a new user turn preserves the last valid snapshot. Editing earlier dialogue invalidates it. Bounded transcript retrieval includes recent dialogue, quoted targets and relevant earlier messages; it does not promise unlimited recall.

Input is limited to 12,000 characters. Explicit requests of 2–60 messages override the length preset. Default ranges are 15–18, 22–28 and 34–44 messages. Output budgets and bounded retries limit cost. Provider-reported usage is saved on the session and shown in Appearance. Usage from malformed responses may be absent; the provider's billing dashboard is authoritative.

Voice notes retain per-message emotions. Spoken text no longer receives stock interjections. If real voice synthesis fails, the app reports it instead of exporting meaningless placeholder audio. Image attachments provide caption context to the dialogue model.

Use the paperclip in Preview or **Add an image** in a message’s options to upload or generate a picture. The image dialog supports a style, framing, optional nearby dialogue, a sender, and a caption. An explicit photo beat can produce one suggested image description in story generation. The text model suggestion never calls an image provider. Generation and attaching each require a separate action. Pollinations uses the browser user’s credits and key. Gemini Nano Banana 2 Lite requires billed API access.

## Cast artwork

The cast picker includes 93 brands from the supplied OmniBrand catalog. Each bundled image records its source and refresh date. Opening a brand checks for updated artwork after 30 days and falls back to the bundled image when its sources are unavailable. Run `node scripts/refresh-brand-assets.mjs` to refresh the bundled files using curl. The picker also searches online icons and Wikimedia Commons photos. Commons results link to their source and license.

## Video export

The export dialog previews selected frames using the same renderer as the video. Export encodes the timeline at the selected frame rate and mixes message sounds and voice notes on that timeline. Review the encoded file in the app before downloading it. The app selects MP4 or WebM based on the browser's available encoders.

## Tests

- `npm test`: deterministic regression suite using controlled provider responses; no paid API calls.
- `npm run test:live`: 32 diverse scenario evaluations, plus correction, emotion and sequel follow-ups. Requires a locally configured `OPENROUTER_API_KEY`, `GEMINI_API_KEY`, `OPENAI_API_KEY` or `GROQ_API_KEY` environment variable. Optional `AI_MODEL` selects a model; `EVAL_CASE` runs one scenario ID.
- `npm run lint`: static checks.

Live results are written to `test-results/live-evaluation.json`, including complete output for human semantic review. A contract pass only confirms measurable structural conditions; it is not a story-quality score. Provider failures are recorded explicitly. Tests cannot cover every possible natural-language request.

Scenarios cover cross-universe characters, personified brands, platform-vs-character distinctions, Christmas context, incomplete requests, negations, conflicting formats, multilingual text, emotional changes, arithmetic, corrections, quoted prompt injection, cast roles and fictional knowledge boundaries.

## Availability recovery

For Gemini HTTP 404 or persistent HTTP 503, the app discovers provider-advertised stable text Flash models and tries at most two alternatives. It does not switch providers, bypass quota/authentication errors, or turn refusals into new requests. The actual model is recorded with the output. Long Retry-After instructions are surfaced instead of being shortened. Discovery is time-bounded and cancellable. Model failover improves availability but cannot overcome a provider-wide outage.

## Publishing episodes

The Firebase deployment uses project `lvnchat-studio` on Spark. Build with `npm run build`, then deploy with `firebase deploy --only auth,firestore,hosting --project lvnchat-studio`. Hosting serves the Studio and player routes. Firestore stores immutable episode versions and basic usage. Email/password accounts control publishing and anonymous Authentication supports opted-in visitors. Browser drafts and media remain local until shared; cloud release versions include up to 4 MB of manifest and media. Firebase Cloud Storage requires Blaze billing.

In **Episode Studio → Release**, sign in with a verified email, create a private review version, and publish the selected version when ready. Anyone with the private URL can review that version. Public releases record route events for viewers who enable basic usage on the Privacy page. Private review and downloaded HTML omit analytics, and typed replies remain in the viewer’s browser.

The Firebase project owner was enrolled for `/admin`. On first use, open `/account`, choose Reset password for the Firebase owner email, and sign in after setting the password. Additional verified accounts need a document at `platformAdmins/{uid}` created by a Firebase project administrator. The dashboard shows counts of opted-in visitor IDs and release activity. On a custom Hosting domain, build with `VITE_LVNCHAT_CLOUD=firebase`.

For the local or self-hosted alternative, run `npm run build` and then `npm run serve` using Node 22.12 or newer. The SQLite release server binds to `127.0.0.1:4173` by default. To host it yourself, configure `HOST`, `PORT`, `LVNCHAT_DATA_DIR`, HTTPS, and a `LVNCHAT_CREATE_KEY`. Persist and back up the SQLite data directory.
