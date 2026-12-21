# Architecture

Amplify Gen 2 app: React + Vite frontend in `src/`, TypeScript backend in `amplify/`.

## Step 1

- Auth: Cognito email login, groups `parents` and `therapists`. A post-confirmation Lambda adds every new user to `parents`.
- Hosting: Amplify Hosting, `amplify.yml` runs `ampx pipeline-deploy` then `vite build`.

Scene-to-board flow, offline sync and weekly report are documented as they are built.
