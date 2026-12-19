# Yearmark

Paste journal entries (one per line) or add CSV, Markdown and text files. Choose a year and select **Reflect on my year**. The example fills the same editable composer; it does not provide prewritten results.

Open evidence references to inspect the original records. Ask a question, add a correction to regenerate the reflection and next-year experiments, or select approved entries to draft a downloadable story. Changing the selection clears the draft. Only selected entries are sent to the story generator.

Use Node.js 22.12+ and npm:

```sh
npm ci
npm run dev
```

Open http://localhost:3000. Run `npm run check` for types, lint and formatting, then `npm run build` for a production build.

## Azure setup

`npm test` exercises the server-side client with a stub and needs no credentials. To check a real deployment, set the variables from `.env.example` in `.env.local`. Use your own Azure resource URL and the exact deployment name. Keep the key server-side.

`npm run ai:check` sends one billable synthetic text request and validates the answer. `npm run test:browser` uses an installed Chrome and a running app on port 3000 (or `BASE_URL`). It intercepts the model endpoint and does not consume quota.

## Data and deployment

Text and CSV parsing happen in the browser. Exact duplicates are skipped. `POST /api/analyze` validates up to 200 entries and 24,000 characters before calling Azure. Source IDs are checked against the submitted records; that does not guarantee that the interpretation is correct. When the model is unavailable, the editor keeps the draft for retry. No database is used. Refreshing clears the workspace.

Analysis and questions send the submitted text to Azure, including data not approved for sharing. Remove sensitive content first. The route has no authentication and uses only a per-instance burst limit. Configure provider quotas and deployment access controls before public use.
