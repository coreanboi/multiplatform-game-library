const vm = require("node:vm"),
  fs = require("node:fs"),
  assert = require("node:assert/strict");
async function testSchedule() {
  const db = {
    Steam: { games: ["Old"] },
    Nintendo: { games: ["Mario"], excluded: ["addon"] },
    GOG: { games: ["Keep"] },
  };
  let alarm, listener;
  const store = {
    get: async (keys) =>
      Object.fromEntries([].concat(keys).map((k) => [k, db[k]])),
    set: async (values) => Object.assign(db, values),
  };
  const event = { addListener() {} };
  const env = vm.createContext({
    chrome: {
      storage: { local: store },
      runtime: { onStartup: event, onInstalled: event, onMessage: event },
      alarms: {
        get: async () => alarm,
        create: async (name, a) => (alarm = { name, ...a }),
        clear: async () => (alarm = null),
        onAlarm: {
          addListener(fn) {
            listener = fn;
          },
        },
      },
    },
    crypto: require("node:crypto"),
    console,
  });
  for (const name of ["match", "imports", "schedule"])
    vm.runInContext(
      fs.readFileSync(__dirname + "/extension/" + name + ".js", "utf8"),
      env,
    );
  const run = (s) => vm.runInContext(s, env);
  await run('configure(60,["Steam","GOG","Nintendo"])');
  assert.equal(alarm.periodInMinutes, 60);
  alarm = null;
  await run("ensureSchedule()");
  assert.equal(alarm.periodInMinutes, 60);
  await assert.rejects(run('configure(1,["Steam"])'));
  await assert.rejects(run('configure(60,["PlayStation"])'));
  run(
    'sources.Steam=async()=>({games:["Old","New","NEW™"],appIds:{1:"New"}});sources.GOG=async()=>{throw Error("signed out")};sources.Nintendo=async()=>({games:["Add-on","Hades"]})',
  );
  listener(alarm);
  while (run("busy")) await new Promise((resolve) => setImmediate(resolve));
  assert.deepEqual([...db.Steam.games], ["Old", "New"]);
  assert.equal(db.Steam.appIds[1], "New");
  assert.deepEqual([...db.Nintendo.games], ["Mario", "Hades"]);
  assert.deepEqual(db.GOG.games, ["Keep"]);
  assert.match(db.result_GOG, /Failed/);
  assert(!db["Epic Games"]);
  await run("configure(1440,[])");
  assert.equal(alarm, null);
  console.log("Schedule tests passed");
}
testSchedule();
