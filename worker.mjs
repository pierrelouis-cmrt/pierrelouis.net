import { parseRange } from "./scripts/byte-range.mjs";
import { fetchListening } from "./scripts/listening-proxy.mjs";
import { fetchWeather } from "./scripts/weather-proxy.mjs";

const MINUTE = 60 * 1000;
const HOUR = 60 * MINUTE;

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

// Serve cached data while fresh. Once expired, either wait for new data or, with
// `background`, answer with the old data and refresh it for the next visitor.
async function cached(request, ctx, cache, { name, fresh, keep, load, background }) {
  if (request.method !== "GET") {
    return json({ error: "method_not_allowed" }, 405, { Allow: "GET" });
  }
  // One key per host. Never forward query parameters upstream.
  const key = new Request(new URL(`/api/${name}-cache-v1`, request.url));
  const hit = await cache.match(key).catch(() => undefined);
  const entry = await hit?.json().catch(() => undefined);
  const age = entry ? Date.now() - entry.savedAt : Infinity;
  if (age < fresh) return json(entry.data);

  const refresh = async () => {
    const data = await load().catch((error) => {
      console.error(`${name} refresh failed: ${error.message}`);
      throw error;
    });
    const response = Response.json({ data, savedAt: Date.now() }, {
      headers: { "Cache-Control": `public, max-age=${keep / 1000}` },
    });
    ctx.waitUntil(cache.put(key, response).catch(() => {}));
    return data;
  };

  const stale = age < keep && { ...entry.data, stale: true };
  if (stale && background) {
    ctx.waitUntil(refresh().catch(() => {}));
    return json(stale);
  }
  try {
    return json(await refresh());
  } catch {
    return stale ? json(stale) : json({ error: "temporarily_unavailable" }, 502);
  }
}

export const weather = (request, ctx, cache, load = fetchWeather) =>
  cached(request, ctx, cache, {
    name: "weather", fresh: 15 * MINUTE, keep: 3 * HOUR, load,
  });

export const listening = (request, ctx, cache, load) =>
  cached(request, ctx, cache, {
    name: "listening", fresh: HOUR, keep: 72 * HOUR, load, background: true,
  });

// Stream only the requested bytes. Workers Static Assets can return the full file
// for a Range request. Do not buffer a whole video for every concurrent seek.
async function media(request, assets) {
  const response = await assets.fetch(request);
  const headers = new Headers(response.headers);
  const size = Number(headers.get("X-Media-Size") ?? headers.get("Content-Length"));
  if (response.status !== 200 || !size) return response;
  headers.delete("X-Media-Size");
  headers.set("Accept-Ranges", "bytes");
  const ifRange = request.headers.get("If-Range");
  const range = parseRange(request.headers.get("Range"), size);
  if (!range || request.method !== "GET" || (ifRange && ifRange !== headers.get("ETag"))) {
    return new Response(response.body, { headers });
  }
  if (range.status === 416) {
    await response.body.cancel();
    return new Response(null, { status: 416, headers: range.headers });
  }
  for (const [key, value] of Object.entries(range.headers)) headers.set(key, value);
  const { start, end } = range;
  let offset = 0;
  const slice = new TransformStream({
    transform(chunk, controller) {
      const from = Math.max(0, start - offset);
      const to = Math.min(chunk.length, end + 1 - offset);
      if (from < to) controller.enqueue(chunk.subarray(from, to));
      offset += chunk.length;
      if (offset > end) controller.terminate();
    },
  });
  const body = response.body.pipeThrough(slice);
  // workerd derives the outgoing Content-Length from the stream.
  const stream = globalThis.FixedLengthStream
    ? body.pipeThrough(new FixedLengthStream(end - start + 1))
    : body;
  return new Response(stream, { status: 206, headers });
}

export default {
  fetch(request, env, ctx) {
    const { pathname } = new URL(request.url);
    if (pathname === "/api/weather.php" || pathname === "/api/weather") {
      return weather(request, ctx, caches.default);
    }
    if (pathname === "/api/listening") {
      return listening(request, ctx, caches.default, () =>
        fetchListening({ token: env.LISTENBRAINZ_TOKEN }));
    }
    if (pathname.startsWith("/api/")) return json({ error: "not_found" }, 404);
    if (/\.(mp3|mp4|webm|m4a|ogg|wav)$/i.test(pathname)) return media(request, env.ASSETS);
    return env.ASSETS.fetch(request);
  },
};
