const cacheName = "dairyflow-shell-v6";
self.addEventListener("install", (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(cacheName);
      const response = await fetch("/", { cache: "reload" });
      if (!response.ok) throw Error("Shell unavailable");
      const markup = await response.clone().text();
      const assets = [
        "/dairyflow.svg",
        ...Array.from(
          markup.matchAll(/(?:src|href)="(\/assets\/[^"]+)"/g),
          (match) => match[1],
        ),
      ];
      await cache.addAll(assets);
      await cache.put("/", response);
      await self.skipWaiting();
    })(),
  );
});
self.addEventListener("activate", (event) =>
  event.waitUntil(
    (async () => {
      const names = await caches.keys();
      await Promise.all(
        names
          .filter(
            (name) => name.startsWith("dairyflow-shell-") && name !== cacheName,
          )
          .map((name) => caches.delete(name)),
      );
      await self.clients.claim();
    })(),
  ),
);
self.addEventListener("fetch", (event) => {
  const url = new URL(event.request.url);
  if (
    event.request.method !== "GET" ||
    url.origin !== self.location.origin ||
    url.pathname.startsWith("/api/")
  )
    return;
  if (event.request.mode === "navigate") {
    event.respondWith(
      (async () => {
        const cache = await caches.open(cacheName);
        try {
          const response = await fetch(event.request);
          if (response.status >= 500)
            return (await cache.match("/", { ignoreVary: true })) || response;
          if (
            response.ok &&
            response.headers.get("content-type")?.includes("text/html")
          ) {
            const markup = await response.clone().text();
            const assets = Array.from(
              markup.matchAll(/(?:src|href)="(\/assets\/[^"]+)"/g),
              (m) => m[1],
            );
            // Keep the last working shell until its replacement is usable offline.
            const copy = response.clone();
            event.waitUntil(
              (async () => {
                for (const url of assets)
                  if (!(await cache.match(url))) await cache.add(url);
                if (assets.length) await cache.put("/", copy);
              })().catch(() => {}),
            );
          }
          return response;
        } catch {
          return cache.match("/", { ignoreVary: true });
        }
      })(),
    );
  } else if (
    url.pathname.startsWith("/assets/") ||
    url.pathname === "/dairyflow.svg"
  ) {
    event.respondWith(
      caches.open(cacheName).then(async (cache) => {
        const hit = await cache.match(event.request, { ignoreVary: true });
        if (hit) return hit;
        const res = await fetch(event.request);
        if (res.ok) await cache.put(event.request, res.clone());
        return res;
      }),
    );
  }
});
