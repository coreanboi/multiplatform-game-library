const local = chrome.storage.local;
const note = (id, text) => ($(id).textContent = text);
const format = "multiplatform-game-library/v1";
function validateBackup(file) {
  const invalid = () => {
    throw Error("Invalid or unsupported library backup.");
  };
  const object = (v) => v && typeof v === "object" && !Array.isArray(v);
  if (file?.format !== format || !object(file.libraries)) invalid();
  const output = {};
  for (const [store, row] of Object.entries(file.libraries)) {
    if (
      !platforms.includes(store) ||
      !object(row) ||
      !Array.isArray(row.games) ||
      !row.games.length ||
      typeof row.date !== "string"
    )
      invalid();
    const titles = new Map();
    for (const game of row.games) {
      if (typeof game !== "string" || !key(game) || titles.has(key(game)))
        invalid();
      titles.set(key(game), game);
    }
    const record = { games: row.games, date: row.date };
    if (row.excluded !== undefined) {
      if (
        !Array.isArray(row.excluded) ||
        row.excluded.some((k) => typeof k !== "string" || titles.has(k))
      )
        invalid();
      record.excluded = row.excluded;
    }
    if (row.appIds !== undefined) {
      if (store !== "Steam" || !object(row.appIds)) invalid();
      for (const [id, title] of Object.entries(row.appIds)) {
        if (
          !/^\d+$/.test(id) ||
          typeof title !== "string" ||
          !titles.has(key(title))
        )
          invalid();
      }
      record.appIds = row.appIds;
    }
    output[store] = record;
  }
  if (!Object.keys(output).length) invalid();
  return output;
}
$("#backup").onclick = async () => {
  try {
    const saved = await local.get(platforms);
    const libraries = Object.fromEntries(
      platforms
        .filter((p) => saved[p]?.games?.length)
        .map((p) => [p, saved[p]]),
    );
    if (!Object.keys(libraries).length) throw Error("Save a library first.");
    const file = { format, created: new Date().toISOString(), libraries };
    validateBackup(file);
    const link = document.createElement("a");
    link.href = URL.createObjectURL(
      new Blob([JSON.stringify(file, null, 2)], { type: "application/json" }),
    );
    link.download = "GameLibrary-" + file.created.slice(0, 10) + ".json";
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 30000);
    note(
      "#backupNote",
      "Backup prepared for " + Object.keys(libraries).length + " platforms.",
    );
  } catch (e) {
    note("#backupNote", e.message);
  }
};
$("#restore").onclick = () => $("#file").click();
$("#file").onchange = async (e) => {
  const file = e.target.files[0];
  e.target.value = "";
  if (!file) return;
  try {
    if (file.size > 32 * 1024 * 1024) throw Error("Backup is too large.");
    const records = validateBackup(JSON.parse(await file.text()));
    const summary = Object.entries(records)
      .map(([p, r]) => p + " · " + r.games.length + " titles")
      .join("\n");
    if (
      !confirm(
        "Replace these libraries with the backup? Other platforms and sync settings stay unchanged. Unsaved edits will be lost.\n\n" +
          summary,
      )
    )
      return;
    await local.set(records);
    location.reload();
  } catch (e) {
    note(
      "#backupNote",
      e instanceof SyntaxError
        ? "Invalid JSON. Choose a library backup."
        : e.message,
    );
  }
};
const checks = [];
for (const store of Object.keys(stores)) {
  const label = document.createElement("label"),
    box = document.createElement("input");
  box.type = "checkbox";
  box.value = store;
  checks.push(box);
  label.append(box, store);
  $("#sources").append(label);
}
async function showSchedule(initial = false) {
  const saved = await local.get(null);
  const schedule = saved.schedule || { minutes: 1440, stores: [] };
  if (initial) {
    $("#interval").value = schedule.minutes;
    for (const box of checks) box.checked = schedule.stores.includes(box.value);
  }
  const alarm = await chrome.alarms?.get("library-refresh");
  $("#runNow").disabled = !schedule.stores.length;
  note(
    "#next",
    !schedule.stores.length
      ? "Off"
      : alarm
        ? "Next run · " + new Date(alarm.scheduledTime).toLocaleString()
        : "Waiting for schedule",
  );
  note(
    "#results",
    Object.keys(stores)
      .filter((p) => saved["result_" + p])
      .map((p) => p + " · " + saved["result_" + p])
      .join("\n"),
  );
}
async function send(msg) {
  const response = await chrome.runtime.sendMessage(msg);
  if (!response?.ok)
    throw Error(
      response?.error || "Could not contact the extension. Reload and retry.",
    );
  await showSchedule();
}
$("#schedule").onsubmit = async (e) => {
  e.preventDefault();
  try {
    const selected = checks.filter((c) => c.checked).map((c) => c.value);
    await send({
      type: "configure",
      minutes: $("#interval").valueAsNumber,
      stores: selected,
    });
    note(
      "#syncNote",
      selected.length ? "Schedule saved." : "Auto-sync disabled.",
    );
  } catch (err) {
    note("#syncNote", err.message);
  }
};
$("#runNow").onclick = async () => {
  $("#runNow").disabled = true;
  note("#syncNote", "Syncing saved selection…");
  try {
    await send({ type: "syncNow" });
    note("#syncNote", "Finished. Check the results below.");
  } catch (err) {
    note("#syncNote", err.message);
  } finally {
    await showSchedule();
  }
};
chrome.storage.onChanged.addListener(async (changes) => {
  if (Object.keys(changes).some((k) => k.startsWith("result_")))
    await showSchedule();
  if (!platforms.some((p) => changes[p])) return;
  const selected = $("select").value;
  const clean =
    $("textarea").value === (data[selected]?.games.join("\n") || "");
  data = await local.get(platforms);
  if (clean) edit();
  for (const [i, p] of Object.keys(stores).entries()) {
    const card = document.querySelectorAll("article")[i];
    if (card && data[p])
      card.querySelector("div").textContent =
        data[p].games.length + " · " + data[p].date;
  }
  $("#exportEpic").disabled = !data["Epic Games"]?.games.length;
  search();
});
showSchedule(true);

async function displayVersion() {
  const version = chrome.runtime.getManifest().version;
  const { updateInfo } = await local.get("updateInfo");
  const available = updateInfo?.installed === version && updateInfo.available;
  $("#version").textContent = available
    ? "Update available · v" + updateInfo.version
    : "v" + version;
  $("#newVersion").hidden = !available;
  if (available)
    $("#newVersion").href =
      updateInfo.repo +
      "/raw/refs/heads/main/downloads/Multiplatform-Game-Library-" +
      updateInfo.version +
      "-Edge.zip";
}
if (chrome.runtime?.getManifest) {
  displayVersion();
  chrome.storage.onChanged.addListener((c) => {
    if (c.updateInfo) displayVersion();
  });
  $("#checkVersion").onclick = async () => {
    const btn = $("#checkVersion");
    btn.disabled = true;
    btn.textContent = "Checking…";
    try {
      if (!(await chrome.runtime.sendMessage({ type: "checkUpdate" })))
        throw Error();
      await displayVersion();
      btn.textContent = $("#newVersion").hidden ? "Up to date" : "Check again";
    } catch {
      btn.textContent = "Check failed · Retry";
    } finally {
      btn.disabled = false;
    }
  };
}
