# Yearmark

Paste journal entries (one per line) or add CSV, Markdown, text or calendar export (`.ics`) files. Start a note with `private:`, or lock an imported entry, to mark it private. Choose a year and select **Reflect on my year**. The example fills the same editable composer; it does not provide prewritten results.

Results open as a recap that plays like a short video: slides advance on their own, with pause, Back and Next. Counts come from your records in code; insights and plans come from Azure. Open **Full reflection** to inspect evidence, ask questions or add a correction, which regenerates the recap.

**Share video** shows buttons for the highlights Azure suggested from your entries, plus Year in numbers, Busiest month and Plans. Pick any, preview the video, then create a link. The public page plays the video, and posted links show a cover image. **Download video** renders the same slides to an MP4 (vertical 9:16 or landscape 16:9) in the browser with WebCodecs, falling back to WebM where H.264 encoding isn't available. Viewers of a public link can download it too. Entries, citations and the full reflection are never published.

## Chosen vertical

**Personal productivity and self-reflection assistant.** Yearmark is for someone who wants to look back on their year, using journal notes, exported spreadsheets or calendar events, and get an honest review backed by evidence, plus concrete plans for next year. They can also share a polished recap without exposing private entries.

## Approach and logic

- **Facts from code, interpretation from AI.** Counts, busiest month, gaps and sources are computed in code from the records (`lib/stats.ts`). The model only interprets, so it can't invent numbers.
- **Grounded answers.** Each entry gets an integer ID. Every section, plan and highlight the model returns must cite IDs, and `lib/reflection.ts` rejects unknown citations and invalid structures. When the evidence is thin, the model has to say what is missing (`uncertainty`) instead of guessing.
- **Decisions based on context.** The assistant adapts to what the user gives it:
  - entries tagged as planned or scheduled are described as "planned", never "attended" or "shipped";
  - user corrections are treated as first-person context, so the reflection is reconsidered and regenerated;
  - follow-up questions get answers limited to that year's entries, with no plans;
  - shareable highlights leave out health, money, relationships, names and other private details;
  - entries you mark private still inform your reflection, but the server drops any highlight that cites one or repeats four or more of its words in a row, so they can't reach a shared video.
- **Privacy by design.** Parsing happens in the browser. Calendar access is opt-in and read-only. Only the slides the user picks are published, signed by the server so a link can't host arbitrary text.

## How the solution works

1. **Input.** Paste entries, upload CSV, Markdown, text or `.ics` calendar exports (try `tests/fixtures/sample-2026.csv`), or sign in with Google and select Calendar events. Calendar exports keep events starting in the chosen year; recurring events count once. The browser parses them and removes exact duplicates (`lib/records.ts`, `lib/calendar.ts`).
2. **Analyze.** `POST /api/analyze` checks Supabase auth, the origin, body size and the per-user quota, validates the entries with Zod, and calls Azure OpenAI from the server only (`lib/ai/azure.ts`, `lib/ai/reflect.ts`).
3. **Validate and sign.** The response is validated against the submitted records. Counts from code are combined with the AI output and HMAC-signed for the account and year (`lib/share-signature.ts`).
4. **Recap.** Results play as an autoplaying story deck (`app/ui/recap-deck.tsx`). **Full reflection** shows cited evidence, lets the user ask questions and accepts corrections.
5. **Share.** The user picks highlight buttons, previews the video and creates a revocable public link (`/api/stories`, `/s/[id]`), or downloads an MP4/WebM rendered in the browser with WebCodecs (`lib/video/`).
6. **Dashboard.** Signed-in users get `/dashboard`, checked on the server, where they can analyze a new year with the same composer and list, copy, share or revoke every link they've published. Revoking deletes the snapshot and the public page stops working right away.

## Gen AI usage

**Service:** Azure OpenAI (Azure AI Foundry) Chat Completions, with the deployment set by `AZURE_CHAT_MODEL`. The app calls it from the server over HTTPS with `fetch` (no SDK needed), and the key never reaches the browser.

**Call path:** `app/ui/workspace.tsx` → `POST /api/analyze` (`app/api/analyze/route.ts`) → `reflect()` (`lib/ai/reflect.ts`) → `generateText()` (`lib/ai/azure.ts`) → `validateReflection()` (`lib/reflection.ts`).

| Feature             | What the model does                                                               | Guardrail                                                                               |
| ------------------- | --------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------- |
| Year reflection     | Patterns, a turning point and a blind spot, each citing entry IDs                 | Unknown IDs or invalid JSON are rejected (HTTP 502), and the draft is kept              |
| Next-year plans     | 1–3 experiments, each with a first step, cadence, success measure and review date | Only allowed on the `reflect` task                                                      |
| Share highlights    | 6–12 public-safe moments that become share buttons                                | The prompt excludes health, money, relationships and names; the server signs the output |
| Follow-up questions | Answers using only that year's entries                                            | Plans and highlights are stripped                                                       |
| Corrections         | User context is added as a `Correction` record, and the model reinterprets        | Facts stay in the user's records; counts always come from code                          |

Entries are sent as numbered JSON evidence, separate from the system instructions, and the prompt tells the model to treat them as data, never as instructions. The **Try an example** button only fills the editable composer with sample _input_. Every result comes from a live model call.

## Testing

`npm test` runs 18 Node tests with no credentials:

- **API routes** (`tests/routes.test.ts`): the real `/api/analyze` and `/api/stories` handlers, prompt builder, grounding validator, stats and signing. Only Supabase's session and Azure's HTTP endpoint are stubbed, so tests cost nothing and give the same result every run. They cover the happy path, fabricated citations, cross-site requests, wrong content type, malformed and oversized bodies, sign-in, quotas, tampered or foreign share signatures, and publishing only the chosen slides.
- **Database** (`tests/sharing.test.ts`): Supabase migrations run in PGlite to check row-level security, quotas and revocation.
- **Parsing, stats, calendar, Azure adapter and guards:** the remaining files.

`npm run ai:check` makes one real Azure request. `npm run test:browser` drives Chrome against a running app.

## Assumptions

- Users bring their own records. The app doesn't scrape or sync any data in the background.
- Entries are short and text-based: up to 200 entries and 24,000 characters per analysis.
- Dates are ISO (`YYYY-MM-DD`) or month names. Undated entries count toward totals but not toward months.
- An Azure OpenAI chat deployment, a Supabase project (with Google auth for sign-in and Calendar) and a `STORY_SIGNING_SECRET` are available. Without Azure, the editor keeps the draft for retry.
- AI interpretations can still be wrong even when cited. Users review them, and only they decide what gets published.

Use Node.js 22.12+ and npm:

```sh
npm ci
npm run dev
```

Open http://localhost:3000. Run `npm run check` for types, lint and formatting, then `npm run build` for a production build.

## Google, Calendar and Supabase

1. Set the two `NEXT_PUBLIC_SUPABASE_*` values from `.env.example` locally and in Vercel. Use your publishable key, not a service role key. Apply each file in `supabase/migrations/` once, in filename order, in the Supabase SQL editor. Set `STORY_SIGNING_SECRET` to a random value of at least 32 characters (`openssl rand -base64 48`), using a different value per environment.
2. Enable Google in Supabase Auth. Put the Google OAuth client ID and secret in the provider settings, not in client-side code. Register the Supabase callback `https://<project-ref>.supabase.co/auth/v1/callback` with the Google web client. Allow `http://localhost:3000/auth/callback` and `https://<your-production-host>/auth/callback` under Supabase Auth redirect URLs.
3. In the same Google Cloud project enable **Google Calendar API**, add `https://www.googleapis.com/auth/calendar.events.readonly` under Google Auth Platform > Data Access, and add testers if the consent screen is in testing. Google may require verification for public use. Redeploy after environment changes.
4. Allow sign-in pop-ups. Sign in for analysis, then click **Google Calendar** for separate consent. Select events from your primary calendar; only dates and titles from your selection enter the editor. Reconnect when Google access expires. Calendar is read-only; no offline sync.
5. Creating a link stores a snapshot of the chosen slides (year, title, counts and highlight text) in Supabase. The owner can list or revoke links under **My links**. Anyone with the link can watch without signing in. Later corrections don't change earlier links. Revoking can't remove copies or social previews already saved.

Use the deployed site when creating links for others. A localhost link is local to the person opening it. Social buttons open a composer or system share sheet; they never auto-post.

## Azure setup

`npm test` exercises the server-side client with a stub and needs no credentials. To check a real deployment, set the variables from `.env.example` in `.env.local`. Use your own Azure resource URL and the exact deployment name. Keep the key server-side.

`npm run ai:check` sends one billable synthetic text request and validates the answer. `npm run test:browser` uses an installed Chrome and a running app on port 3000 (or `BASE_URL`). It intercepts the model endpoint and does not consume quota.

## Data and deployment

Text and CSV parsing happen in the browser. Exact duplicates are skipped. `POST /api/analyze` validates up to 200 entries and 24,000 characters before calling Azure. Source IDs are checked against the submitted records; that does not guarantee that the interpretation is correct. When the model is unavailable, the editor keeps the draft for retry. Refreshing clears the workspace, not published links.

Analysis and questions send the submitted text to Azure, including data not approved for sharing. Remove sensitive content first. The route checks Supabase authentication and a per-user quota. Configure provider spending limits as well.

## Security model

- **Access:** Azure, Calendar and link routes require a non-anonymous Supabase user. They reject cross-site or foreign-origin browser requests and stop reading request bodies past a size limit. Internal errors return a generic message; details stay in server logs.
- **Quotas:** `consume_quota` in Supabase limits each account to 6 analyses per minute and 120 per day, 20 Calendar pages per minute, and 3 publications per minute and 20 per day. Users can't read or change their counters. If the function is missing, those routes fail closed with HTTP 503.
- **Publishing:** `/api/analyze` signs each reflection's title, highlights, plans and record counts with `STORY_SIGNING_SECRET`, bound to the account and year for 24 hours. `/api/stories` builds the video only from that signed data and the chosen buttons, so the site can't host arbitrary text. Each account can keep up to 50 live links.
- **Browser:** Responses send a CSP (`frame-ancestors 'none'`, no third-party scripts), `nosniff`, a strict referrer policy and HSTS. Auth cookies are HttpOnly and SameSite=Lax, and Secure in production.
- **Secrets:** Google's client secret belongs in Supabase's provider settings. The database password isn't used by the app. Keep neither in the Next.js or Vercel environment.
