# PromptWars main challenge

Fresh Next.js App Router workspace with strict TypeScript. The current home page is a development preview, not a completed challenge submission.

Use Node.js 22.12+ and npm:

```sh
npm ci
npm run dev
```

Open http://localhost:3000. Run `npm run check` for types, lint and formatting, then `npm run build` for a production build.

## Azure setup

`npm test` exercises the server-side client with a stub and needs no credentials. To check a real deployment, set the variables from `.env.example` in `.env.local`. Use your own Azure resource URL and the exact deployment name. Keep the key server-side.

`npm run ai:check` sends one billable synthetic text request and validates the answer. The preview page makes no AI calls.
