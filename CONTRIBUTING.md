# Contributing to Bol

Thanks for helping. Bol is a communication tool for families of nonverbal children, so a small change can matter a lot to one child. Please read the rules below before opening a pull request.

## Set up

1. Node 22 (`.nvmrc`). Node 26 broke Amplify's function bundling on Windows during this project.
2. `npm ci`
3. Your own backend: `aws amplifygen3 local run` (Docker; see the README) for Postgres and sign-in, plus `npm run api` for the Bol API.
4. `npm run dev` and open http://localhost:5173. `/demo` works without a backend.

## Checks

CI runs these on every push; run them before you open a pull request:

```bash
npm run lint
npm run typecheck
npm test
```

Also useful: `npm run build`, `npm run test:e2e` (the demo must make no request outside its own origin) and `npx prettier --write <files>`. The `scripts/verify-*.ts` scripts run against a deployed sandbox and create and delete throwaway users.

## Rules that keep Bol safe for children

- **Cards never move.** A child finds a word by where it is. No sorting, no "smart" reordering, no shrinking a grid under a placed card. `BoardGrid.test.tsx` and `grid.test.ts` check this; keep them passing.
- **Every paid AI call has a daily quota** (`adjustQuota` in `functions/bol/src/shared/backend.ts`) and returns a friendly error when it runs out. A new Rekognition, Bedrock or Polly call needs one too.
- **The demo makes no AI or backend calls.** Everything under `public/demo/` is generated once by `scripts/build-demo-assets.ts`.
- **Owner-only data.** Every model uses owner auth, every file sits under `media/{identityId}/`. Run `scripts/verify-isolation.ts` after changing either.
- **Words.** Bol is "a communication tool for families". Don't call it therapy, don't diagnose, don't promise outcomes. The coach note's prompt (`docs/ai-prompts/coach-note.md`) forbids clinical terms; keep it that way.
- **No secrets, account IDs or personal data in the repo.** Use throwaway `@example.com` addresses in tests.

## Pull requests

Keep them small and say how you checked the change (a test, a script, a screenshot on a phone-sized screen). Accessibility counts: tap targets at least 48 px, labels on every button, and it must work with a screen reader.

By contributing you agree that your work is released under the [MIT licence](LICENSE).
