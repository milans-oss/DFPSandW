// Fixed public My Maps feed. Return only a lookup of matched city labels.
function clean(s = "") {
  return s
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/gi, "$1")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/<br\s*\/?\s*>/gi, "\n")
    .replace(/<[^>]*>/g, "")
    .replace(/&amp;/g, "&")
    .replace(/&(?:apos|#39);/g, "'")
    .replace(/&quot;/g, '"')
    .trim();
}
function key(n, s) {
  let h = 2166136261;
  for (const a of (n + "|" + s).toLowerCase().replace(/[^a-z0-9|]/g, ""))
    h = Math.imul(h ^ a.charCodeAt(0), 16777619);
  return (h >>> 0).toString(16);
}
export function parseKml(xml) {
  const cities = new Map();
  for (const [, p] of xml.matchAll(
    /<Placemark\b[^>]*>([\s\S]*?)<\/Placemark>/gi,
  )) {
    const fields = new Map();
    const add = (label, value) =>
      fields.set(label.toLowerCase().replace(/[^a-z]/g, ""), clean(value));
    for (const line of clean(
      p.match(/<description>([\s\S]*?)<\/description>/i)?.[1],
    ).split("\n")) {
      const i = line.indexOf(":");
      if (i > 0) add(line.slice(0, i), line.slice(i + 1));
    }
    for (const [, label, value] of p.matchAll(
      /<(?:Simple)?Data\s+name=["']([^"']+)["'][^>]*>([\s\S]*?)<\/(?:Simple)?Data>/gi,
    ))
      add(label, value);
    const city = fields.get("city"),
      state = fields.get("state") || fields.get("stateut");
    const name =
      fields.get("centrename") ||
      fields.get("centername") ||
      clean(p.match(/<name>([\s\S]*?)<\/name>/i)?.[1]);
    if (!name || !state || !city || !/^[\p{L}\p{M} .()'-]{2,60}$/u.test(city))
      continue;
    const id = key(name, state);
    cities.set(
      id,
      cities.has(id) && cities.get(id)?.toLowerCase() !== city.toLowerCase()
        ? null
        : city,
    );
  }
  return Object.fromEntries([...cities].filter(([, v]) => v));
}
export default async function handler(req, res) {
  try {
    const r = await fetch(
      "https://www.google.com/maps/d/kml?mid=1emHRY2bC0SkQEJkYZslr-NpNtyPAXE0&forcekml=1",
      { signal: AbortSignal.timeout(7500) },
    );
    if (!r.ok) throw Error();
    const cities = parseKml(await r.text());
    if (!Object.keys(cities).length) throw Error();
    res.setHeader(
      "Cache-Control",
      "public, s-maxage=21600, stale-while-revalidate=86400",
    );
    res.status(200).json(cities);
  } catch {
    res.status(503).json({});
  }
}
