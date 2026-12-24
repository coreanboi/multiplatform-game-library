importScripts("match.js", "imports.js", "schedule.js", "updates.js");
chrome.action.onClicked.addListener(() =>
  chrome.tabs.create({ url: "library.html" }),
);

// Look up only the Steam product being viewed. Never send saved library data.
chrome.runtime.onMessage.addListener((msg, sender, reply) => {
  if (msg?.type !== "catalogNames") return;
  const id = sender.url?.match(
    /^https:\/\/store\.steampowered\.com\/app\/(\d+)(?:\/|$)/,
  )?.[1];
  if (!id || id !== msg.id) return;
  async function lookup(language) {
    const payload = {
      ids: [{ appid: Number(id) }],
      context: {
        language,
        country_code: language === "koreana" ? "KR" : "US",
        steam_realm: 1,
      },
    };
    const url =
      "https://api.steampowered.com/IStoreBrowseService/GetItems/v1/?input_json=" +
      encodeURIComponent(JSON.stringify(payload));
    const r = await fetch(url, {
      credentials: "omit",
      signal: AbortSignal.timeout(4500),
    });
    const item = (await r.json()).response?.store_items?.[0];
    return String(item?.appid ?? item?.id) === id && item.type === 0
      ? item.name
      : null;
  }
  Promise.all(
    msg.languages?.includes("koreana")
      ? ["english", "koreana"].map((l) => lookup(l).catch(() => null))
      : [lookup("english").catch(() => null)],
  ).then((names) => reply(names.filter(Boolean)));
  return true;
});
