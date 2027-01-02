const API_URL = "https://api.listenbrainz.org/1/user/pierrelouis/listens";
const WEEK_SECONDS = 7 * 24 * 60 * 60;
const REQUEST_TIMEOUT_MS = 12_000;
const MBID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;

// Listens are imported from Last.fm, so their names match Last.fm track pages.
const trackUrl = (artist, name) => {
  const [a, n] = [artist, name].map((value) =>
    encodeURIComponent(value).replaceAll("%20", "+"));
  return `https://www.last.fm/music/${a}/_/${n}`;
};

const coverUrl = ({ caa_id: id, caa_release_mbid: release } = {}) =>
  Number.isInteger(id) && MBID.test(release)
    ? `https://coverartarchive.org/release/${release}/${id}-250.jpg`
    : "";

export const findTopTrack = (data) => {
  const tracks = new Map();
  let top;

  for (const { track_metadata: meta } of data.payload.listens) {
    const name = meta?.track_name?.trim();
    const artist = meta?.artist_name?.trim();
    if (!name || !artist) continue;

    const key = `${name}\n${artist}`.toLowerCase();
    const track = tracks.get(key) ?? { name, artist, plays: 0, image: "" };
    track.plays += 1;
    track.image ||= coverUrl(meta.mbid_mapping ?? undefined);
    tracks.set(key, track);
  }

  // Listens arrive newest first, so a tie goes to the most recently played track.
  for (const track of tracks.values()) {
    if (!top || track.plays > top.plays) top = track;
  }
  if (!top) throw new Error("ListenBrainz returned no listens this week");
  return { track: { ...top, url: trackUrl(top.artist, top.name) } };
};

const requestListens = async (fetchImpl, token) => {
  const since = Math.floor(Date.now() / 1000) - WEEK_SECONDS;
  const upstream = await fetchImpl(`${API_URL}?count=1000&min_ts=${since}`, {
    headers: {
      Accept: "application/json",
      "User-Agent": "pierrelouis.net-listening/1.0 (https://pierrelouis.net)",
      ...(token && { Authorization: `Token ${token.trim()}` }),
    },
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
  });
  // The ListenBrainz bot check answers 200 with an HTML page.
  const type = upstream.headers.get("Content-Type") ?? "no content type";
  if (!upstream.ok || !type.includes("json")) {
    throw new Error(`ListenBrainz returned ${upstream.status} (${type})`);
  }
  return upstream.json();
};

export const fetchListening = async ({
  fetchImpl = globalThis.fetch,
  token,
  retryDelay = 1_000,
} = {}) => {
  try {
    return findTopTrack(await requestListens(fetchImpl, token));
  } catch (error) {
    console.warn(`Listening: ${error.message}; retrying, token ${token ? "set" : "missing"}`);
    await new Promise((resolve) => setTimeout(resolve, retryDelay));
    return findTopTrack(await requestListens(fetchImpl, token));
  }
};
