import assert from "node:assert/strict";
import test from "node:test";
import { fetchListening, findTopTrack } from "../scripts/listening-proxy.mjs";

const listen = (track_name, artist_name, mbid_mapping) =>
  ({ track_metadata: { track_name, artist_name, mbid_mapping } });
const week = (...listens) => ({ payload: { listens } });
const release = "c40bdd56-3b99-42a8-9523-d53959c4d5d7";

test("counts plays across spellings and keeps any available cover", () => {
  assert.deepEqual(findTopTrack(week(
    listen("Other", "B"),
    listen("Song / One", "A & B", null),
    listen("song / one", "a & b", { caa_id: 42, caa_release_mbid: release }),
  )), {
    track: {
      name: "Song / One",
      artist: "A & B",
      plays: 2,
      image: `https://coverartarchive.org/release/${release}/42-250.jpg`,
      url: "https://www.last.fm/music/A+%26+B/_/Song+%2F+One",
    },
  });
});

test("breaks ties with the latest play and rejects an empty week", () => {
  assert.equal(findTopTrack(week(listen("New", "A"), listen("Old", "A"))).track.name, "New");
  assert.throws(() => findTopTrack(week()));
});

test("requests seven days with the token", async () => {
  const since = Date.now() / 1000 - 7 * 86400;
  await fetchListening({
    token: "secret\n",
    fetchImpl: async (url, { headers }) => {
      assert.ok(Math.abs(new URL(url).searchParams.get("min_ts") - since) < 5);
      assert.equal(headers.Authorization, "Token secret");
      return Response.json(week(listen("Song", "A")));
    },
  });
});

test("retries the browser check page once, without logging the token", async (t) => {
  const warn = t.mock.method(console, "warn", () => {});
  const page = () => new Response("<!DOCTYPE html>", { headers: { "Content-Type": "text/html" } });
  const run = (...responses) => fetchListening({
    token: "secret", retryDelay: 0, fetchImpl: async () => responses.shift(),
  });
  assert.equal((await run(page(), Response.json(week(listen("Song", "A"))))).track.plays, 1);
  await assert.rejects(run(page(), page()), /200 \(text\/html\)/);
  assert.ok(warn.mock.calls.every((call) => !call.arguments[0].includes("secret")));
});
