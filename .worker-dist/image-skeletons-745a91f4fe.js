// Images appear whole or not at all. Each image is marked as soon as the parser
// inserts it, so CSS can hide its half-downloaded rows behind a skeleton until
// every pixel is decoded. Loaded in <head> without `defer` on purpose: run any
// later, and a slow connection paints images top to bottom first.
(() => {
  const PERIOD = 2400; // Matches --duration-skeleton.
  const DELAY_PER_PIXEL = 0.8;
  // Faster than this, the image came from cache: show it without animating.
  const INSTANT_LOAD = 150;
  const marked = new WeakSet();
  let unphased = [];

  // All glints share one clock, delayed by page position, so on a grid the
  // highlight travels diagonally from tile to tile instead of flickering
  // independently. Batched per frame to measure the layout only once.
  const setPhases = () => {
    const now = performance.now();
    const lags = unphased.map((image) => {
      const { left, top } = image.getBoundingClientRect();
      return (left + top + window.scrollY) * DELAY_PER_PIXEL;
    });

    unphased.forEach((image, index) => {
      const phase = (((now - lags[index]) % PERIOD) + PERIOD) % PERIOD;
      image.style.setProperty("--skeleton-phase", `${-Math.round(phase)}ms`);
    });
    unphased = [];
  };

  // Videos never paint half a frame, but the glimmer should cover their wait too.
  // Press-to-play videos are left out: they may not load a frame on their own.
  const markVideo = (video) => {
    if (!video.autoplay || marked.has(video) || video.readyState >= 2) {
      return;
    }

    const finish = () => {
      if (video.dataset.skeleton === "loading") {
        video.dataset.skeleton = "done";
      }
    };

    marked.add(video);
    video.dataset.skeleton = "loading";
    if (unphased.push(video) === 1) {
      requestAnimationFrame(setPhases);
    }
    // "suspend": the browser chose to stop loading, as in Low Power Mode.
    for (const event of ["loadeddata", "suspend", "error"]) {
      video.addEventListener(event, finish, { once: true });
    }
  };

  const markImage = (image) => {
    // Moving an image in the page inserts it again.
    if (marked.has(image)) {
      return;
    }

    // A clone copies the mark but not the listeners that would clear it.
    image.removeAttribute("data-skeleton");

    const isDeferred = "deferredSrc" in image.dataset;
    const source = image.dataset.deferredSrc || image.getAttribute("src") || "";

    if (
      (!isDeferred && image.complete) ||
      "noSkeleton" in image.dataset ||
      /\.svg(?:[?#]|$)/i.test(source)
    ) {
      return;
    }

    const markedAt = performance.now();

    marked.add(image);
    image.dataset.skeleton = "loading";
    if (unphased.push(image) === 1) {
      requestAnimationFrame(setPhases);
    }

    image.addEventListener(
      "load",
      () => {
        const isInstant = performance.now() - markedAt < INSTANT_LOAD;

        // Swap only once pixels are ready, so no blank frame separates the
        // skeleton from the developing image.
        image
          .decode()
          .catch(() => {})
          .then(() => {
            if (isInstant) {
              image.removeAttribute("data-skeleton");
            } else {
              image.dataset.skeleton = "done";
            }
          });
      },
      { once: true },
    );
    image.addEventListener(
      "error",
      () => image.removeAttribute("data-skeleton"),
      { once: true },
    );
  };

  new MutationObserver((mutations) => {
    for (const { addedNodes } of mutations) {
      for (const node of addedNodes) {
        if (node instanceof HTMLImageElement) {
          markImage(node);
        } else if (node instanceof HTMLVideoElement) {
          markVideo(node);
        } else if (node instanceof Element) {
          node.querySelectorAll("img").forEach(markImage);
          node.querySelectorAll("video").forEach(markVideo);
        }
      }
    }
  }).observe(document.documentElement, { childList: true, subtree: true });
})();
