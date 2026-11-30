# Putting Daymark live on Vercel

The live site stores everything in your own Supabase project (database + private file storage),
and only your Google account can sign in. The local app on your PC keeps working as a backup copy.

Secrets live in `.env.cloud` in the project folder. It is git-ignored: never commit or share it.

## 1. Supabase (database and files) — about 5 minutes

1. Go to [supabase.com](https://supabase.com) → **Start your project** → sign in with GitHub.
2. **New project**: name `daymark`, choose a region close to you (e.g. *Central EU (Frankfurt)*), set a database password (Supabase's own; Daymark never needs it). Free plan.
3. When it's ready: **SQL Editor** → **New query** → paste all of [`supabase/schema.sql`](supabase/schema.sql) → **Run**. You should see "Success. No rows returned".
4. **Project Settings → API Keys**:
   - copy the **Project URL** (`https://xxxx.supabase.co`) into `SUPABASE_URL` in `.env.cloud`
   - copy the **secret** key (`sb_secret_…`, or the legacy **service_role** key) into `SUPABASE_SERVICE_ROLE_KEY`

   The secret key bypasses all security rules: it only ever goes in `.env.cloud` and Vercel, never in the browser.

## 2. Copy your PC's data to Supabase

```powershell
cd "C:\Users\asus zenbook\life-os"
node scripts/migrate-to-cloud.mjs
```

It uploads `data/uploads` (images, recordings, resumes) and `data/daymark.json`, then reads everything back and
checks the counts match. It never changes your local files. If the live site already has data it stops; use `--force`
to overwrite the live copy with this PC's copy.

## 3. Vercel (the website) — about 5 minutes

1. Go to [vercel.com](https://vercel.com) → sign up with **GitHub** (Hobby plan is free).
2. **Add New → Project** → import **arsemadd/daymark** (allow Vercel to see the repo if asked).
3. Framework is detected as **Next.js**; leave the build settings alone.
4. Open **Environment Variables**, and paste the whole contents of `.env.cloud` into the first box (Vercel splits it into variables).
   `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET` can stay empty for now.
5. **Deploy**. Note your address, e.g. `https://daymark-abc123.vercel.app` (Project → **Domains**).

## 4. Google sign-in (Google Cloud Console)

Your current OAuth client is a *Desktop app*, which only works on your PC. The live site needs a *Web application* client.

1. [console.cloud.google.com/apis/credentials](https://console.cloud.google.com/apis/credentials) → same project as before.
2. **Create credentials → OAuth client ID → Web application**, name `Daymark live`.
3. **Authorized redirect URIs** — add both (with your real address):
   - `https://YOUR-ADDRESS.vercel.app/api/auth/callback`
   - `https://YOUR-ADDRESS.vercel.app/api/google/callback`
4. Copy the client ID and secret into `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` in Vercel → Settings → Environment Variables (and in `.env.cloud`).
5. **Google Auth Platform → Audience**: while the app is in *Testing*, Google expires Gmail access every 7 days.
   Click **Publish app** so it stays connected. It stays private: you'll see an "unverified app" notice when you sign in — choose *Advanced → Go to Daymark*.
6. Make sure **Gmail API** and **Google Calendar API** are enabled (APIs & Services → Library).
7. Vercel → **Deployments** → ⋯ on the latest → **Redeploy** so the new variables take effect.

## 5. First visit

1. Open your Vercel address — you'll see the Daymark sign-in page (product snapshots on the right). Sign in with Google (only `DAYMARK_ALLOWED_EMAIL` is allowed in).
2. **Settings → Google → Connect Google account** to turn on Gmail and Calendar sync for the live site.
3. **Chrome extension**: reload it in `chrome://extensions`, then in its popup set *Daymark address* to your Vercel
   address and *Access token* to `DAYMARK_EXTENSION_TOKEN` from `.env.cloud`.

## What's different on the live site

- **Reminders** pop up as browser notifications while a Daymark tab is open (allow notifications when asked).
  The Windows pop-ups for when Daymark is closed only exist in the local app.
- **Gmail and Calendar** sync every 15 minutes while a tab is open, plus once a day in the background (Vercel's free plan allows one scheduled job a day).
- **Supabase free projects pause after a week with no visits.** Opening Daymark regularly keeps it awake; if it pauses, click *Restore* in the Supabase dashboard — nothing is lost.
- **Uploads** over 4 MB (videos, large photos) go straight to Supabase storage. Documents must be under 4 MB on the live site.
- **Backups**: Settings → Export JSON downloads everything. Supabase also keeps daily backups on paid plans only, so export now and then.
