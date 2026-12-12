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

test("requests seven days and rejects the browser check page", async () => {
  const since = Date.now() / 1000 - 7 * 86400;
  await fetchListening(async (url) => {
    assert.ok(Math.abs(new URL(url).searchParams.get("min_ts") - since) < 5);
    return Response.json(week(listen("Song", "A")));
  });
  await assert.rejects(fetchListening(async () => new Response("<!DOCTYPE html>")));
});
