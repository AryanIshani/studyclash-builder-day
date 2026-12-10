# StudyClash

An invite-only, one-question study duel built for Supabase Builder Day Toronto. The Cell Biology round uses fictional demo notes and a hand-written question.

## Run locally

1. In the supplied Supabase project, go to **Authentication → Sign In / Providers**, enable **Allow anonymous sign-ins**, and save.
2. Paste the [StudyClash demo migration](supabase/migrations/20261210223200_studyclash_demo.sql) into **SQL Editor → New query** and run it once.
3. Copy `.env.example` to `.env.local`. Set `VITE_SUPABASE_URL` to the project URL and `VITE_SUPABASE_PUBLISHABLE_KEY` to the project's `sb_publishable_…` key. You can find that key in the Supabase project's **Connect** dialog or **Settings → API Keys**.
4. With Node.js 24, run `npm ci` and `npm run dev`. Run `npm run build` for a production build.

Use separate browser profiles or one normal window and one incognito window. Create a room in the first, join with its code in the second, then lock one answer in each. Both screens reveal the same score and correction after the second answer.

## Vercel from GitHub

Import `AryanIshani/studyclash-builder-day` with the **Vite** preset and `main` as the production branch. Set the two `VITE_SUPABASE_…` variables for the deployment environment before building. Vite embeds them at build time. After editing them, redeploy and open the resulting URL in a signed-out browser.
