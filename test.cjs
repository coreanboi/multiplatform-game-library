const { chromium } = require("playwright");
const assert = require("node:assert/strict");
async function test() {
  const path = __dirname + "/extension";
  let handle;
  require("node:vm").runInNewContext(
    require("node:fs").readFileSync(path + "/worker.js", "utf8"),
    {
      importScripts() {},
      chrome: {
        action: { onClicked: { addListener() {} } },
        runtime: {
          onMessage: {
            addListener(fn) {
              handle = fn;
            },
          },
        },
      },
      AbortSignal,
      fetch: async (url) => {
        const payload = JSON.parse(new URL(url).searchParams.get("input_json"));
        return Response.json({
          response: {
            store_items: [
              {
                appid: payload.ids[0].appid,
                type: 0,
                name:
                  payload.context.language === "english" ? "Portal" : "포탈",
              },
            ],
          },
        });
      },
    },
  );
  const message = {
    type: "catalogNames",
    id: "400",
    languages: ["english", "koreana"],
  };
  assert.equal(
    handle(message, { url: "https://store.steampowered.com/app/401/" }),
    undefined,
  );
  const names = await new Promise((resolve) =>
    assert.equal(
      handle(
        message,
        { url: "https://store.steampowered.com/app/400/" },
        resolve,
      ),
      true,
    ),
  );
  assert.deepEqual([...names], ["Portal", "포탈"]);
  const ctx = await chromium.launchPersistentContext("", {
    executablePath: process.env.CHROMIUM,
    headless: true,
  });
  try {
    await ctx.addInitScript(() => {
      window.chrome.storage = {
        local: {
          get: async () => JSON.parse(localStorage.games || "{}"),
          set: async (d) =>
            (localStorage.games = JSON.stringify({
              ...JSON.parse(localStorage.games || "{}"),
              ...d,
            })),
        },
        onChanged: { addListener() {} },
      };
    });
    const page = await ctx.newPage();
    page.setDefaultTimeout(4000);
    page.on("dialog", (d) => d.accept());
    page.on("pageerror", console.error);
    let owned = [],
      epicMode = "ok";
    await ctx.route("**/*", (r) => {
      if (r.request().method() === "OPTIONS")
        return r.fulfill({
          status: 204,
          headers: {
            "Access-Control-Allow-Origin": "https://library.test",
            "Access-Control-Allow-Credentials": "true",
            "Access-Control-Allow-Headers": "x-requested-with",
            "Access-Control-Allow-Methods": "GET",
          },
        });
      const host = new URL(r.request().url()).hostname;
      if (host === "accounts.epicgames.com" && epicMode === "redirect")
        return r.fulfill({
          status: 302,
          headers: {
            location: "https://www.epicgames.com/id/login",
            "Access-Control-Allow-Origin": "https://library.test",
            "Access-Control-Allow-Credentials": "true",
          },
        });
      if (host === "library.test")
        return r.fulfill({ path: path + new URL(r.request().url()).pathname });
      const body = {
        "api.steampowered.com": JSON.stringify({
          response: {
            store_items: [
              { appid: 400, type: 0, name: "Portal" },
              { appid: 401, type: 4, name: "DLC" },
            ],
          },
        }),
        "www.gog.com": JSON.stringify({
          products: [{ title: "Portal" }],
          totalPages: 1,
        }),
        "www.nintendo.com": "<main></main>",
        "accounts.epicgames.com":
          epicMode === "html"
            ? "<html>Login</html>"
            : JSON.stringify(
                epicMode === "empty"
                  ? { orders: [] }
                  : !new URL(r.request().url()).searchParams.has(
                        "nextPageToken",
                      )
                    ? {
                        orders: [
                          {
                            status: "CAPTURED",
                            items: [{ description: "Hades" }],
                          },
                        ],
                        nextPageToken: "A+B/==&",
                      }
                    : {
                        orders: [
                          {
                            status: "COMPLETED",
                            items: [{}, { description: "HADES™" }],
                          },
                        ],
                        nextPageToken: epicMode === "repeat" ? "A+B/==&" : null,
                      },
              ),
        "store.steampowered.com": r.request().url().includes("dynamicstore")
          ? JSON.stringify({ rgOwnedApps: owned })
          : '<div id="appHubAppName">Hades™</div>',
        "store.epicgames.com": "<main><h1>Portal</h1></main>",
      }[host];
      return body
        ? r.fulfill({
            headers: {
              "Access-Control-Allow-Origin": "https://library.test",
              "Access-Control-Allow-Credentials": "true",
            },
            body,
            contentType: "text/html; charset=utf-8",
          })
        : r.abort();
    });
    await page.goto("https://library.test/library.html");
    await page.getByText("Sync", { exact: true }).first().click();
    await page.getByText(/zero owned apps/).waitFor();
    owned = [400, 401];
    for (let i = 0; i < 3; i++) {
      await Promise.all([
        page.waitForEvent("load"),
        page.locator("button").filter({ hasText: "Sync" }).nth(i).click(),
      ]);
    }
    await page.getByText("2 of 2 titles").waitFor();
    assert.equal(
      await page.evaluate(() => matches("Portal 2", data).length),
      0,
    );
    const saved = await page.evaluate(() => localStorage.games);
    for (const [mode, message] of [
      ["redirect", /requested account access/],
      ["empty", /zero orders/],
      ["repeat", /repeated page token/],
      ["html", /did not return an order list/],
    ]) {
      epicMode = mode;
      await page.getByText("Sync", { exact: true }).nth(2).click();
      await page.getByText(message).waitFor();
      assert.equal(await page.evaluate(() => localStorage.games), saved);
    }
    await page.click("#duplicates");
    assert.equal(await page.locator("li").count(), 1);
    assert.equal(await page.locator("li").textContent(), "Portal Steam · GOG");
    assert.deepEqual(
      await page
        .locator("li a")
        .evaluateAll((nodes) => nodes.map((a) => a.href)),
      Array(2).fill("https://store.steampowered.com/app/400/"),
    );
    await page.click("#single");
    assert.equal(await page.locator("li").count(), 1);
    assert.equal(await page.locator("li").textContent(), "Hades Epic Games");
    const epicLinks = await page
      .locator("li a")
      .evaluateAll((nodes) => nodes.map((a) => a.href));
    assert.equal(epicLinks.length, 2);
    assert.equal(epicLinks[0], epicLinks[1]);
    assert.equal(new URL(epicLinks[0]).searchParams.get("q"), "Hades");
    const browse = await ctx.newPage();
    for (const ambiguous of [true, false]) {
      await browse.goto(epicLinks[0]);
      await browse.setContent(
        '<a href="/p/hades"><h2>Hades</h2></a><a href="/p/hades-ii"><h2>Hades II</h2></a>' +
          (ambiguous ? '<a href="/p/other"><h2>Hades</h2></a>' : ""),
      );
      await browse.addScriptTag({ path: path + "/match.js" });
      await browse.addScriptTag({ path: path + "/epic-link.js" });
      if (ambiguous) {
        await browse.waitForTimeout(1300);
        assert.equal(browse.url(), epicLinks[0]);
        await browse.goto("about:blank");
      } else
        await browse.waitForURL("https://store.epicgames.com/en-US/p/hades", {
          timeout: 5000,
        });
    }
    await browse.close();
    await page.click("#all");
    const [download] = await Promise.all([
      page.waitForEvent("download"),
      page.click("#exportEpic"),
    ]);
    assert.equal(download.suggestedFilename(), "EpicGamesLibrary.txt");
    assert.equal(
      require("node:fs").readFileSync(await download.path(), "utf8"),
      "Hades",
    );
    const orders = await page.evaluate(async () => {
      const original = window.fetch,
        tokens = [];
      try {
        window.fetch = async (url, options) => {
          const params = new URL(url).searchParams;
          if (
            params.has("start") ||
            params.get("sortDir") !== "DESC" ||
            params.get("sortBy") !== "DATE" ||
            options.credentials !== "include" ||
            options.headers["x-requested-with"] !== "XMLHttpRequest"
          )
            throw Error("incorrect request");
          tokens.push(params.get("nextPageToken"));
          const first = tokens.length === 1;
          return Response.json({
            orders: first
              ? Array.from({ length: 10 }, (_, i) => ({
                  items: [{ description: "Game " + i }],
                }))
              : [
                  {
                    items: [
                      { description: "GAME-2" },
                      { description: "Crystal Valley" },
                    ],
                  },
                ],
            nextPageToken: first
              ? "ab+/=&"
              : tokens.length === 2
                ? "cursor2"
                : null,
          });
        };
        return [await epicOrders(), tokens];
      } finally {
        window.fetch = original;
      }
    });
    assert.deepEqual(orders[1], [null, "ab+/=&", "cursor2"]);
    assert.equal(orders[0].length, 11);
    assert.equal(orders[0][0], "Crystal Valley");
    const account = await ctx.newPage();
    await account.goto("https://accounts.epicgames.com/account/transactions");
    await account.evaluate(() => {
      window.chrome.runtime = {
        id: "demo",
        onMessage: {
          addListener(fn) {
            window.recv = fn;
          },
        },
      };
    });
    await account.addScriptTag({ path: path + "/purchases.js" });
    await page.exposeFunction("readRows", () =>
      account.evaluate(() => {
        let result;
        window.recv("readPurchases", { id: "demo" }, (v) => (result = v));
        return result;
      }),
    );
    await page.evaluate(() => {
      window.chrome.tabs = {
        query: async () => [{ id: 1 }],
        sendMessage: () => window.readRows(),
      };
    });
    await account.setContent(
      "<div>2001년 1월 1일</div><div>구매됨</div><div>Crystal Valley</div><div>- US$0.00</div><div>Epic Games Store</div><div>환불됨</div><div>Excluded</div><div>Epic Games Store</div>",
    );
    await page.click("#manual summary");
    await page.click("#readEpic");
    await page.waitForFunction(
      (n) => document.querySelector("textarea").value.split("\n").length === n,
      2,
    );
    assert.equal(await page.inputValue("textarea"), "Hades\nCrystal Valley");
    await account.setContent(
      "<div>Purchased</div><div>Crystal Valley</div><div>Epic Games Store</div><span>구매됨</span><span>예시 게임!</span><span>- US$0.00</span><span>Epic Games Store</span>",
    );
    await page.click("#readEpic");
    await page.waitForFunction(
      (n) => document.querySelector("textarea").value.split("\n").length === n,
      3,
    );
    assert.equal(
      await page.inputValue("textarea"),
      "Hades\nCrystal Valley\n예시 게임!",
    );
    assert.equal(await page.evaluate(() => localStorage.games), saved);
    await Promise.all([page.waitForEvent("load"), page.click("#save")]);
    const updated = JSON.parse(await page.evaluate(() => localStorage.games));
    assert.equal(updated["Epic Games"].games.length, 3);
    for (const store of ["Steam", "GOG"])
      assert.deepEqual(updated[store], JSON.parse(saved)[store]);
    const shop = await ctx.newPage();
    await shop.goto("https://www.nintendo.com/us/orders/?srsltid=example");
    await shop.setContent(
      '<button>Digital (7)</button><main></main><button id="more">Load more</button>',
    );
    await shop.evaluate(() => {
      window.chrome.runtime = {
        id: "test",
        onConnect: {
          addListener(fn) {
            window.scan = fn;
          },
        },
      };
      let id = 0;
      function row(name, type = "Digital") {
        id++;
        document
          .querySelector("main")
          .insertAdjacentHTML(
            "beforeend",
            `<article><div><div>March 01, 2001</div><div>$1.00</div><div>Purchase type: ${type}</div><div>Nintendo Switch</div>Order number: ${id}</div><div><div><img alt="Product art"></div><strong>${name}</strong></div><a href="/us/orders/${id}">View details</a></article>`,
          );
      }
      row("Nintendo Switch Online Individual Membership");
      row("Mario Shirt", "Physical");
      row("Sunrise: Musical Adventure Pack");
      window.clicks = 0;
      const button = document.querySelector("#more");
      button.onclick = () => {
        button.disabled = true;
        setTimeout(() => {
          if (++window.clicks === 1) {
            row("Nintendo Switch Game Vouchers");
            row("Hades");
            button.disabled = false;
          } else {
            row("HADES™");
            row("Nintendo eShop Gift Card");
            row("Mystery add-on");
            button.remove();
          }
        }, 150);
      };
    });
    await shop.addScriptTag({ path: path + "/nintendo.js" });
    await shop.exposeFunction("postResult", (msg) =>
      page.evaluate((m) => window.onResult(m), msg),
    );
    await page.exposeFunction("connectShop", () =>
      shop.evaluate(() =>
        window.scan({
          sender: { id: "test" },
          name: "nintendoOrders",
          onDisconnect: { addListener() {} },
          postMessage: window.postResult,
        }),
      ),
    );
    await page.evaluate(() => {
      chrome.tabs = {
        query: async () => [
          { id: 2, url: "https://www.nintendo.com/us/orders/?srsltid=example" },
        ],
        connect: () => ({
          onDisconnect: { addListener() {} },
          disconnect() {},
          onMessage: {
            addListener(fn) {
              window.onResult = fn;
              window.connectShop();
            },
          },
        }),
      };
    });
    await page.getByText("Sync", { exact: true }).nth(3).click();
    await page.locator("#reviewNintendo").waitFor({ timeout: 18000 });
    assert.equal(await shop.evaluate(() => window.clicks), 2);
    assert.deepEqual(
      await page.locator("#reviewNintendo label").allTextContents(),
      ["HADES™", "Mystery add-on", "Sunrise: Musical Adventure Pack"],
    );
    await page.getByLabel("Mystery add-on").uncheck();
    await Promise.all([
      page.waitForEvent("load"),
      page.click("#confirmNintendo"),
    ]);
    const nsaved = JSON.parse(await page.evaluate(() => localStorage.games));
    assert.equal(nsaved.Nintendo.games.length, 2);
    for (const store of ["Steam", "GOG", "Epic Games"])
      assert.deepEqual(nsaved[store], updated[store]);
    await page.click("#duplicates");
    await page.getByText("Epic Games · Nintendo").waitFor();
    await shop.evaluate(() => {
      document.querySelector("button").textContent = "Digital (9)";
      window.postResult = (msg) => {
        if (msg.error) window.incomplete = msg.error;
      };
      window.scan({
        sender: { id: "test" },
        name: "nintendoOrders",
        onDisconnect: { addListener() {} },
        postMessage: window.postResult,
      });
    });
    await shop.waitForFunction(
      () => window.incomplete?.includes("missing"),
      null,
      { timeout: 12000 },
    );
    await shop.close();
    await page.click("#backups summary");
    const [backup] = await Promise.all([
      page.waitForEvent("download"),
      page.click("#backup"),
    ]);
    const file = await backup.path();
    const raw = require("node:fs").readFileSync(file);
    const exported = JSON.parse(raw);
    assert.deepEqual(exported.libraries, nsaved);
    assert(exported.libraries.Nintendo.excluded.includes("mysteryaddon"));
    const invalid = JSON.parse(raw);
    invalid.libraries.Steam.games = [42];
    await page.setInputFiles("#file", {
      name: "invalid.json",
      mimeType: "application/json",
      buffer: Buffer.from(JSON.stringify(invalid)),
    });
    await page.getByText(/Invalid or unsupported library backup/).waitFor();
    assert.deepEqual(
      JSON.parse(await page.evaluate(() => localStorage.games)),
      nsaved,
    );
    await page.evaluate(() => {
      localStorage.games = JSON.stringify({
        PlayStation: { games: ["Journey"], date: "now" },
      });
    });
    await Promise.all([
      page.waitForEvent("load"),
      page.setInputFiles("#file", {
        name: "library.json",
        mimeType: "application/json",
        buffer: raw,
      }),
    ]);
    const restored = JSON.parse(await page.evaluate(() => localStorage.games));
    assert.deepEqual(restored, {
      ...nsaved,
      PlayStation: { games: ["Journey"], date: "now" },
    });
    await page.evaluate(() => {
      chrome.runtime = {
        sendMessage: async (msg) => {
          window.requested = msg;
          await chrome.storage.local.set({ schedule: msg });
          return { ok: true };
        },
      };
    });
    await page.click("#automatic summary");
    await page.locator('#sources input[value="Steam"]').check();
    await page.fill("#interval", "120");
    await page.click("#schedule .primary");
    await page.getByText("Schedule saved.").waitFor();
    assert.deepEqual(await page.evaluate(() => window.requested), {
      type: "configure",
      minutes: 120,
      stores: ["Steam"],
    });

    await page.goto("https://store.steampowered.com/app/1/");
    await page.evaluate((games) => (localStorage.games = games), saved);
    await page.addScriptTag({ path: path + "/match.js" });
    await page.addScriptTag({ path: path + "/badge.js" });
    const bubble = page.locator("#multiplatform-library button");
    await page
      .getByRole("button", { name: "Already owned · Epic Games" })
      .waitFor();
    const start = await bubble.boundingBox();
    assert(start.x < 100);
    await page.mouse.move(start.x + 25, start.y + 25);
    await page.mouse.down();
    await page.mouse.move(610, 410, { steps: 8 });
    await page.mouse.up();
    assert(Math.abs((await bubble.boundingBox()).x - 585) < 2);
    await page.waitForFunction(
      () => JSON.parse(localStorage.games).bubblePosition,
    );
    const moved = await page.evaluate(() => localStorage.games);
    await page.setViewportSize({ width: 380, height: 300 });
    await page.waitForFunction(
      () =>
        document.querySelector("#multiplatform-library").getBoundingClientRect()
          .right <= 380,
    );
    await page.setViewportSize({ width: 1280, height: 720 });
    assert.equal(JSON.parse(saved).Steam.appIds[400], "Portal");
    const checks = await page.evaluate(() => {
      const lib = {
        Steam: { games: ["Portal"], appIds: { 400: "Portal" } },
        GOG: { games: ["Portal"] },
        "Epic Games": {
          games: [
            "Sky Tower",
            "Hades II",
            "Pokémon: Violet",
            "Crystal Valley",
            "CIVILIZATION® VI",
          ],
        },
      };
      return [
        matches("포탈", lib, { appId: "400", aliases: ["Portal"] }).length,
        matches("Sky Tower 2", lib).length,
        matches("Hades 2", lib)[0]?.possible,
        matches("Pokemon Violet", lib)[0]?.possible,
        matches("Crystal Valley Deluxe Edition", lib)[0]?.possible,
        matches("civilization: vi", lib)[0]?.platform,
        matches("Portal", lib, { appId: "999" })[0]?.possible,
        matches("던전", lib, { slug: "crystal valley" })[0]?.possible,
      ];
    });
    assert.deepEqual(checks, [
      2,
      0,
      true,
      true,
      true,
      "Epic Games",
      true,
      true,
    ]);
    await page.evaluate(() => {
      history.pushState({}, "", "/app/400/");
      document.querySelector("#appHubAppName").textContent = "포탈";
    });
    await page
      .getByRole("button", { name: /Already owned · Steam · GOG/ })
      .waitFor();
    await page.goto("https://store.epicgames.com/en-US/p/portal");
    await page.evaluate((games) => (localStorage.games = games), moved);
    await page.addScriptTag({ path: path + "/match.js" });
    await page.addScriptTag({ path: path + "/badge.js" });
    await page
      .getByRole("button", { name: /Already owned · Steam · GOG/ })
      .waitFor();
    assert(Math.abs((await bubble.boundingBox()).x - 585) < 2);
    async function product(title) {
      await page.evaluate((t) => {
        history.pushState({}, "", "/en-US/p/" + t.replaceAll(" ", "-"));
        document.querySelector("h1").textContent = t;
      }, title);
    }
    await bubble.click();
    const shortWidth = (await bubble.boundingBox()).width;
    assert.deepEqual(await bubble.locator(".chip").allTextContents(), [
      "Steam",
      "GOG",
    ]);
    const longTitle = "Paper Skies: A Long Example Adventure";
    await product(longTitle + "소유");
    await page.getByRole("button", { name: /No saved match/ }).waitFor();
    await bubble.click();
    assert.equal(await bubble.locator(".game").innerText(), longTitle);
    assert((await bubble.boundingBox()).width > shortWidth);
    await page.setViewportSize({ width: 280, height: 460 });
    assert(await bubble.evaluate((b) => b.scrollWidth <= b.clientWidth));
    await page.setViewportSize({ width: 1280, height: 720 });
    await product("Hades Deluxe Edition");
    await page
      .getByRole("button", { name: /Possible match · Epic Games/ })
      .waitFor();
    await product("Hades 2");
    await page.getByRole("button", { name: /No saved match/ }).waitFor();
    assert((await bubble.boundingBox()).width < 65);
    await bubble.click();
    await page.getByText("No saved match").waitFor();
    await page.evaluate(() => history.pushState({}, "", "/en-US/browse"));
    await bubble.waitFor({ state: "detached" });
    console.log("Passed");
  } finally {
    await ctx.close();
  }
}
test();
