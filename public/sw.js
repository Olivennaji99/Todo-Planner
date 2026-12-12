// SkyPlan service worker: lets the installed app open without internet, shows notifications,
// rings reminders and alarms sent by the server while the app is closed, and brings the app forward
// when one is tapped.
const CACHE = "skyplan-v9";
const PAGES = ["/", "/week", "/month", "/notes", "/settings"];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(CACHE)
      .then((c) => c.addAll([...PAGES, "/manifest.webmanifest", "/icon-192.png", "/icon-512.png"]))
      .catch(() => {}) // offline install: pages are cached as they're visited instead
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  const url = new URL(req.url);
  // Only this site's own GET requests. Google sign-in and saving go straight to the network.
  if (req.method !== "GET" || url.origin !== self.location.origin) return;
  // Accounts and saving always go straight to the server
  if (url.pathname.startsWith("/api/")) return;

  // Built files have a unique name per version: serve from cache, fetch once.
  if (url.pathname.startsWith("/_next/static/")) {
    event.respondWith(
      caches.match(req).then(
        (hit) =>
          hit ||
          fetch(req).then((res) => {
            if (res.ok) {
              const copy = res.clone();
              caches.open(CACHE).then((c) => c.put(req, copy));
            }
            return res;
          }),
      ),
    );
    return;
  }

  // Pages and everything else: the newest version when online, the saved copy when offline.
  event.respondWith(
    fetch(req)
      .then((res) => {
        if (res.ok && (req.mode === "navigate" || url.pathname.startsWith("/icon"))) {
          const copy = res.clone();
          caches.open(CACHE).then((c) => c.put(req, copy));
        }
        return res;
      })
      .catch(async () => {
        const hit = await caches.match(req, { ignoreSearch: req.mode === "navigate" });
        if (hit) return hit;
        if (req.mode === "navigate") return (await caches.match("/")) || Response.error();
        return Response.error();
      }),
  );
});

// A reminder or alarm sent by the server (works while the app and browser window are closed)
self.addEventListener("push", (event) => {
  let d = {};
  try {
    d = event.data ? event.data.json() : {};
  } catch {
    d = { title: "SkyPlan", body: event.data ? event.data.text() : "" };
  }
  const tag = d.tag || "skyplan";
  event.waitUntil(Promise.all([received(), show(d, tag)]));
});

// Safari drops a site's push messages if any of them shows nothing
const MUST_SHOW = /AppleWebKit/.test(navigator.userAgent) && !/Chrome|Chromium|Edg/.test(navigator.userAgent);

async function show(d, tag) {
  const windows = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
  const onScreen = windows.filter((c) => c.visibilityState === "visible");
  if (onScreen.length) {
    // SkyPlan is on screen and shows its own toast, so no browser notification
    onScreen[0].postMessage({ type: "skyplan-push", tag, title: d.title, body: d.body, at: d.at });
    if (!MUST_SHOW) return;
  }
  // the server sends a few seconds early, so never show a time before the planned one
  const due = d.at || Date.now();
  const at = Math.max(Date.now(), due);
  const time = await arrival(at, due);
  const shown = await self.registration.getNotifications({ tag });
  if (!onScreen.length) {
    const id = d.again ? `${tag}|again${d.again}` : tag;
    const body = d.again ? `${d.body} (reminder ${d.again + 1})` : d.body;
    await log((s) => {
      const had = s.get(id);
      had.onsuccess = () => had.result || s.put({ id, tag, title: d.title || "SkyPlan", body, at, due, read: tag.startsWith("evening|") });
    });
  }
  await self.registration.showNotification(d.again ? `\u23F0 ${d.title}` : d.title || "SkyPlan", {
    body: `${time} · ${d.body || ""}${d.again ? ` (reminder ${d.again + 1})` : ""}`,
    tag,
    // if this one is already showing, replace it quietly; alarm repeats always buzz again
    renotify: !onScreen.length && (!shown.length || Boolean(d.again)),
    requireInteraction: Boolean(d.alarm),
    silent: onScreen.length > 0,
    ...(onScreen.length ? {} : { vibrate: d.alarm ? [600, 200, 600, 200, 600, 200, 1000] : [250, 120, 250] }),
    icon: "/icon-192.png",
    badge: "/icon-192.png",
    timestamp: at,
    data: { tag, alarm: Boolean(d.alarm) },
    actions: d.alarm ? [{ action: "stop", title: "Stop alarm" }] : [],
  });
  if (onScreen.length) (await self.registration.getNotifications({ tag })).forEach((n) => n.close());
}

/* The alarm history in the bell box: same database as lib/alert-log.ts */
function openLog() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open("skyplan-alerts", 1);
    req.onupgradeneeded = () => {
      req.result.createObjectStore("log", { keyPath: "id" });
      req.result.createObjectStore("prefs");
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

/** Changes the history. A problem here must never stop the alarm itself from showing. */
async function log(work) {
  try {
    const db = await openLog();
    await new Promise((resolve, reject) => {
      const tx = db.transaction("log", "readwrite");
      work(tx.objectStore("log"));
      tx.oncomplete = resolve;
      tx.onerror = tx.onabort = () => reject(tx.error);
    });
    db.close();
    const channel = new BroadcastChannel("skyplan-alert-log");
    channel.postMessage(1);
    channel.close();
  } catch {
    /* no history on this browser */
  }
}

/** "3:45 PM", or "3:52 PM (due 3:45 PM)" when it came in late */
async function arrival(at, due) {
  let use24h = false;
  try {
    const db = await openLog();
    use24h = await new Promise((resolve, reject) => {
      const req = db.transaction("prefs").objectStore("prefs").get("use24h");
      req.onsuccess = () => resolve(Boolean(req.result));
      req.onerror = () => reject(req.error);
    });
    db.close();
  } catch {
    /* 12-hour clock */
  }
  const clock = (ms) => {
    const t = new Date(ms);
    const m = String(t.getMinutes()).padStart(2, "0");
    const h = t.getHours();
    return use24h ? `${String(h).padStart(2, "0")}:${m}` : `${h % 12 || 12}:${m} ${h < 12 ? "AM" : "PM"}`;
  };
  return at - due >= 60_000 ? `${clock(at)} (due ${clock(due)})` : clock(at);
}

/** Answered from the notification itself: no longer unread in the bell box */
const markRead = (tag) =>
  log((s) => {
    const all = s.getAll();
    all.onsuccess = () => all.result.filter((e) => e.tag === tag && !e.read).forEach((e) => s.put({ ...e, read: true }));
  });

/** Lets Settings show when alarms really reach this device */
function received() {
  return self.registration.pushManager
    .getSubscription()
    .then((sub) =>
      sub
        ? fetch("/api/push/status", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ endpoint: sub.endpoint, received: true }),
          })
        : null,
    )
    .catch(() => {});
}

/** Stopped an alarm: tell the server not to ring it again */
function ack(notification) {
  const data = notification.data || {};
  if (!data.alarm) return Promise.resolve();
  return self.registration.pushManager
    .getSubscription()
    .then((sub) =>
      sub
        ? fetch("/api/push/ack", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ endpoint: sub.endpoint, tag: data.tag }),
          })
        : null,
    )
    .catch(() => {});
}

self.addEventListener("notificationclose", (event) => {
  event.waitUntil(Promise.all([ack(event.notification), markRead(event.notification.tag)]));
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const stopOnly = event.action === "stop";
  // the evening "not finished" notification opens the notification box
  const evening = String(event.notification.tag).startsWith("evening|");
  event.waitUntil(
    Promise.all([
      ack(event.notification),
      markRead(event.notification.tag),
      stopOnly
        ? null
        : self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((clients) => {
            for (const client of clients) {
              if ("focus" in client) {
                if (evening) client.postMessage({ type: "skyplan-open-notifications" });
                return client.focus();
              }
            }
            return self.clients.openWindow(evening ? "/?notifications=1" : "/");
          }),
    ]),
  );
});
