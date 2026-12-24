const updateAlarm = "extension-version";
const installed = chrome.runtime.getManifest().version;
function newer(candidate, current) {
  if (!/^\d+\.\d+\.\d+$/.test(candidate)) return false;
  const parts = current.split(".").map(Number);
  for (const [i, n] of candidate.split(".").map(Number).entries())
    if (n !== parts[i]) return n > parts[i];
  return false;
}
async function checkUpdate() {
  // The updater writes a new local manifest only after all files are staged.
  const disk = await fetch(chrome.runtime.getURL("manifest.json"), {
    cache: "no-store",
  })
    .then((r) => r.json())
    .catch(() => null);
  if (
    disk &&
    newer(disk.version, installed) &&
    !busy &&
    !(await chrome.runtime.getContexts({ contextTypes: ["TAB"] })).length
  ) {
    chrome.runtime.reload();
    return;
  }
  const response = await fetch(
    "https://api.github.com/repositories/1508231565/contents/downloads/latest.json?ref=main",
    {
      credentials: "omit",
      cache: "no-store",
      signal: AbortSignal.timeout(12000),
    },
  );
  if (!response.ok) throw Error("Version check unavailable");
  const { content, html_url } = await response.json();
  const { version } = JSON.parse(atob(content));
  if (typeof version !== "string" || !/^\d+\.\d+\.\d+$/.test(version))
    throw Error("Invalid version");
  const repo = html_url.split("/blob/")[0];
  if (
    !/^https:\/\/github\.com\/[a-z0-9-]+\/multiplatform-game-library$/i.test(
      repo,
    )
  )
    throw Error();
  const available = newer(version, installed);
  await chrome.storage.local.set({
    updateInfo: { installed, version, available, repo },
  });
  await chrome.action.setBadgeBackgroundColor({ color: "#176358" });
  await chrome.action.setBadgeText({ text: available ? "NEW" : "" });
}
async function startChecks() {
  if (!(await chrome.alarms.get(updateAlarm)))
    await chrome.alarms.create(updateAlarm, { periodInMinutes: 360 });
  await checkUpdate().catch(() => {});
}
chrome.runtime.onInstalled.addListener(startChecks);
chrome.runtime.onStartup.addListener(startChecks);
chrome.alarms.onAlarm.addListener((alarm) => {
  if (alarm.name === updateAlarm) checkUpdate().catch(() => {});
});
chrome.runtime.onMessage.addListener((msg, sender, reply) => {
  if (
    msg.type !== "checkUpdate" ||
    sender.url !== chrome.runtime.getURL("library.html")
  )
    return;
  checkUpdate().then(
    () => reply(true),
    () => reply(false),
  );
  return true;
});
