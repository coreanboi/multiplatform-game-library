// Return only candidate titles. Never send raw purchase history to the library.
function purchaseTitles(text) {
  const result = new Set();
  for (const segment of text.split(/Epic Games Store/i).slice(0, -1)) {
    const rows = segment
      .replace(/(구매됨|구매 완료|Purchased|Purchase completed)/gi, "\n$1\n")
      .split(/\r?\n|\t/)
      .map((s) => s.trim())
      .filter(Boolean);
    const marker =
      /^(?:구매됨|구매 완료|Purchased|Purchase completed)(?:\s+|$)/i;
    const index = rows.findLastIndex((s) => marker.test(s));
    if (index < 0) continue;
    const title = (rows[index].replace(marker, "") || rows[index + 1] || "")
      .replace(/\s*[-−]?\s*(?:US\$|₩|\$|€|£|KRW|USD)\s*[\d.,]+.*$/i, "")
      .replace(/\s+(?:외\s*\d+(?:개)?|and \d+ more)$/i, "")
      .trim();
    if (
      title &&
      title.length <= 250 &&
      !/^[-−]?\s*(?:US\$|₩|\$|€|£|KRW|USD)|환불|refunded/i.test(title)
    )
      result.add(title);
  }
  return [...result];
}
chrome.runtime.onMessage.addListener((message, sender, reply) => {
  if (
    sender.id === chrome.runtime.id &&
    message === "readPurchases" &&
    location.pathname.startsWith("/account/transactions")
  )
    reply(purchaseTitles(document.body.innerText));
});
