import test from "node:test";
import assert from "node:assert/strict";
import worker, { weather } from "../worker.mjs";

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

test("weather stays available without cache, rejects writes and hides paused endpoints", async () => {
  const response = await weather(req, { waitUntil() {} }, { match: outage, put: outage }, async () => data);
  assert.deepEqual(await response.json(), data);
  const post = await weather(new Request(req, { method: "POST" }));
  assert.equal(post.status, 405);
  assert.equal(post.headers.get("Allow"), "GET");
  const missing = await worker.fetch(new Request("https://pierrelouis.net/api/lastfm.php"));
  assert.equal(missing.status, 404);
});
