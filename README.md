# Yearmark

Paste journal entries (one per line) or add CSV, Markdown and text files. Choose a year and select **Reflect on my year**. The example fills the same editable composer; it does not provide prewritten results.

Results open as a recap that plays like a short video: slides advance on their own, with pause, Back and Next. Counts come from your records in code; insights and plans come from Azure. Open **Full reflection** to inspect evidence, ask questions or add a correction, which regenerates the recap.

**Share video** shows buttons for the highlights Azure suggested from your entries, plus Year in numbers, Busiest month and Plans. Pick any, preview the video, then create a link. The public page plays the video, and posted links show a cover image. **Download video** renders the same slides to an MP4 (vertical 9:16 or landscape 16:9) in the browser with WebCodecs, falling back to WebM where H.264 encoding isn't available. Viewers of a public link can download it too. Entries, citations and the full reflection are never published.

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
