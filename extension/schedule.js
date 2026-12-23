const alarmName = "library-refresh";
const sources = {
  Steam: steam,
  GOG: async () => ({ games: await gogPages() }),
  "Epic Games": async () => ({ games: await epicOrders() }),
  Nintendo: async () => ({ games: await backgroundNintendo() }),
};
async function backgroundNintendo() {
  const url = "https://www.nintendo.com/us/orders/";
  const { id } = await chrome.tabs.create({ url, active: false });
  try {
    for (let attempt = 0; attempt < 40; attempt++) {
      await new Promise((r) => setTimeout(r, 750));
      const tab = await chrome.tabs.get(id);
      if (tab.status !== "complete") continue;
      if (!tab.url?.startsWith(url)) break;
      return await scanNintendo(id);
    }
    throw Error("Sign in on Nintendo Orders and retry.");
  } finally {
    const tab = await chrome.tabs.get(id).catch(() => null);
    if (tab && !tab.active && tab.url === url && !tab.pendingUrl)
      await chrome.tabs.remove(id).catch(() => {});
  }
}
async function ensureSchedule(reset = false) {
  const { schedule } = await chrome.storage.local.get("schedule");
  if (!schedule?.stores.length) {
    await chrome.alarms.clear(alarmName);
    return;
  }
  const alarm = await chrome.alarms.get(alarmName);
  if (reset || alarm?.periodInMinutes !== schedule.minutes) {
    await chrome.alarms.create(alarmName, {
      periodInMinutes: schedule.minutes,
    });
  }
}
async function configure(minutes, stores) {
  if (
    !Number.isInteger(minutes) ||
    minutes < 15 ||
    minutes > 43200 ||
    !Array.isArray(stores) ||
    !stores.every((s) => Object.hasOwn(sources, s))
  )
    throw Error("Invalid interval or platform.");
  const schedule = {
    minutes,
    stores: [...new Set(stores)],
    revision: crypto.randomUUID(),
  };
  await chrome.storage.local.set({ schedule });
  await ensureSchedule(true);
}
let busy = false;
async function runSchedule() {
  if (busy) throw Error("An automatic sync is already running.");
  busy = true;
  try {
    const { schedule } = await chrome.storage.local.get("schedule");
    if (!schedule) return;
    for (const store of schedule.stores) {
      if (
        (await chrome.storage.local.get("schedule")).schedule?.revision !==
        schedule.revision
      )
        return;
      const statusKey = "result_" + store;
      try {
        const { games, appIds, missing } = await sources[store]();
        if (
          !games.length ||
          games.some((g) => typeof g !== "string" || !key(g))
        )
          throw Error("Incomplete import");
        const current = await chrome.storage.local.get([store, "schedule"]);
        if (current.schedule?.revision !== schedule.revision) return;
        const prev = current[store] || { games: [] };
        const ignored = new Set(prev.excluded || []);
        const merged = new Map(prev.games.map((g) => [key(g), g]));
        const count = merged.size;
        for (const game of games) {
          const k = key(game);
          if (!merged.has(k) && !ignored.has(k)) merged.set(k, game.trim());
        }
        const date = new Date().toLocaleString();
        const next = { ...prev, date, games: [...merged.values()] };
        if (appIds) {
          next.appIds = { ...prev.appIds };
          for (const [id, title] of Object.entries(appIds)) {
            if (merged.has(key(title)))
              next.appIds[id] = merged.get(key(title));
          }
        }
        const note = missing ? " · " + missing + " unresolved" : "";
        await chrome.storage.local.set({
          [store]: next,
          [statusKey]: date + " · " + (merged.size - count) + " added" + note,
        });
      } catch {
        await chrome.storage.local.set({
          [statusKey]:
            new Date().toLocaleString() +
            " · Failed. Check sign-in and try manual sync.",
        });
      }
    }
  } finally {
    busy = false;
  }
}
chrome.alarms.onAlarm.addListener((a) => {
  if (a.name === alarmName) runSchedule().catch(console.warn);
});
chrome.runtime.onStartup.addListener(() => ensureSchedule());
chrome.runtime.onInstalled.addListener(() => ensureSchedule());
chrome.runtime.onMessage.addListener((msg, sender, reply) => {
  if (sender.url !== chrome.runtime.getURL("library.html")) return;
  if (!["configure", "syncNow"].includes(msg?.type)) return;
  const task =
    msg.type === "configure"
      ? configure(msg.minutes, msg.stores)
      : runSchedule();
  task.then(
    () => reply({ ok: true }),
    (err) => reply({ error: err.message }),
  );
  return true;
});
