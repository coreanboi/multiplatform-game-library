const assert = require("node:assert/strict");
const vm = require("node:vm");
const event = { addListener() {} };
let latest = "0.10.0",
  disk = "0.5.0",
  saved,
  badge,
  reloaded = false;
const ctx = vm.createContext({
  busy: false,
  AbortSignal,
  atob,
  chrome: {
    runtime: {
      getManifest: () => ({ version: "0.5.0" }),
      getURL: (s) => s,
      getContexts: async () => [],
      reload: () => (reloaded = true),
      onStartup: event,
      onInstalled: event,
      onMessage: event,
    },
    storage: { local: { set: (s) => (saved = s) } },
    alarms: { onAlarm: event },
    action: {
      setBadgeBackgroundColor() {},
      setBadgeText: ({ text }) => (badge = text),
    },
  },
  fetch: async (url) =>
    Response.json(
      url === "manifest.json"
        ? { version: disk }
        : {
            html_url:
              "https://github.com/example/multiplatform-game-library/blob/main/downloads/latest.json",
            content: btoa(JSON.stringify({ version: latest })),
          },
    ),
});
vm.runInContext(
  require("node:fs").readFileSync(__dirname + "/extension/updates.js", "utf8"),
  ctx,
);
(async () => {
  await ctx.checkUpdate();
  assert.equal(saved.updateInfo.available, true);
  assert.equal(badge, "NEW");
  latest = "0.4.1";
  await ctx.checkUpdate();
  assert.equal(badge, "");
  disk = "0.6.0";
  ctx.busy = true;
  await ctx.checkUpdate();
  assert(!reloaded);
  ctx.busy = false;
  await ctx.checkUpdate();
  assert(reloaded);
  console.log("Update checks passed");
})();
