import { fetchWeather } from "./scripts/weather-proxy.mjs";

const FRESH_MS = 15 * 60 * 1000;
const STALE_MS = 3 * 60 * 60 * 1000;

const json = (body, status = 200, headers = {}) =>
  Response.json(body, {
    status,
    headers: {
      "Cache-Control": status !== 200 ? "no-store" :
        `public, max-age=${body.stale ? 60 : 300}`,
      "Cross-Origin-Resource-Policy": "same-origin",
      "X-Content-Type-Options": "nosniff",
      "X-Robots-Tag": "noindex",
      ...headers,
    },
  });

export async function weather(request, ctx, cache, load = fetchWeather) {
  if (request.method !== "GET") {
    return json({ error: "method_not_allowed" }, 405, { Allow: "GET" });
  }
  // One key per host. Never forward query parameters to Open-Meteo.
  const key = new Request(new URL("/api/weather-cache-v1", request.url));
  const cached = await cache.match(key).catch(() => undefined);
  const entry = await cached?.json().catch(() => undefined);
  const age = entry ? Date.now() - entry.savedAt : Infinity;
  if (age < FRESH_MS) return json(entry.data);

  try {
    const data = await load();
    const response = Response.json({ data, savedAt: Date.now() }, {
      headers: { "Cache-Control": `public, max-age=${STALE_MS / 1000}` },
    });
    ctx.waitUntil(cache.put(key, response).catch(() => {}));
    return json(data);
  } catch {
    if (age < STALE_MS) return json({ ...entry.data, stale: true });
    return json({ error: "temporarily_unavailable" }, 502);
  }
}

export default {
  fetch(request, env, ctx) {
    const { pathname } = new URL(request.url);
    if (pathname === "/api/weather.php" || pathname === "/api/weather") {
      return weather(request, ctx, caches.default);
    }
    if (pathname.startsWith("/api/")) return json({ error: "not_found" }, 404);
    return env.ASSETS.fetch(request);
  },
};
