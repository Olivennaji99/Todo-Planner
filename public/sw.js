// SkyPlan service worker: lets the installed app open without internet, shows notifications,
// rings reminders and alarms sent by the server while the app is closed, and brings the app forward
// when one is tapped.
const CACHE = "skyplan-v5";
const PAGES = ["/", "/week", "/month", "/settings"];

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
  event.waitUntil(
    self.registration.getNotifications({ tag }).then((shown) =>
      self.registration.showNotification(d.again ? `\u23F0 ${d.title}` : d.title || "SkyPlan", {
        body: d.again ? `${d.body} (reminder ${d.again + 1})` : d.body,
        tag,
        // if the open app already showed this one, replace it quietly; alarm repeats always buzz again
        renotify: !shown.length || Boolean(d.again),
        requireInteraction: Boolean(d.alarm),
        silent: false,
        vibrate: d.alarm ? [600, 200, 600, 200, 600, 200, 1000] : [250, 120, 250],
        icon: "/icon-192.png",
        badge: "/icon-192.png",
        timestamp: d.at || Date.now(),
        data: { tag, alarm: Boolean(d.alarm) },
        actions: d.alarm ? [{ action: "stop", title: "Stop alarm" }] : [],
      }),
    ),
  );
});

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
  event.waitUntil(ack(event.notification));
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const stopOnly = event.action === "stop";
  event.waitUntil(
    Promise.all([
      ack(event.notification),
      stopOnly
        ? null
        : self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((clients) => {
            for (const client of clients) {
              if ("focus" in client) return client.focus();
            }
            return self.clients.openWindow("/");
          }),
    ]),
  );
});
