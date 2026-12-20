import { createHash, randomUUID } from "node:crypto";
// Server only. The secret is never read by the browser or bundled into dist.
export const configured = () => {
  const url = process.env.SUPABASE_URL?.replace(/\/+$/, ""),
    key = process.env.SUPABASE_SECRET_KEY;
  return !!(
    url &&
    /^https:\/\/[a-z0-9-]+\.supabase\.co$/i.test(url) &&
    key &&
    (key.startsWith("sb_secret_") || key.startsWith("eyJ"))
  );
};
async function rpc(name, args = {}) {
  if (!configured()) throw Error("Database configuration missing");
  const key = process.env.SUPABASE_SECRET_KEY;
  const response = await fetch(
    process.env.SUPABASE_URL.replace(/\/+$/, "") + "/rest/v1/rpc/dfp5_" + name,
    {
      method: "POST",
      cache: "no-store",
      headers: {
        apikey: key,
        "content-type": "application/json",
        ...(key.startsWith("eyJ") ? { authorization: "Bearer " + key } : {}),
      },
      body: JSON.stringify(args),
      signal: AbortSignal.timeout(30000),
    },
  );
  if (!response.ok) {
    const e = Error("Supabase request failed");
    e.name = "SupabaseHTTP" + response.status;
    throw e;
  }
  return response.json();
}
export const initialized = () => rpc("status");
export const revision = (scope, known = null) =>
  rpc("read", { p_scope: scope, p_known: known });
export const digest = (x) => createHash("sha256").update(x).digest("hex");

// Most rows, contacts and audit entries have independent keys. The small
// manifest records original array order and preserves unknown legacy fields.
// Values stay serialized as text so JavaScript key ordering and exact strings
// are preserved across migration; there is no lossy conversion of user data.
export function encode(scope, doc) {
  const records = Object.create(null);
  const put = (key, value) => {
    records[key] = JSON.stringify(value);
    return key;
  };
  if (scope === "ai") {
    // The AI ledger is bounded and must always be updated as one unit.
    put("ledger", doc);
    return records;
  }
  const split = (prefix, rows) => {
    const seen = new Set();
    return rows.map((value, i) => {
      const id =
        value && typeof value === "object" && typeof value.id === "string"
          ? "id:" + value.id
          : "hash:" + digest(JSON.stringify(value));
      let key = prefix + ":" + id;
      if (seen.has(key)) key += ":" + i;
      while (seen.has(key)) key += ":duplicate";
      seen.add(key);
      return put(key, value);
    });
  };
  const manifest = Object.entries(doc).map(([key, value]) => {
    if (key === "data" && Array.isArray(value))
      return [
        key,
        "books",
        value.map((book, i) =>
          Object.entries(book).map(([k, v]) =>
            Array.isArray(v)
              ? [k, "rows", split("book:" + i + ":" + k, v)]
              : [k, "value", v],
          ),
        ),
      ];
    if (key === "events" && Array.isArray(value))
      return [key, "rows", split("events", value)];
    if (key === "contacts" && value && typeof value === "object")
      return [
        key,
        "contacts",
        Object.entries(value).map(([id, contact]) => [
          id,
          put("contact:" + id, contact),
        ]),
      ];
    return [key, "value", value];
  });
  put("manifest", manifest);
  return records;
}
export function decode(scope, records) {
  const get = (key) => {
    if (!Object.hasOwn(records, key)) throw Error("Database record missing");
    return JSON.parse(records[key]);
  };
  if (scope === "ai") return get("ledger");
  return Object.fromEntries(
    get("manifest").map(([key, type, value]) => [
      key,
      type === "books"
        ? value.map((book) =>
            Object.fromEntries(
              book.map(([k, t, v]) => [k, t === "rows" ? v.map(get) : v]),
            ),
          )
        : type === "rows"
          ? value.map(get)
          : type === "contacts"
            ? Object.fromEntries(value.map(([id, k]) => [id, get(k)]))
            : value,
    ]),
  );
}
export async function readDB(scope, known = null) {
  const value = await revision(scope, known);
  if (!value) {
    const e = Error("Migration required");
    e.name = "MigrationRequired";
    throw e;
  }
  if (value.unchanged) return { unchanged: true, etag: value.revision };
  return {
    exists: true,
    settled: true,
    etag: value.revision,
    records: value.records,
    current: decode(scope, value.records),
  };
}
export async function writeDB(scope, previous, current) {
  const rows = encode(scope, current),
    old = previous.records;
  const upserts = Object.fromEntries(
    Object.entries(rows).filter(([k, v]) => old[k] !== v),
  );
  const deletes = Object.keys(old).filter((k) => !Object.hasOwn(rows, k));
  const next = scope === "ai" ? randomUUID() : current.version;
  const ok = await rpc("write", {
    p_scope: scope,
    p_expected: previous.etag,
    p_next: next,
    p_upserts: upserts,
    p_deletes: deletes,
  });
  if (!ok) throw Error("precondition: concurrent database write");
}
export async function migrateDB(docs) {
  const prepared = Object.fromEntries(
    Object.entries(docs).map(([scope, doc]) => [
      scope,
      {
        revision: scope === "ai" ? randomUUID() : doc.version,
        records: encode(scope, doc),
      },
    ]),
  );
  const done = await rpc("initialize", { p_documents: prepared });
  if (!done) return false;
  // Confirm every encoded record was copied before reporting completion.
  for (const scope of Object.keys(docs)) {
    const { records } = await readDB(scope);
    const expected = prepared[scope].records;
    if (
      Object.keys(records).length !== Object.keys(expected).length ||
      Object.keys(expected).some((k) => records[k] !== expected[k])
    )
      throw Error("Migration verification failed");
  }
  return true;
}
