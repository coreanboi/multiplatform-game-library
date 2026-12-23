(() => {
  const host = document.createElement("div");
  host.id = "multiplatform-library";
  host.style.cssText =
    "all:initial;position:fixed;width:max-content;z-index:2147483647;max-width:calc(100vw - 16px)";
  const root = host.attachShadow({ mode: "open" });
  root.innerHTML = `<style>
button{
  box-sizing:border-box;width:max-content;max-width:min(560px,100vw - 16px);
  max-height:calc(100dvh - 16px);overflow:auto;
  font:14px/1.4 system-ui,"Malgun Gothic",sans-serif;text-align:left;color:#f6f8fd;
  background:linear-gradient(135deg,#1c2330,#111621);border:1px solid #ffffff2e;
  border-radius:18px;box-shadow:0 8px 26px #0005,0 2px 5px #0002;
  padding:13px 15px 15px;cursor:grab;touch-action:none;user-select:none;
}
button:hover{border-color:#ffffff60}
button:active{cursor:grabbing}
button:focus-visible{outline:3px solid var(--tone);outline-offset:2px}
header{display:flex;align-items:center;gap:8px;color:var(--tone)}
i{display:grid;place-items:center;flex:none;width:28px;height:28px;border-radius:50%;background:color-mix(in srgb,var(--tone) 13%,#141923)}
svg{width:18px;height:18px;stroke:currentColor;fill:none;stroke-width:2.2;stroke-linecap:round;stroke-linejoin:round}
strong{font-weight:700;font-size:14px}
.chevron{margin-left:auto;padding-left:8px;color:#acb8ce;width:15px}
[aria-expanded=true] .chevron{transform:scaleY(-1)}
.game{display:block;margin-top:8px;font-weight:600;font-size:16px;letter-spacing:-.2px;overflow-wrap:anywhere;word-break:keep-all;text-wrap:balance}
.chips{display:flex;flex-wrap:wrap;gap:6px;margin-top:11px}
.chip{font-size:12px;font-weight:650;border-radius:8px;padding:5px 10px;white-space:nowrap;color:var(--ink);background:color-mix(in srgb,var(--ink) 12%,#111824);border:1px solid color-mix(in srgb,var(--ink) 25%,transparent)}
small{display:block;margin-top:10px;font-size:12px;color:#c2cde0;overflow-wrap:anywhere}
small b{display:block;margin-top:6px;font-weight:500}
small:empty,.chips:empty,[aria-expanded=false] .game,[aria-expanded=false] small,button.compact :is(strong,.chevron,.chips){display:none}
button.compact{padding:5px;border-radius:50%}
.compact i{width:42px;height:42px;box-shadow:inset 0 0 0 2px var(--tone)}
.compact i svg{width:25px;height:25px}
</style>
<button type="button">
<header><i><svg viewBox="0 0 24 24" aria-hidden="true"><path/></svg></i><strong></strong>
<svg class="chevron" viewBox="0 0 20 20" aria-hidden="true"><path d="M5 8l5 5 5-5"/></svg></header>
<span class="game"></span><div class="chips"></div><small></small></button>`;
  const colors = {
    Steam: "#88ceff",
    "Epic Games": "#e2e8f3",
    Nintendo: "#ff969d",
    GOG: "#d4acff",
    PlayStation: "#9dafff",
  };
  function chips(box, names) {
    box.replaceChildren();
    for (const name of names) {
      const chip = document.createElement("span");
      chip.className = "chip";
      chip.style.setProperty("--ink", colors[name] || "#dbebff");
      chip.textContent = name;
      box.append(chip);
    }
  }
  const button = root.querySelector("button");
  let library,
    position,
    last,
    drag,
    moved = false,
    expanded = false,
    state;
  const icons = {
    owned: ["#ff995e", "M12 3 22 21H2Z M12 10v4 M12 17.5v.1"],
    possible: ["#ffd367", "M8 8a4 4 0 1 1 6 3.5Q12 13 12 15 M12 19v.1"],
    clear: ["#58e5a3", "M4 12l5 5L20 6"],
    empty: ["#acbed6", "M12 11v7 M12 6v.1"],
  };
  function place() {
    const w = innerWidth - host.offsetWidth - 16,
      h = innerHeight - host.offsetHeight - 16;
    host.style.left =
      8 +
      Math.max(
        0,
        Math.min(w, position?.x ?? Math.min(64, innerWidth * 0.045)),
      ) +
      "px";
    host.style.top =
      8 + Math.max(0, Math.min(h, position?.y ?? h * 0.65)) + "px";
  }
  function paint() {
    button.classList.toggle("compact", !expanded && state === "clear");

    button.setAttribute("aria-expanded", String(expanded));
    place();
  }
  button.onpointerdown = (e) => {
    if (e.button !== 0) return;
    moved = false;
    drag = {
      x: e.clientX,
      y: e.clientY,
      left: host.offsetLeft - 8,
      top: host.offsetTop - 8,
    };
    button.setPointerCapture(e.pointerId);
  };
  button.onpointermove = (e) => {
    if (!drag) return;
    const dx = e.clientX - drag.x,
      dy = e.clientY - drag.y;
    if (!moved && Math.hypot(dx, dy) < 4) return;
    moved = true;
    position = { x: drag.left + dx, y: drag.top + dy };
    place();
  };
  function persist() {
    position = { x: host.offsetLeft - 8, y: host.offsetTop - 8 };
    chrome.storage.local.set({ bubblePosition: position });
  }
  button.onpointerup = () => {
    drag = null;
    if (moved) persist();
  };
  button.onpointercancel = () => {
    drag = null;
  };
  button.onclick = (e) => {
    if (e.detail && moved) return;
    expanded = !expanded;
    paint();
  };
  button.onkeydown = (e) => {
    if (e.key === "Escape") {
      expanded = false;
      paint();
      return;
    }
    if (!e.key.startsWith("Arrow")) return;
    e.preventDefault();
    position = {
      x:
        host.offsetLeft -
        8 +
        16 * ((e.key === "ArrowRight") - (e.key === "ArrowLeft")),
      y:
        host.offsetTop -
        8 +
        16 * ((e.key === "ArrowDown") - (e.key === "ArrowUp")),
    };
    place();
    persist();
  };
  window.addEventListener("resize", place);
  function render(title, meta) {
    const hits = matches(title, library, meta);
    const owned = hits.filter((h) => !h.possible),
      maybe = hits.filter((h) => h.possible);
    const stores = Object.keys(library).filter(
      (k) => library[k]?.games?.length,
    );
    state = owned.length
      ? "owned"
      : maybe.length
        ? "possible"
        : stores.length
          ? "clear"
          : "empty";
    const headline = {
      owned: "Already owned",
      possible: "Possible match",
      clear: "No saved match",
      empty: "No libraries saved",
    }[state];
    const line = hits.length
      ? (owned.length ? owned : maybe).map((h) => h.platform).join(" · ")
      : stores.length
        ? "Checked " + stores.join(", ")
        : "Sync your games first";
    const primary = owned.length ? owned : maybe;
    const game = root.querySelector(".game");
    game.textContent = title;
    const extra = root.querySelector("small");
    extra.replaceChildren();
    chips(
      root.querySelector(".chips"),
      hits.length ? primary.map((h) => h.platform) : stores,
    );
    if (!hits.length)
      extra.textContent = stores.length
        ? "Checked saved libraries only"
        : "Sync your games first";
    // Preserve edition differences without repeating the same title per platform.
    const variants = new Map();
    for (const h of maybe) {
      if (!owned.length && key(h.game) === key(title)) continue;
      if (!variants.has(h.game)) variants.set(h.game, []);
      variants.get(h.game).push(h.platform);
    }
    for (const [name, platforms] of variants) {
      const row = document.createElement("b");
      row.textContent =
        (owned.length
          ? "Possible match · " + platforms.join(", ")
          : "In your library") +
        " — " +
        name;
      extra.append(row);
    }
    button.style.setProperty("--tone", icons[state][0]);
    root.querySelector("path").setAttribute("d", icons[state][1]);
    root.querySelector("strong").textContent = headline;
    button.title = "Drag to move · Click to toggle details";
    button.setAttribute("aria-label", headline + " · " + line);
    if (!host.isConnected) document.body.append(host);
    paint();
  }
  const catalog = new Map();
  async function check() {
    if (!library) return;
    const appId = location.pathname.match(/^\/app\/(\d+)/)?.[1];
    const product = location.pathname.match(/\/p\/([^/]+)/)?.[1];
    const steam = location.hostname === "store.steampowered.com";
    const rawTitle = document
      .querySelector(
        steam ? "#appHubAppName, .apphub_AppName, h1" : "main h1, h1",
      )
      ?.textContent.trim();
    const stripped = rawTitle
      ?.replace(/(?:소유(?:함)?|\bIn Library)$/i, "")
      .trim();
    const title =
      stripped &&
      stripped !== rawTitle &&
      !Object.values(library).some((r) => r.games?.includes(rawTitle))
        ? stripped
        : rawTitle;
    const id = location.pathname + "|" + title;
    if (last === id) return;
    last = id;
    expanded = false;
    host.remove();
    if (!title || !(steam ? appId : product)) return;
    const meta = {
      appId,
      aliases: [],
      slug: product?.replace(/-[a-f0-9]{6,8}$/i, "").replace(/-/g, " "),
    };
    if (steam) {
      const local = library.Steam?.appIds?.[appId];
      if (local) meta.aliases.push(local);
      const korean =
        /[가-힣]/.test(title) ||
        Object.values(library).some((r) =>
          r.games?.some((t) => /[가-힣]/.test(t)),
        );
      if ((!local || korean) && chrome.runtime?.sendMessage) {
        const cacheKey = appId + ":" + korean;
        if (!catalog.has(cacheKey))
          catalog.set(
            cacheKey,
            chrome.runtime
              .sendMessage({
                type: "catalogNames",
                id: appId,
                languages: korean ? ["english", "koreana"] : ["english"],
              })
              .catch(() => []),
          );
        const names = await catalog.get(cacheKey);
        if (last !== id) return;
        meta.aliases.push(...(names || []));
      }
    } else {
      for (const script of document.querySelectorAll(
        'script[type="application/ld+json"]',
      )) {
        try {
          const item = JSON.parse(script.textContent);
          if (
            ["Product", "VideoGame"].includes(item["@type"]) &&
            item.name === title &&
            typeof item.alternateName === "string"
          )
            meta.aliases.push(item.alternateName);
        } catch {}
      }
    }
    render(title, meta);
  }
  async function refresh() {
    const { bubblePosition, ...saved } = await chrome.storage.local.get(null);
    position = bubblePosition;
    library = saved;
    last = null;
    check();
  }
  chrome.storage.onChanged.addListener((changes) => {
    if (changes.bubblePosition) {
      position = changes.bubblePosition.newValue;
      place();
    }
    if (Object.keys(changes).some((k) => k !== "bubblePosition")) refresh();
  });
  refresh();
  setInterval(check, 500);
})();
