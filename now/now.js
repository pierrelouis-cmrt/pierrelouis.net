"use strict";

(async () => {
  const widget = document.querySelector("[data-listening-widget]");
  if (!widget) return;

  const find = (name) => widget.querySelector(`[data-listening-${name}]`);
  const render = (state, song, detail) => {
    find("song").textContent = song;
    find("artist").textContent = detail;
    find("link").title = `${song} — ${detail}`;
    widget.dataset.listeningState = state;
    widget.setAttribute("aria-busy", "false");
  };

  try {
    const response = await fetch("/api/listening", {
      signal: AbortSignal.timeout(27_000),
    });
    if (!response.ok) throw new Error(`Listening API returned ${response.status}`);
    const { track } = await response.json();

    const plays = `${track.plays} ${track.plays === 1 ? "play" : "plays"}`;
    render("ready", track.name, `${track.artist} · ${plays}`);
    const artist = document.createElement("span");
    artist.textContent = track.artist;
    find("artist").replaceChildren(artist, ` · ${plays}`);
    find("link").href = track.url;

    if (track.image) {
      const image = new Image(250, 250);
      image.alt = "";
      image.referrerPolicy = "no-referrer";
      image.addEventListener("load", () => find("artwork").prepend(image));
      image.src = track.image;
    }
  } catch {
    // The link still points to the Last.fm profile.
    render("unavailable", "Taking a short break", "See my Last.fm profile");
  }
})();
