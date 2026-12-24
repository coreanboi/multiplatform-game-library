const $ = (s) => document.querySelector(s);
const stores = {
  Steam: "https://store.steampowered.com/account/",
  GOG: "https://www.gog.com/account",
  "Epic Games": "https://accounts.epicgames.com/account/transactions",
  Nintendo: "https://www.nintendo.com/us/orders/",
};
const platforms = [...Object.keys(stores), "PlayStation"];
let data = {};
function edit() {
  $("textarea").value = data[$("select").value]?.games.join("\n") || "";
}
let view = "all";
function storeLink(game, platform, text, steamIds) {
  const anchor = document.createElement("a");
  const epic = platform === "Epic Games";
  const id = steamIds.get(key(game));
  const query = encodeURIComponent(game);
  anchor.href = epic
    ? "https://store.epicgames.com/en-US/browse?q=" +
      query +
      "&sortBy=relevancy&sortDir=DESC&count=40#mgl-open"
    : id
      ? "https://store.steampowered.com/app/" + id + "/"
      : "https://store.steampowered.com/search/?term=" + query;
  anchor.textContent = text;
  anchor.target = "_blank";
  anchor.rel = "noopener noreferrer";
  anchor.title =
    (epic || id ? "Open on " : "Search on ") + platform + " · " + game;
  return anchor;
}
function search() {
  const steamIds = new Map();
  for (const [id, title] of Object.entries(data.Steam?.appIds || {})) {
    const k = key(title);
    steamIds.set(k, steamIds.has(k) ? null : id);
  }
  const groups = new Map();
  for (const [store, { games }] of Object.entries(data)) {
    for (const game of games) {
      const id = key(game);
      if (!groups.has(id)) groups.set(id, { game, stores: new Set() });
      groups.get(id).stores.add(store);
    }
  }
  const list = $("ul");
  list.replaceChildren();
  const sorted = [...groups.values()].sort((a, b) =>
    a.game.localeCompare(b.game),
  );
  const lists = {
    all: sorted,
    duplicates: sorted.filter((g) => g.stores.size > 1),
    single: sorted.filter((g) => g.stores.size === 1),
  };
  for (const [id, label] of Object.entries({
    all: "All games",
    duplicates: "Duplicates",
    single: "One platform",
  })) {
    const button = $("#" + id);
    button.textContent = label + " · " + lists[id].length;
    button.setAttribute("aria-pressed", String(view === id));
    button.onclick = () => {
      view = id;
      search();
    };
  }
  for (const { game, stores } of lists[view]) {
    const li = document.createElement("li"),
      label = document.createElement("b");
    for (const platform of stores) {
      if (label.childNodes.length) label.append(" · ");
      label.append(
        ["Steam", "Epic Games"].includes(platform)
          ? storeLink(game, platform, platform, steamIds)
          : platform,
      );
    }
    const preferred =
      stores.has("Steam") || !stores.has("Epic Games") ? "Steam" : "Epic Games";
    li.append(storeLink(game, preferred, game, steamIds), " ", label);
    if (
      li.textContent
        .toLowerCase()
        .includes($('input[type="search"]').value.toLowerCase())
    )
      list.append(li);
  }
  $("h2").textContent =
    list.childElementCount + " of " + lists[view].length + " titles";
}
async function save(store, names, sync, missing = 0, appIds, candidates = []) {
  const games = [
    ...new Map(names.map((n) => [key(n.trim()), n.trim()])).values(),
  ].filter((g) => key(g));
  if (sync && !games.length) throw Error("No titles found");
  if (
    (sync || data[store]) &&
    !confirm(
      (missing ? missing + " Steam apps could not be identified.\n" : "") +
        "Replace " +
        store +
        " with " +
        games.length +
        " titles?\n" +
        games.slice(0, 5).join("\n"),
    )
  )
    return;
  const excluded = new Set(data[store]?.excluded || []);
  for (const title of sync ? candidates : data[store]?.games || [])
    excluded.add(key(title));
  for (const title of games) excluded.delete(key(title));
  if (games.length)
    await chrome.storage.local.set({
      [store]: {
        games,
        excluded: [...excluded],
        ...(store === "Steam"
          ? {
              appIds: Object.fromEntries(
                Object.entries(appIds ?? data.Steam?.appIds ?? {}).filter(
                  ([, title]) => games.includes(title),
                ),
              ),
            }
          : {}),
        date: new Date().toLocaleString(),
      },
    });
  else await chrome.storage.local.remove(store);
  location.reload();
}
async function init() {
  data = await chrome.storage.local.get(platforms);
  delete data.bubblePosition;
  const epic = data["Epic Games"]?.games;
  $("#exportEpic").disabled = !epic?.length;
  $("#exportEpic").onclick = () => {
    const epic = data["Epic Games"].games;
    const a = document.createElement("a");
    a.href = URL.createObjectURL(
      new Blob([[...epic].sort((a, b) => a.localeCompare(b)).join("\n")], {
        type: "text/plain;charset=utf-8",
      }),
    );
    a.download = "EpicGamesLibrary.txt";
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 30000);
  };
  for (const store of platforms) {
    $("select").add(new Option(store, store));
    if (!stores[store]) continue;
    const card = document.createElement("article");
    card.innerHTML =
      '<strong></strong><div></div><a target="_blank" rel="noreferrer">Sign in ↗</a> &nbsp; <button>Sync</button>';
    card.querySelector("strong").textContent = store;
    card.querySelector("div").textContent = data[store]
      ? data[store].games.length + " · " + data[store].date
      : "No saved titles";
    card.querySelector("a").href = stores[store];
    const button = card.querySelector("button");
    button.onclick = async () => {
      button.disabled = true;
      const status = $("[role=status]");
      status.textContent = "Reading " + store + "…";
      try {
        if (store === "Steam") {
          const { games, missing, appIds } = await steam();
          await save(store, games, true, missing, appIds);
        } else if (store === "Epic Games") {
          const games = await epicOrders((page, count, unique) => {
            status.textContent =
              "Epic Games · Page " +
              page +
              " · " +
              count +
              " orders · " +
              unique +
              " unique titles";
          });
          await save(store, games, true);
        } else if (store === "Nintendo")
          await reviewNintendo(await readNintendo(status));
        else await save(store, await gogPages(), true);
        status.textContent = "";
      } catch (e) {
        status.textContent =
          store !== "GOG"
            ? store + " import failed. " + e.message
            : store +
              " import failed. Check your sign-in or paste titles manually. " +
              e.message.slice(0, 90);
      } finally {
        button.disabled = false;
      }
    };
    $("section").append(card);
  }
  $("select").onchange = edit;
  $("#save").onclick = () =>
    save($("select").value, $("textarea").value.split("\n"), false);
  $('input[type="search"]').oninput = search;
  edit();
  search();
}
init();

async function visibleEpicTitles() {
  const tabs = await chrome.tabs.query({
    url: "https://accounts.epicgames.com/account/transactions*",
  });
  if (!tabs.length)
    throw Error(
      "Open Epic Purchases in this Edge profile and wait for the list to load.",
    );
  if (tabs.length > 1)
    throw Error(
      "Keep just one Epic Purchases tab open so the correct account is imported.",
    );
  const titles = await chrome.tabs
    .sendMessage(tabs[0].id, "readPurchases")
    .catch(() => null);
  if (!titles)
    throw Error(
      "Refresh the Epic Purchases tab after updating the extension, then retry.",
    );
  if (!titles.length)
    throw Error(
      "No purchased titles detected. Check that the Korean or English purchase rows are visible.",
    );
  return titles;
}

$("#readEpic").onclick = async () => {
  const status = $("[role=status]");
  try {
    const titles = await visibleEpicTitles();
    const editor = $("textarea");
    const store = "Epic Games";
    const previous =
      $("select").value === store
        ? editor.value.split("\n")
        : data[store]?.games || [];
    if (
      $("select").value !== store &&
      editor.value !== (data[$("select").value]?.games.join("\n") || "") &&
      !confirm("Discard unsaved edits for the selected platform?")
    )
      return;
    const combined = new Map(previous.filter(key).map((t) => [key(t), t]));
    const before = combined.size;
    for (const title of titles)
      if (key(title) && !combined.has(key(title)))
        combined.set(key(title), title);
    $("select").value = store;
    editor.value = [...combined.values()].join("\n");
    $("#manual").open = true;
    status.textContent =
      combined.size -
      before +
      " new titles in the draft. Read more pages or review and click Save list.";
    editor.scrollTop = editor.scrollHeight;
  } catch (e) {
    status.textContent = e.message;
  }
};

async function readNintendo(status) {
  const tabs = (
    await chrome.tabs.query({ url: "https://www.nintendo.com/us/orders*" })
  ).filter((tab) => /^\/us\/orders\/?$/.test(new URL(tab.url).pathname));
  if (!tabs.length) {
    await chrome.tabs.create({ url: stores.Nintendo });
    throw Error(
      "Sign in on the Nintendo Orders tab, then return here and click Sync again.",
    );
  }
  if (tabs.length > 1)
    throw Error("Keep only one Nintendo Orders tab open and retry.");
  return scanNintendo(tabs[0].id, status);
}

async function reviewNintendo(names) {
  const games = [...new Map(names.map((t) => [key(t), t])).values()].sort(
    (a, b) => a.localeCompare(b),
  );
  const dialog = $("#reviewNintendo"),
    list = dialog.querySelector("div");
  list.replaceChildren();
  for (const name of games) {
    const label = document.createElement("label"),
      input = document.createElement("input");
    input.type = "checkbox";
    input.checked = true;
    input.value = name;
    label.append(input, name);
    list.append(label);
  }
  const checked = () =>
    [...list.querySelectorAll("input:checked")].map((i) => i.value);
  list.onchange = () => {
    const count = checked().length;
    $("#confirmNintendo").disabled = !count;
    $("#confirmNintendo").textContent = "Save " + count + " titles";
  };
  list.onchange();
  dialog.returnValue = "";
  const closed = new Promise((resolve) =>
    dialog.addEventListener("close", resolve, { once: true }),
  );
  dialog.showModal();
  await closed;
  if (dialog.returnValue === "save")
    await save("Nintendo", checked(), true, 0, undefined, games);
}
