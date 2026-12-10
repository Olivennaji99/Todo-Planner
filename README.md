# SkyPlan — Monthly → Weekly → Daily planner

A Next.js + Tailwind CSS planner with time-blocked 24-hour days, reminders, break alerts and alarms.

## Features
- **Month**: list what you want to achieve this month (monthly goals), with progress.
- **Weekly targets**: break each goal into targets for each week of the month.
- **Day**: a 24-hour timeline. Tap any time slot to plan it. Each plan has a start, a finish, a write-up,
  optional focus/break cycles (25/5, 50/10, 90/15 or custom), a reminder and an alarm.
- **Repeat**: only this day, every day of the week, or specific days. You can also keep it repeating every week.
  - Tap the **repeat write-up chip** on any plan to change the days or rewrite the text.
  - Tap a repeated plan's **write-up** to edit it for *only that day* or *all repeated days*.
  - Week view → **Repeat** on any day copies that whole day's plan to the other days you choose.
- **Notifications & alarms**: alerts at the reminder, the start, every break, back-to-focus and the finish.
  The alarm keeps ringing until you tap Stop.
- **Calendar export (.ics)**: Week → Calendar puts your plans, with alarms, on your phone or Google calendar.
  Those alarms ring even when the browser is closed.
- **Open / close any list**: tap the arrow (or the heading) to fold away a goal's weeks, a single week, the weekly
  targets, any day of the week, the day's timeline, plans list, or one plan's details. *Collapse all / Expand all*
  buttons fold a whole group, and SkyPlan remembers what you closed.
- **Works on any screen size**: phones get an app-style tab bar at the bottom and a floating **+** to add plans;
  tablets and computers get the tabs in the top bar.
- **Night mode**: tap the moon / sun at the top (or Settings → Appearance). It remembers your choice and starts in
  night mode if your phone is set to dark.
- **Choose your alarm**: Settings → *Alarm sound* and *Alert sound* list 9 built-in sounds, each with a ▶ preview.
  **Add a song from my phone** opens your phone's music / files so you can use any song or ringtone. Each plan can
  also have its own alarm tone (in the plan editor, under *Ring until I stop it*).
  Your songs are stored on the device you added them on (in the browser's IndexedDB).
- **Accounts (optional)**: **Create account / Log in** with email & password to save plans and progress to your
  account and see the same planner on your phone, laptop or any device (changes show up within about 20 seconds,
  or as soon as you switch back to the app). Settings → Your account has Log out, Change password and Delete
  account. Without an account, everything still works and saves in the browser.
- **Open / close any list**: tap the arrow (or the heading) to fold away a goal's weeks, a single week, the weekly
  targets, any day of the week, the day's timeline, plans list, or one plan's details. *Collapse all / Expand all*
  buttons fold a whole group, and SkyPlan remembers what you closed.
- **Works on any screen size**: phones get an app-style tab bar at the bottom and a floating **+** to add plans;
  tablets and computers get the tabs in the top bar.
- **Night mode**: tap the moon / sun at the top (or Settings → Appearance). It remembers your choice and starts in
  night mode if your phone is set to dark.
- **Choose your alarm**: Settings → *Alarm sound* and *Alert sound* list 9 built-in sounds, each with a ▶ preview.
  **Add a song from my phone** opens your phone's music / files so you can use any song or ringtone. Each plan can
  also have its own alarm tone (in the plan editor, under *Ring until I stop it*).
  Your songs are stored on the device you added them on (in the browser's IndexedDB).
- **Accounts (optional)**: log in with **Google** or **email & password** (with "Forgot password?") to save your
  plans and progress to your account and see the same planner on your phone, laptop or any device, updating live.
  Without an account, everything still works and saves in the browser.
- **Open / close any list**: tap the arrow (or the heading) to fold away a goal's weeks, a single week, the weekly
  targets, any day of the week, the day's timeline, plans list, or one plan's details. *Collapse all / Expand all*
  buttons fold a whole group, and SkyPlan remembers what you closed.
- **Works on any screen size**: phones get an app-style tab bar at the bottom and a floating **+** to add plans;
  tablets and computers get the tabs in the top bar.
- **Night mode**: tap the moon / sun at the top (or Settings → Appearance). It remembers your choice and starts in
  night mode if your phone is set to dark.
- **Choose your alarm**: Settings → *Alarm sound* and *Alert sound* list 9 built-in sounds, each with a ▶ preview.
  **Add a song from my phone** opens your phone's music / files so you can use any song or ringtone. Each plan can
  also have its own alarm tone (in the plan editor, under *Ring until I stop it*).
  Your songs are stored on the device you added them on (in the browser's IndexedDB).
- **Install it as an app** (PWA) on any device: the **Install** button at the top installs it in one tap where the
  browser allows (Chrome, Edge, Opera, Brave, Samsung Internet), and otherwise shows the steps for that exact browser —
  Android (Chrome, Samsung Internet, Firefox), iPhone/iPad (Safari, Chrome, Edge), Mac (Safari → Add to Dock),
  Windows/Linux/Chromebook (Chrome, Edge). Settings → *Install as an app* lists every device. The installed app opens full screen, works offline, and long-pressing its icon jumps to Day, Week,
  Month or Settings. Your data is saved in the browser, and you can export or import a backup in Settings.

## Run locally
```bash
npm install
npm run dev
# open http://localhost:3000
```

## Accounts setup (one click on Vercel)
Accounts and saved planners are kept in a free **Upstash Redis** database, reached by this app's own server routes
(`app/api/auth/*`, `app/api/planner`). There is no Firebase or Google setup.

1. Open your project on https://vercel.com → **Storage** tab → **Create Database** → **Upstash for Redis**
   (under Marketplace) → choose the **Free** plan and a region near you → **Create**.
2. When asked, **connect it to this project** (all environments). Vercel adds `KV_REST_API_URL` and
   `KV_REST_API_TOKEN` to your project's environment variables by itself.
3. **Deployments** → ⋯ on the latest deployment → **Redeploy**.

Test it: open your site → **Log in** → **Create account** on your laptop, add a plan, then log in with the same
email and password on your phone. The plan is there; tick something on the phone and it shows on the laptop.

**Running locally:** `npm run dev` with no database settings keeps accounts in `.data/db.json` (ignored by git), so
you can try it straight away. To use the real database locally, copy the values from Vercel → Storage → your
database → `.env.local` tab into a `.env.local` file.

**Security:** passwords are stored only as scrypt hashes (never readable); log-ins use a random token in an
HttpOnly, Secure, SameSite cookie (only a hash of it is stored); saving is refused from other websites; wrong
passwords are limited to 10 tries per 15 minutes.

**No email service is connected**, so there's no "email me a reset link". People can change their password from any
device where they're still logged in (Settings → Your account → Change password).

## Deploy to Vercel
1. Push this folder to a GitHub repo.
2. On vercel.com, click **Add New → Project**, import the repo, then click **Deploy**. The defaults work.
   For accounts, connect the Upstash database (see *Accounts setup* above).

Or from the terminal: `npx vercel` and then `npx vercel --prod`.

## About notifications
Browsers only run timers while the page is open in a tab or as the installed app. For the most reliable alerts:
- Install the app (Chrome: "Install app"; iPhone 16.4+: Share → Add to Home Screen, then allow notifications).
- Keep it open or in the background.
- For must-not-miss alarms, also export the week to your calendar (.ics).

Alerts that arrive with the app fully closed would need a push server (Web Push and a database). You can add that later.

## Project structure
```
app/            page.tsx (Day), week/, month/, settings/, layout.tsx, manifest.ts
components/     DayTimeline, TaskEditor, RepeatEditor, Scheduler (alerts), Nav, …
lib/            store.tsx (state + localStorage), plan.ts (repeat/break logic), alerts.ts (sound + notifications), ics.ts,
                sounds.ts (built-in tones + your songs), cloud.tsx (accounts & sync), server/ (accounts database), theme.ts
app/api/        auth/ (sign up, log in, log out, me, account) and planner/ (save & load) server routes
public/sw.js    service worker for notifications
```
