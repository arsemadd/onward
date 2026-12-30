# Onward

**Make room for what matters.** A private, single-user, PC-first personal operating system. It plans your day around goals and commitments, tracks focus and activity, and tells you how you're doing — with as little manual data entry as possible.

## Run it

**Install once (Windows):**

```powershell
powershell -ExecutionPolicy Bypass -File scripts\install-windows.ps1
```

This creates an **Onward** shortcut on your Desktop and starts Onward automatically when you sign in to Windows. Onward runs its server quietly in the background and opens in its own app window (Chrome or Edge `--app` mode). It rebuilds itself when the code has changed. Server output goes to `data\server.log`.

- Open it any time: Desktop shortcut, or `start_onward.bat`.
- Remove the shortcuts: `scripts\install-windows.ps1 -Uninstall`.

**Developer mode:**

```bash
npm install
npm run dev        # http://127.0.0.1:8787 with hot reload
```

The server binds to `127.0.0.1` only, so nothing is reachable from your network.

## Connect Gmail and Google Calendar

Onward uses your own Google OAuth client, so your data goes straight from Google to this PC.

1. In [Google Cloud Console → Credentials](https://console.cloud.google.com/apis/credentials), create a project.
2. Enable the **Gmail API** and **Google Calendar API**.
3. OAuth consent screen: **External**, then add your Gmail address as a **test user**.
4. Create credentials → **OAuth client ID** → **Desktop app**.
5. In Onward → **Settings → Gmail & Google Calendar**, paste the client ID and secret, then click **Connect Google account**.

Scopes are read-only (`gmail.readonly`, `calendar.readonly`). Every 15 minutes Onward:

- Searches Gmail for application confirmations, interview invites, rejections and offers, and updates the career pipeline. It keeps only the sender and subject of emails it acts on, never message bodies.
- Syncs your primary calendar from 7 days back to 30 days ahead.

Tokens are encrypted with AES-256-GCM in `data/google.json`, using a key in `data/.secret`; both are git-ignored. **Disconnect** revokes access at Google and deletes the tokens. You can also set `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET` in `.env.local` instead of using Settings.

## Install the Chrome extension

1. Open `chrome://extensions`, enable **Developer mode**.
2. **Load unpacked** → choose the `extension/` folder.
3. Pin **Onward**. The popup lets you pause tracking, exclude sites, and capture the current page as a **Job**, **Course** or **Task**.

**What it records:** the domain and page title (titles can be turned off in Settings), plus start and end times of the active tab. It records only while Chrome is focused and you're not idle.

**What it never records:** page contents or incognito tabs.

Activity is queued if Onward isn't running and syncs every minute.

## Using it

- **Today** is home. A calm hero shows what's next, then a mini calendar, an add-task bar, the focus timer, your top 3 priorities, routines, and anything that needs attention.
- **Quick capture:** press `Ctrl K` anywhere, or tap the floating + on small screens. Type naturally, for example:
  - `Fix resume tomorrow 30m !`
  - `Interview with Globex fri 10am`
  - `gym 45m`
  - `slept 7h`
  - a LinkedIn or Coursera link

  Onward works out whether it's a task, event, job, course or life log. You can override its guess.
- **Focus Mode** runs full screen on a dark background. Keyboard: `Space` pauses, `D` logs a distraction, `Esc` steps out while the timer keeps running. When a session ends, Onward asks what you accomplished.
- **Dark mode:** use the moon in the top bar, or Settings. Onward follows your system until you choose.

| Page | What it does |
| --- | --- |
| Today | Primary landing page — what matters today, nothing more |
| Plan | Day/week planner with load bars, overdue + backlog, routines |
| Goals | Vision → annual → monthly → daily actions, with "behind pace" detection |
| Focus | Session setup, weekly stats, history; launches Focus Mode |
| Career | Pipeline with status pills, stage stepper, follow-up/staleness signals, Gmail detections, response funnel |
| Finance | Log project hours, apply a rate, see earnings, and print a monthly invoice |
| Learning | Courses with status, applied-skill health (Applying well / Building / Consuming only), stalled flags |
| Life | Spiritual, health and relationship routines and logs |
| Review | Daily assessment and Sunday weekly review |
| Insights | This week vs the same days last week: time trends, task and goal progress, daily focus, balance, five dimensions, browser time, patterns |
| Assistant | Answers questions from your data; uses an LLM if configured |

## Design system

All UI is built from `src/components/ui.tsx`: `Card`, `Button`, `IconButton`, `Input`, `Select`, `Chip`, `Segmented`, `Badge`, `StatusPill`, `Delta`, `Progress`, `Ring`, `Stat`, `PageHeader`.

Colours are semantic tokens defined in `src/app/globals.css`: `bg`, `surface`, `ink`, `muted`, `accent`, `mint`, `warm`, success/warn/danger/info. Each token has light and dark values. Don't use raw Tailwind palette colours in pages.

## Optional: AI model

Create `.env.local`:

```
AI_API_KEY=sk-...
AI_MODEL=gpt-4.1-mini
AI_BASE_URL=https://api.openai.com/v1
```

Without a key, the assistant uses the built-in rule engine. With a key, the model receives only aggregates, goal/task titles and computed insights. It never receives page titles, notes or emails.

## Data

Everything is stored in `data/daymark.json`, which is git-ignored. An existing `data/life-os.json` is picked up automatically.

Export, import and reset are in **Settings**. All reads and writes go through `src/lib/server/store.ts`.

## Architecture

```
src/lib/engine.ts         priorities, notifications, goal progress, patterns, assessments, five dimensions
src/lib/compare.ts        week-to-date vs same days last week
src/lib/capture.ts        natural-language quick-capture parser
src/lib/assistant.ts      intent routing + grounded answers, LLM context builder
src/lib/classify.ts       domain categories, job page/email parsing
src/lib/server/store.ts   JSON store (serialised writes, atomic rename)
src/lib/server/google.ts  OAuth (PKCE), encrypted tokens, Gmail + Calendar sync
src/instrumentation.ts    15-minute background Google sync
src/app/api/*             db, items, settings, activity, capture, assistant, google
extension/                Manifest V3 tracker + capture popup
scripts/onward.ps1       background launcher; install-windows.ps1 creates shortcuts
scripts/engine-check.ts   smoke test: npx tsx scripts/engine-check.ts
```
