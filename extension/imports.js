async function request(url, credentials = "include") {
  const r = await fetch(url, {
    credentials,
    cache: "no-store",
    signal: AbortSignal.timeout(30000),
  });
  if (!r.ok) throw Error("Store returned " + r.status);
  return r;
}
async function steam() {
  const response = await request(
    "https://store.steampowered.com/dynamicstore/userdata/",
  );
  const data = await response.json().catch(() => null);
  if (!Array.isArray(data?.rgOwnedApps))
    throw Error(
      "Steam Store did not return library data. Check Edge site access for the extension.",
    );
  const ids = [
    ...new Set(
      data.rgOwnedApps.filter((id) => Number.isSafeInteger(id) && id > 0),
    ),
  ];
  if (!ids.length)
    throw Error(
      "Steam Store returned zero owned apps. Open Sign in and check the account on store.steampowered.com in this Edge profile.",
    );

  const games = [],
    appIds = {};
  let missing = 0;
  for (let i = 0; i < ids.length; i += 50) {
    const batch = ids.slice(i, i + 50);
    const input = {
      ids: batch.map((appid) => ({ appid })),
      context: { language: "english", country_code: "US", steam_realm: 1 },
    };
    const url =
      "https://api.steampowered.com/IStoreBrowseService/GetItems/v1/?input_json=" +
      encodeURIComponent(JSON.stringify(input));
    const catalog = await (await request(url, "omit")).json();
    const items = catalog.response?.store_items;
    if (!Array.isArray(items))
      throw Error("Steam catalog lookup failed. Retry later.");
    const byId = new Map(items.map((item) => [item.appid ?? item.id, item]));
    for (const id of batch) {
      const item = byId.get(id);
      if (!item?.name) missing++;
      else if (item.type === 0) {
        games.push(item.name);
        appIds[id] = item.name;
      }
    }
  }
  if (!games.length)
    throw Error(
      "Steam returned apps but no game titles. Your saved list is unchanged.",
    );
  return { games, missing, appIds };
}
async function epicOrders(progress = () => {}) {
  const names = new Map(),
    seen = new Set();
  let token = "",
    page = 0,
    orders = 0;
  do {
    const url = new URL(
      "https://accounts.epicgames.com/account/v2/payment/ajaxGetOrderHistory?count=10&sortDir=DESC&sortBy=DATE&locale=en-US",
    );
    if (token) url.searchParams.set("nextPageToken", token);
    const response = await fetch(url.href, {
      method: "GET",
      credentials: "include",
      headers: {
        accept: "application/json",
        "x-requested-with": "XMLHttpRequest",
      },
      cache: "no-store",
      redirect: "manual",
      signal: AbortSignal.timeout(30000),
    }).catch(() => {
      throw Error(
        "Cannot reach Epic. Check Edge site access for accounts.epicgames.com and retry.",
      );
    });
    if (response.type === "opaqueredirect" || response.status === 401)
      throw Error(
        "Epic requested account access. Open Sign in, confirm your transactions are visible in this Edge profile, then retry.",
      );
    if (!response.ok)
      throw Error(
        "Epic order history returned HTTP " +
          response.status +
          ". Open Transactions to check access and retry later.",
      );
    const data = await response.json().catch(() => null);
    const rows = data?.orders ?? data?.data?.orders;
    if (!Array.isArray(rows))
      throw Error(
        "Epic did not return an order list. Open Sign in and check whether Transactions loads.",
      );
    for (const order of rows) {
      if (!Array.isArray(order?.items)) continue;
      for (const item of order.items) {
        const title =
          typeof item?.description === "string" ? item.description.trim() : "";
        const id = key(title);
        if (id && !names.has(id)) names.set(id, title);
      }
    }
    orders += rows.length;
    progress(++page, orders, names.size);
    token = data.nextPageToken ?? data.data?.nextPageToken ?? "";
    if (!token && (data.hasMore === true || data.data?.hasMore === true))
      throw Error(
        "Epic reported more orders without a page token. Saved library unchanged.",
      );
    if (typeof token !== "string" || (token && seen.has(token)))
      throw Error(
        "Epic returned an invalid or repeated page token. Saved library unchanged.",
      );
    if (token) seen.add(token);
  } while (token);
  if (!names.size)
    throw Error(
      orders
        ? "No readable item descriptions. Try Read open purchases."
        : "Epic returned zero orders. Check the account on the Transactions page.",
    );
  return [...names.values()].sort((a, b) => a.localeCompare(b));
}

async function gogPages() {
  const names = [],
    seen = new Set();
  for (let page = 1; page <= 500; page++) {
    const url =
      "https://www.gog.com/account/getFilteredProducts?mediaType=1&page=" +
      page;
    const data = await (await request(url)).json();
    const rows = data.products;
    const signature = JSON.stringify(rows);
    if (!Array.isArray(rows) || seen.has(signature))
      throw Error("Unexpected store response");
    seen.add(signature);
    names.push(...rows.map((p) => p.title));
    if (!Number.isInteger(Number(data.totalPages)))
      throw Error("Missing page count");
    if (page >= Number(data.totalPages)) return names;
  }
  throw Error("Too many pages");
}

function scanNintendo(id, status) {
  return new Promise((resolve, reject) => {
    const port = chrome.tabs.connect(id, { name: "nintendoOrders" });
    port.onDisconnect.addListener(() => {
      void chrome.runtime.lastError;
      reject(
        Error("Refresh Nintendo Orders and try again. Keep the tab open."),
      );
    });
    port.onMessage.addListener((msg) => {
      if (status)
        status.textContent = "Nintendo · " + msg.count + " orders loaded";
      if (msg.error) reject(Error(msg.error));
      else if (msg.games) resolve(msg.games);
      else return;
      port.disconnect();
    });
  });
}
