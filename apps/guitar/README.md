# Guitar

Jean's guitar practice app: Nashville-number drills, a coach that finds weak spots, songs from the set manager, and offline practice. It runs as its own Next.js app and signs in with a set manager account.

## Run it

```bash
npm run dev:guitar   # http://localhost:3002
npm run test --workspace=guitar
```

The backend must be running for sign-in and sync (`npm run dev:backend`). Practice works offline without it.

## Environment

| Variable | Value |
|---|---|
| `NEXT_PUBLIC_API_URL` | Backend URL, e.g. `https://sab-music.up.railway.app` |
| `JWT_SECRET` | Same value as the backend's |
| `NEXTAUTH_SECRET` | Random value for this app's sessions |
| `NEXTAUTH_URL` | This app's address, e.g. `https://guitar.sab-worship.com` |

## Deploy

Vercel project `wsm-guitar`, root directory `apps/guitar`, production branch `main`. The set manager redirects `/guitar` to `GUITAR_APP_URL`.
