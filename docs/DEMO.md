# Counterfile release and demo

## Run local analysis

Run `pnpm install --frozen-lockfile` and `pnpm dev`. The one-click samples use local rules by default. For a production-like run use `pnpm build` and `pnpm start`.

## Enable Claude

Copy `.env.example` to `.env.local` for local development. In Vercel configure the same variables under Project Settings → Environment Variables. Set `ANTHROPIC_API_KEY` in the environment settings. Use `claude-haiku-5-5` for `ANTHROPIC_EXTRACT_MODEL` and `claude-sonnet-5-5` for `ANTHROPIC_DRAFT_MODEL`. Restart the local server or deploy again after adding the variables.

Set `COUNTERFILE_REVIEW_SECRET` to a random 32-byte secret in each deployment environment. Both review routes need the same value across serverless instances. Generate one with `node -p "require('node:crypto').randomBytes(32).toString('hex')"`.

An optional `HEALTH_PROBE_TOKEN` enables `POST /api/health` with a bearer token. It checks the extraction model with a fixed input. Public GET requests make no provider calls. Live analysis has per-instance hourly limits and bounded token and request budgets. Configure a dedicated provider key and a provider spend cap before enabling it publicly.

Select **Live AI** and run the authorization case. Confirm the live label, tool trace, deadline and draft citations. Try the expired case. With provider variables in the shell, `pnpm eval --live` exercises the live path.

## Publish

1. Push the repository to public GitHub and verify that a signed-out reader can open its README.
2. Import the repository into Vercel. Select Next.js, Node.js 24 and the repository root. Use `pnpm install --frozen-lockfile` and `pnpm build`. Set the review secret. Leave model variables empty for the local-rules demo or add them after checking provider access.
3. Open the production URL in a signed-out browser. Run the authorization case, inspect a citation, verify a revision and confirm review to enable copy and print. Check the expired case and a narrow mobile screen.
4. Upload the demo MP4 and check its share link while signed out. Add the repository, video and optional deployment and deck links to the Homingo dashboard.

The target is December 4, 2026. The submission window closes December 6 at 11:59 p.m. IST. [Organizer FAQ](https://hackathon.homingo.co.in/faq)

## Live walkthrough

- Open the casebook and explain the work that waits for an appeals specialist.
- Run the authorization sample. Show the code, deadline and outstanding authorization record.
- Open the letter, inspect R01 and point out the attachment placeholder.
- Confirm review to unlock copying and printing.
- Run the expired case and explain the deadline decision.
- Show the evaluation. Identify the synthetic data, held-out cases and human study still to run.
