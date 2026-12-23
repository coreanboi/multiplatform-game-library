function key(title) {
  return title
    .replace(/[™®©]/g, "")
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}+]+/gu, "");
}
function canonical(title) {
  const roman = [
    "",
    "i",
    "ii",
    "iii",
    "iv",
    "v",
    "vi",
    "vii",
    "viii",
    "ix",
    "x",
    "xi",
    "xii",
  ];
  return key(
    title
      .normalize("NFC")
      .replace(/[À-ž]/g, (c) => c.normalize("NFD").replace(/\p{M}/gu, ""))
      .replace(/&/g, " and ")
      .replace(/\b[ivx]+\b/gi, (x) =>
        roman.indexOf(x.toLowerCase()) > 1
          ? String(roman.indexOf(x.toLowerCase()))
          : x,
      ),
  );
}
function base(title) {
  return canonical(
    title.replace(
      /\b(?:(?:digital )?(?:deluxe|ultimate|complete|standard|gold|goty|game of the year|definitive|special|enhanced|collector['’]?s) edition|goty|remastered|remake)[™®)!\s]*$/i,
      "",
    ),
  );
}
// Allow one edit in longer names, never across different sequel numbers.
function near(a, b) {
  if (
    Math.min(a.length, b.length) < 9 ||
    Math.abs(a.length - b.length) > 1 ||
    String(a.match(/\d+/g)) !== String(b.match(/\d+/g))
  )
    return false;
  if (a.length > b.length) return near(b, a);
  let i = 0;
  while (i < a.length && a[i] === b[i]) i++;
  return a.slice(i + Number(a.length === b.length)) === b.slice(i + 1);
}
function matches(title, library, { appId, aliases = [], slug = "" } = {}) {
  const names = [title, ...aliases].filter(key);
  const exact = new Set(names.map(key)),
    normalized = new Set(names.map(canonical));
  const bases = names.map(base).filter(Boolean);
  const result = [];
  for (const [platform, record] of Object.entries(library)) {
    if (!record?.games?.length) continue;
    const byId = appId && platform === "Steam" && record.appIds?.[appId];
    if (byId) {
      result.push({ platform, game: byId, reason: "Steam app ID" });
      continue;
    }
    const hit = record.games.find((g) => exact.has(key(g)));
    if (hit) {
      const conflict =
        platform === "Steam" &&
        appId &&
        Object.values(record.appIds || {}).includes(hit);
      result.push({
        platform,
        game: hit,
        possible: conflict,
        reason: conflict
          ? "Different Steam ID"
          : key(hit) === key(title)
            ? "Title"
            : "Catalog name",
      });
      continue;
    }
    const variant = record.games.find((g) => normalized.has(canonical(g)));
    if (variant) {
      result.push({
        platform,
        game: variant,
        reason: "Title variant",
        possible: true,
      });
      continue;
    }
    const related =
      record.games.find(
        (g) =>
          bases.includes(base(g)) || (slug && canonical(slug) === canonical(g)),
      ) || record.games.find((g) => bases.some((b) => near(b, base(g))));
    if (related)
      result.push({
        platform,
        game: related,
        reason: "Similar title or edition",
        possible: true,
      });
  }
  return result;
}
