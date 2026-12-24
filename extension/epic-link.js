// Only resolve searches explicitly opened from a library link.
(() => {
  const page = new URL(location.href);
  if (page.hash !== "#mgl-open" || !/^\/en-US\/browse\/?$/.test(page.pathname))
    return;
  const title = key(page.searchParams.get("q") || "");
  if (!title) return;
  const start = Date.now();
  let last = "";
  const timer = setInterval(() => {
    if (location.href !== page.href || Date.now() - start > 7000) {
      clearInterval(timer);
      return;
    }
    const paths = new Set();
    for (const link of document.querySelectorAll("a[href] h2")) {
      const a = link.closest("a");
      if (
        a.origin === location.origin &&
        /^\/(?:en-US\/)?p\/[a-z0-9_-]+\/?$/i.test(a.pathname) &&
        key(link.textContent) === title
      )
        paths.add(a.pathname.replace(/^\/en-US/, "").replace(/\/$/, ""));
    }
    const candidate = paths.size === 1 ? [...paths][0] : "";
    if (candidate && candidate === last) {
      clearInterval(timer);
      location.replace("/en-US" + candidate);
    }
    last = candidate;
  }, 400);
})();
