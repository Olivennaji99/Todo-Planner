# SkyPlan — Monthly → Weekly → Daily planner

A Next.js + Tailwind CSS planner with time-blocked 24-hour days, reminders, break alerts and alarms.

## Features
- **Month**: list what you want to achieve this month (monthly goals), with progress.
- **Weekly targets**: break each goal into targets for each week, then link daily plans to a target.
- **Day**: a 24-hour timeline. Tap any time slot to plan it. Each plan has a start, a finish, a write-up,
  optional focus/break cycles (25/5, 50/10, 90/15 or custom), a reminder and an alarm.
- **Tick plans done, and progress rolls up**: tick a daily plan when you've done it. A weekly target ticks itself
  when all its daily plans that week are done (and shows e.g. "3/5 plans" until then); a monthly goal ticks itself
  when all its weekly targets are complete. Untick a daily plan and the target and goal untick too. Ticking a target
  (or goal) by hand ticks everything under it. Targets and goals with nothing linked keep a simple manual tick.
- **Week**: a summary of the week (daily plans done, targets complete) and a 7-day strip with each day's progress.
  Tap a day for its checklist: tick plans, read or edit write-ups, add a plan, open the timeline, or copy the day to
  other days. Each weekly target shows its progress and opens to list its daily plans by day, tickable right there.
- **Editable write-ups**: tap a plan's write-up (or *+ Add write-up*) to edit it in place, on the Day and Week pages.
  For repeating plans, choose *only this day* or *all days*.
- **Repeat**: only this day, every day of the week, or specific days. You can also keep it repeating every week.
  Tap the **repeat chip** on any plan to change the days or rewrite the text.
- **Notifications & alarms**: alerts at the reminder, the start, every break, back-to-focus and the finish.
  While SkyPlan is open, the alarm plays your chosen sound until you tap Stop.
- **Alarms when the app is closed**: once notifications are allowed, each device gets its reminders and alarms even
  with SkyPlan and the browser window closed (phones: always; computers: while the browser runs in the background).
  Closed-app alarms use the device's notification sound and vibration, stay on screen, and repeat twice a minute
  apart until you tap them or *Stop alarm*. Settings → *Alarms when the app is closed* has on/off and a 1-minute test.
  iPhone/iPad: works from the Home Screen app (iOS 16.4+). Needs Upstash QStash on the server (see below).
- **Time already taken**: saving a plan over another one (repeats and plans past midnight included) pops up the plan
  that's in the way, with *Change the time* or *Continue anyway*.
- **Notification box**: every evening (8 PM, or your own time in Settings → *Evening check-in*) you're told which plans
  weren't finished. The bell in the top bar lists the last 30 days, 5 per page: open one, mark it (or all) as read, or
  tap *I did this* to tick it. Read marks sync with your account.
- **Notepad**: the **Notes** tab is a notebook with as many pages as you like (search, previous / next, delete). Each
  page has a Word-style toolbar: styles, fonts, sizes, bold / italic / underline / strikethrough, colours, highlights,
  alignment, bullets, numbers, checklists, quotes, links, undo / redo, and tables (add or delete rows and columns,
  merge cells, drag column edges). It saves by itself and syncs with your account.
- **Arrival times**: every toast and phone notification shows the time it came in (and the planned time too if it was
  late). The bell's *Alarms* list keeps the last 30 days on that device, including ones that came while it was closed.
- **Toasts**: while SkyPlan is on screen, alerts are toasts inside the app (Sonner). The browser's own notifications are
  used only when it's closed or behind another tab or app.
- **Calendar export (.ics)**: Week → Calendar puts your plans, with alarms, on your phone or Google calendar.
- **Open / close any list**: tap the arrow (or the heading) to fold away a goal's weeks, the weekly targets, the
  day's timeline, plans list, or one plan's details. *Collapse all / Expand all* fold a whole group, and SkyPlan
  remembers what you closed.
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
- **Install it as an app** (PWA) on any device: the **Install** button at the top installs it in one tap where the
  browser allows (Chrome, Edge, Opera, Brave, Samsung Internet), and otherwise shows the steps for that exact browser.
  Settings → *Install as an app* lists every device. The installed app opens full screen, works offline, and
  long-pressing its icon jumps to Day, Week, Month or Settings. You can export or import a backup in Settings.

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

## Closed-app alarms setup (one click on Vercel)
The server sends each reminder at its exact time using **Upstash QStash** (free plan: 1,000 messages a day, plenty
for personal use; each reminder time uses one or two).

1. Vercel → your project → **Storage** (or **Integrations → Marketplace**) → **Upstash** → **QStash** → free plan →
   connect it to this project (all environments). Vercel adds `QSTASH_TOKEN`, `QSTASH_URL`,
   `QSTASH_CURRENT_SIGNING_KEY` and `QSTASH_NEXT_SIGNING_KEY` by itself.
2. Redeploy. Then on your phone: open SkyPlan → allow notifications → Settings → *Send a test alarm in 1 minute*
   → close the app and wait.

It also needs the Redis database from *Accounts setup* (it stores each device's upcoming reminders; no login
needed). The push keys are created automatically and kept in that database. A daily Vercel cron
(`vercel.json`) restarts the reminder chain if a wake-up was ever missed; you can set a `CRON_SECRET` environment
variable to make the cron call trusted. `npm run dev` works without QStash (a timer stands in for it).

**How it works:** each device subscribes to its browser's push service (Google, Apple, Mozilla or Microsoft) and
uploads its next 7 days of reminders whenever plans change or the app is opened. QStash calls
`/api/push/wake` at the next reminder time; the server sends what's due and books the next call. Only calls signed
by QStash are trusted. Open the app at least once a week so its reminders stay uploaded (with an account, any of
your devices keeps them fresh for all of them).

## Deploy to Vercel
1. Push this folder to a GitHub repo.
2. On vercel.com, click **Add New → Project**, import the repo, then click **Deploy**. The defaults work.
   For accounts, connect the Upstash database (see *Accounts setup* above).

Or from the terminal: `npx vercel` and then `npx vercel --prod`.

## About notifications
- While SkyPlan is open (a tab, or the installed app, even in the background), alarms play your chosen sound.
- With it closed, alarms arrive as system notifications (see *Closed-app alarms setup*).
- iPhone/iPad only allow this for the installed app: Share → Add to Home Screen, open it from there, allow
  notifications.
- On computers, the browser has to be running (Chrome/Edge can keep running in the background after you close
  the window).

## Project structure
```
app/            page.tsx (Day), week/, month/, settings/, layout.tsx, manifest.ts
components/     DayTimeline, TaskEditor, RepeatEditor, Scheduler (alerts), Nav, …
lib/            store.tsx (state + localStorage), plan.ts (repeat/break logic), alerts.ts (sound + notifications), ics.ts,
                sounds.ts (built-in tones + your songs), cloud.tsx (accounts & sync), server/ (accounts database), theme.ts
app/api/        auth/ (sign up, log in, log out, me, account), planner/ (save & load), push/ (closed-app alarms)
lib/            progress.ts (daily → weekly → monthly roll-up), push.ts (device side of closed-app alarms)
lib/server/     db.ts (Redis / local file), auth.ts, push.ts (sending, scheduling with QStash)
public/sw.js    service worker: offline, notifications, closed-app alarms
```
