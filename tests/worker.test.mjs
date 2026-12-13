import test from "node:test";
import assert from "node:assert/strict";
import worker, { listening, weather } from "../worker.mjs";

const data = { current: { temperature_2m: 11, weather_code: 3 }, stale: false };
const req = new Request("https://pierrelouis.net/api/weather.php?latitude=0");
const outage = async () => { throw new Error("offline"); };

test("weather cache ignores arbitrary queries, refreshes and caps stale fallback", async () => {
  let entry;
  const cache = {
    async match(key) {
      assert.equal(key.url, "https://pierrelouis.net/api/weather-cache-v1");
      return entry && Response.json(entry);
    },
    async put(key, response) {
      assert.equal(response.headers.get("Cache-Control"), "public, max-age=10800");
      entry = await response.json();
    },
  };
  const ctx = { waitUntil(task) { this.pending = task; } };
  const get = (load) => weather(req, ctx, cache, load);
  assert.deepEqual(await (await get(async () => data)).json(), data);
  await ctx.pending;
  assert.deepEqual(await (await get(outage)).json(), data);
  entry.savedAt -= 901_000;
  const stale = await get(outage);
  assert.equal(stale.headers.get("Cache-Control"), "public, max-age=60");
  assert.deepEqual(await stale.json(), { ...data, stale: true });
  entry.savedAt -= 10800_000;
  const failed = await get(outage);
  assert.equal(failed.status, 502);
  assert.equal(failed.headers.get("Cache-Control"), "no-store");
});

test("weather stays available without cache, rejects writes and rejects unknown API routes", async () => {
  const response = await weather(req, { waitUntil() {} }, { match: outage, put: outage }, async () => data);
  assert.deepEqual(await response.json(), data);
  const post = await weather(new Request(req, { method: "POST" }));
  assert.equal(post.status, 405);
  assert.equal(post.headers.get("Allow"), "GET");
  const missing = await worker.fetch(new Request("https://pierrelouis.net/api/unknown"));
  assert.equal(missing.status, 404);
});

test("listening answers from cache and refreshes in the background", async () => {
  let entry;
  const cache = {
    match: async () => entry && Response.json(entry),
    put: async (key, response) => { entry = await response.json(); },
  };
  const tasks = [];
  const ctx = { waitUntil: (task) => tasks.push(task) };
  const settle = async () => { while (tasks.length) await tasks.shift(); };
  const get = async (load) => {
    const response = await listening(new Request("https://pierrelouis.net/api/listening"), ctx, cache, load);
    const body = await response.json();
    await settle();
    return { status: response.status, body };
  };
  assert.equal((await get(outage)).status, 502);
  assert.deepEqual((await get(async () => ({ track: 1 }))).body, { track: 1 });
  entry.savedAt -= 2 * 3600_000;
  assert.deepEqual((await get(outage)).body, { track: 1, stale: true });
  assert.deepEqual((await get(async () => ({ track: 2 }))).body, { track: 1, stale: true });
  assert.deepEqual((await get(outage)).body, { track: 2 });
  entry.savedAt -= 73 * 3600_000;
  assert.equal((await get(outage)).status, 502);
});

test("media supports seeking across chunks and handles stale or invalid ranges", async () => {
  const env = {
    ASSETS: {
      async fetch() {
        const stream = new ReadableStream({
          start(controller) {
            for (const part of ["012", "345", "6789"]) controller.enqueue(new TextEncoder().encode(part));
            controller.close();
          },
        });
        return new Response(stream, { headers: { "Content-Length": "10", ETag: '"current"' } });
      },
    },
  };
  const get = (range, headers) => worker.fetch(new Request("https://pierrelouis.net/a.mp4", {
    headers: { Range: range, ...headers },
  }), env);
  for (const [range, expected] of [["bytes=1-4", "1234"], ["bytes=-2", "89"], ["bytes=0-0", "0"]]) {
    const response = await get(range);
    assert.equal(response.status, 206);
    assert.equal(response.headers.get("Accept-Ranges"), "bytes");
    assert.equal(await response.text(), expected);
  }
  assert.equal((await get("bytes=10-")).status, 416);
  assert.equal((await get("bytes=2-5", { "If-Range": '"older"' })).status, 200);
});
