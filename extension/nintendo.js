// Read only the US order list. Never open order details or transmit order numbers.
(() => {
  const clean = (s) => s.replace(/\s+/g, " ").trim();
  const excluded =
    /\b(?:memberships?|vouchers?|subscriptions?|gift cards?|eshop cards?|prepaid cards?|funds|renewals?|free trials?|season pass|expansion pass|upgrade packs?|dlc|add[- ]?on content|downloadable content|virtual currency|v-bucks|minecoins|amiibo|merchandise|keychains?|plush|t-shirts?|soundtrack|demo|refunded|canceled|cancelled)\b|^Nintendo Switch Online\b/i;
  function snapshot() {
    const rows = new Map();
    for (const a of document.querySelectorAll('a[href*="/orders/"]')) {
      if (
        !/^\/(?:us\/)?orders\/[^/]+\/?$/.test(a.pathname) ||
        rows.has(a.pathname)
      )
        continue;
      let row = a.parentElement;
      while (row && !/purchase type\s*:/i.test(row.textContent))
        row = row.parentElement;
      if (
        !row ||
        (row.textContent.match(/purchase type\s*:/gi) || []).length !== 1
      )
        continue;
      rows.set(a.pathname, row);
    }
    return rows;
  }
  function classify(row) {
    const text = clean(row.innerText);
    if (!/purchase type\s*:\s*digital\s+Nintendo Switch(?: 2)?\b/i.test(text))
      return null;
    const art = row.querySelector('img[alt="Product art" i]');
    let title = row.querySelector('[class*="sc-4551e98b-7"]');
    for (
      let node = art;
      !title && node && node !== row;
      node = node.parentElement
    ) {
      const sibling = node.nextElementSibling;
      if (sibling && clean(sibling.innerText || "")) title = sibling;
    }
    const name = clean(
      title?.textContent ||
        row.innerText
          .split(/Order number\s*:\s*#?\s*[\w-]+/i)[1]
          ?.split(/View details/i)[0] ||
        "",
    );
    if (
      !name ||
      name.length > 300 ||
      /order number|purchase type|view details/i.test(name)
    )
      throw Error(
        "A digital order could not be read. Check Nintendo’s page layout and retry.",
      );
    return excluded.test(name) ? null : name;
  }
  function more() {
    return [...document.querySelectorAll('button,[role="button"]')].find(
      (b) =>
        b.getClientRects().length &&
        (/^\+?\s*load more$/i.test(clean(b.textContent)) ||
          b.className?.toString().includes("LoggedInOrders_loadMoreButton")),
    );
  }
  const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  async function scan(port, active) {
    let previous = -1;
    while (active()) {
      let rows,
        button,
        stable = 0,
        last = -1;
      const deadline = Date.now() + 30000;
      while (active()) {
        if (!/^\/us\/orders\/?$/.test(location.pathname))
          throw Error("Keep the Nintendo Orders page open during sync.");
        rows = snapshot();
        button = more();
        const ready =
          rows.size > Math.max(0, previous) &&
          !button?.disabled &&
          button?.getAttribute("aria-busy") !== "true" &&
          button?.getAttribute("aria-disabled") !== "true";
        stable = ready && last === rows.size ? stable + 1 : 0;
        last = rows.size;
        if (stable >= (button ? 2 : 5)) break;
        if (Date.now() > deadline)
          throw Error(
            previous < 0
              ? "No orders loaded. Sign in and select All or Digital on Nintendo Orders."
              : "Load more stalled. Check the Nintendo tab and retry.",
          );
        await wait(250);
      }
      if (!active()) return;
      port.postMessage({ count: rows.size });
      if (!button) {
        const digital = [...document.querySelectorAll("button")]
          .map((b) => clean(b.textContent).match(/^Digital\s*\(([\d,]+)\)$/i))
          .find(Boolean);
        const entries = [...rows.values()];
        const loaded = entries.filter((row) =>
          /purchase type\s*:\s*digital/i.test(row.textContent),
        ).length;
        if (digital && Number(digital[1].replaceAll(",", "")) > loaded)
          throw Error(
            "Some digital orders are missing. Select All or Digital on Nintendo Orders and retry.",
          );
        const games = entries.map(classify).filter(Boolean);
        if (!games.length)
          throw Error(
            "No eligible digital Switch titles were found. Check that the Digital orders are visible.",
          );
        port.postMessage({ games, count: rows.size });
        return;
      }
      previous = rows.size;
      button.click();
    }
  }
  let running = false;
  chrome.runtime.onConnect.addListener((port) => {
    if (port.name !== "nintendoOrders" || port.sender?.id !== chrome.runtime.id)
      return;
    if (running) {
      port.postMessage({ error: "Nintendo sync is already running." });
      return;
    }
    running = true;
    let active = true;
    port.onDisconnect.addListener(() => {
      active = false;
    });
    scan(port, () => active)
      .catch((e) => {
        if (active) port.postMessage({ error: e.message });
      })
      .finally(() => {
        running = false;
      });
  });
})();
