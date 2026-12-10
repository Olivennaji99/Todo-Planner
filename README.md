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
- **Sign in with Google** (switched off for now): the code is kept in `lib/cloud.tsx`. To switch it on, follow
  *Google sign-in setup* below, then un-comment `<SaveBanner />` in `app/layout.tsx`, `<AccountButton />` in
  `components/Nav.tsx`, and set `SHOW_GOOGLE_ACCOUNT = true` in `app/settings/page.tsx`.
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

## Google sign-in (Firebase) setup — optional, currently switched off
The app works without this: your data is saved in the browser.
1. Go to https://console.firebase.google.com → **Add project** (Google Analytics is not needed).
2. **Build → Authentication → Get started → Sign-in method → Google → Enable**, choose a support email, **Save**.
3. **Build → Firestore Database → Create database** (production mode, any location near you).
   Open the **Rules** tab, paste the contents of `firestore.rules`, and click **Publish**.
4. **Project settings (⚙) → General → Your apps → Web (`</>`)**, register an app, and copy the `firebaseConfig` values.
5. Copy `.env.example` to `.env.local` and fill in the six values. Restart `npm run dev`.
6. When you deploy: add the same six variables in **Vercel → Project → Settings → Environment Variables** and redeploy,
   then add your site's domain (e.g. `skyplan.vercel.app`) under
   **Firebase → Authentication → Settings → Authorized domains**. (`localhost` is allowed already.)

Your plans are stored in Firestore at `planners/{your user id}`; the rules let each person read and write only their own.

## Deploy to Vercel
1. Push this folder to a GitHub repo.
2. On vercel.com, click **Add New → Project**, import the repo, then click **Deploy**. The defaults work.
   For Google sign-in, add the Firebase environment variables first (see above).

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
                sounds.ts (built-in tones + your songs), cloud.tsx + firebase.ts (Google sign-in & sync), theme.ts
public/sw.js    service worker for notifications
```
