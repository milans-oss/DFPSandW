import { get, head, put } from "@vercel/blob";
import { jwtVerify, SignJWT } from "jose";
import {
  createHmac,
  createHash,
  timingSafeEqual,
  randomUUID,
} from "node:crypto";
const hash = (s) => createHash("sha256").update(s).digest();
const matches = (input, secret) =>
  typeof input === "string" && timingSafeEqual(hash(input), hash(secret));
const DAY = 86400;
// Tells the owner exactly which Vercel setting is missing. Never reveals values.
function setupProblem({ password, token }) {
  const fix = " Then redeploy and open the main project address.";
  if (!token)
    return (
      "Storage token missing. In Vercel open Storage → your Blob store → Projects → ⋯ → Update Project Connection and tick “Add a read-write token env var”." +
      fix
    );
  if (!password)
    return (
      "DFP_PASSWORD is missing. Add it in Settings → Environment Variables for Production." +
      fix
    );
  if (password.length < 8)
    return "DFP_PASSWORD is too short. Use at least 8 characters." + fix;
  return "";
}
const blank = () => ({
  notes: [],
  tasks: [],
  centres: [],
  orgs: [],
  people: [],
});
const safe = (x) => typeof x === "string" && /^[a-zA-Z0-9_-]{1,64}$/.test(x);
const str = (x) => typeof x === "string";
function valid(data, priv) {
  try {
    return (
      Array.isArray(data) &&
      data.length === (priv ? 3 : 2) &&
      data.every((b, i) => {
        const ids = new Set();
        function record(x) {
          if (!safe(x.id) || ids.has(x.id)) return false;
          ids.add(x.id);
          return true;
        }
        return (
          (b.schools === undefined ||
            b.schools.every(
              (x) =>
                record(x) &&
                typeof x.best === "boolean" &&
                str(x.name) &&
                str(x.state) &&
                str(x.details) &&
                (x.best ||
                  ["stage", "visit", "scheduled", "reached"].every((k) =>
                    str(x[k]),
                  )),
            )) &&
          b.people.every(str) &&
          (priv || !b.people.length) &&
          b.notes.every(
            (n) =>
              record(n) &&
              str(n.text) &&
              str(n.title) &&
              Number.isInteger(n.p) &&
              Number.isFinite(n.d),
          ) &&
          b.tasks.every(
            (t) =>
              record(t) &&
              str(t.text) &&
              (t.link === "" || t.link == null || safe(t.link)) &&
              (t.d == null || Number.isFinite(t.d)),
          ) &&
          [b.centres, b.orgs].every((rows, j) =>
            rows.every(
              (c) =>
                record(c) &&
                str(c.ngo) &&
                ["pm", "cost", "supply", "issues"].every(
                  (k) => c[k] === undefined || str(c[k]),
                ) &&
                (!c.hasContact || typeof c.hasContact === "boolean") &&
                (j || str(c.name)) &&
                (!c.founder ||
                  ["name", "text"].every((k) => str(c.founder[k]))) &&
                c.history.every(
                  (h) =>
                    str(h.text) &&
                    Number.isFinite(h.d) &&
                    (!h.kind || str(h.kind)),
                ),
            ),
          )
        );
      })
    );
  } catch {
    return false;
  }
}
// Keep legacy contacts out of public reads, history and client-controlled saves.
function redact(obj) {
  return JSON.parse(
    JSON.stringify(obj, (key, val) => {
      if (key === "founder" && val)
        return { name: val.name || "", text: val.text || "", phone: "" };
      if (["phone", "email", "contact", "contacts", "hasContact"].includes(key))
        return undefined;
      return val;
    }),
  );
}
function contactFor(current, i, o) {
  return (
    current.contacts?.[i + ":" + o.id] ??
    (o.founder?.phone || o.founder?.email || "")
  );
}
function publicData(current) {
  const clean = redact(current.data);
  clean.forEach((b, i) =>
    b.orgs.forEach(
      (o, j) =>
        (o.hasContact = !!contactFor(current, i, current.data[i].orgs[j])),
    ),
  );
  return clean;
}
function changes(old, data) {
  const out = [];
  data.forEach((b, i) => {
    for (const key of [
      "people",
      "notes",
      "tasks",
      "centres",
      "orgs",
      "schools",
    ]) {
      const map = (rows = []) => new Map(rows.map((x, j) => [x.id ?? j, x]));
      const a = map(old[i][key]),
        z = map(b[key]);
      const label =
        ["South", "West", "Personal"][i] +
        " · " +
        {
          people: "Person",
          notes: i === 2 ? "Feedback" : "Note",
          tasks: i === 2 ? "To-do" : "Reminder",
          centres: "Centre",
          orgs: "NGO",
          schools: "School",
        }[key];
      for (const id of new Set([...a.keys(), ...z.keys()])) {
        let before = a.get(id),
          after = z.get(id);
        if (JSON.stringify(before) !== JSON.stringify(after))
          out.push({ label, before, after });
      }
      if (
        key === "tasks" &&
        [...a.keys()].filter((id) => z.has(id)).join() !==
          [...z.keys()].filter((id) => a.has(id)).join()
      )
        out.push({
          label: label + " order",
          before: old[i].tasks.map((t) => t.text).join(" → "),
          after: b.tasks.map((t) => t.text).join(" → "),
        });
    }
  });
  return out;
}
const refused = (e) =>
  /precondition|already exists|etag/i.test(e?.name + " " + e?.message);
const missing = (e) => /not ?found/i.test(e?.name + " " + e?.message);
const pause = (ms) => new Promise((done) => setTimeout(done, ms));
// Reads a workspace file. For saves, the ETag comes from head(), the blob's own
// metadata, which is what ifMatch compares against. The ETag on a download
// response can differ from it, so every conditional write would be refused.
async function load(path, priv, token, forSave) {
  let meta = null;
  if (forSave)
    try {
      meta = await head(path, { token });
    } catch (e) {
      if (!missing(e)) throw e;
    }
  const item = await get(path, { access: "private", useCache: false, token });
  if (item && item.statusCode !== 200) throw Error("Read failed");
  return {
    exists: !!item,
    // A blob that head() and get() disagree about is mid-write: try again.
    settled: !forSave || !!meta === !!item,
    etag: meta?.etag,
    current: item
      ? await new Response(item.stream).json()
      : {
          version: "0",
          data: Array.from({ length: priv ? 3 : 2 }, blank),
          events: [],
        },
  };
}
// Best-effort brute-force brake. Counts reset every minute and per server instance.
const attempts = new Map();
const slot = (kind) => kind + ":" + Math.floor(Date.now() / 60000);
const blocked = (kind, max) => (attempts.get(slot(kind)) || 0) >= max;
function miss(kind) {
  const key = slot(kind);
  if (!attempts.has(key))
    for (const k of attempts.keys())
      if (k.startsWith(kind + ":")) attempts.delete(k);
  attempts.set(key, (attempts.get(key) || 0) + 1);
}
export default async function handler(req, res) {
  res.setHeader("Cache-Control", "private, no-store");
  const fail = (status, error) => res.status(status).json({ error });
  try {
    const { DFP_PASSWORD: password, BLOB_READ_WRITE_TOKEN: token } =
      process.env;
    const problem = setupProblem({ password, token });
    if (problem) return fail(503, problem);
    if (req.method === "GET") return res.json({ ready: true });
    if (
      req.method !== "POST" ||
      !req.headers["content-type"]?.startsWith("application/json")
    )
      return fail(400, "Expected JSON");
    const { op, scope, pass, data, version } = req.body || {};
    const secret = createHmac("sha256", token)
      .update(JSON.stringify(["dfp-v4", password]))
      .digest();
    const now = Math.floor(Date.now() / 1000);
    const who = "Workspace visitor";
    const priv = scope === "private";
    const contactOp = ["contact", "updateContact", "exportContacts"].includes(
      op,
    );
    if (op === "unlock" || contactOp) {
      if (blocked("private", 6)) return fail(429, "Please wait one minute.");
      if (!matches(pass, password)) {
        miss("private");
        return fail(403, "Incorrect password.");
      }
      if (op === "unlock") {
        const exp = now + DAY / 2;
        const access = await new SignJWT({ unlocked: true })
          .setProtectedHeader({ alg: "HS256" })
          .setExpirationTime(exp)
          .setIssuer("dfp")
          .setAudience("workspace")
          .setIssuedAt()
          .sign(secret);
        return res.json({ access, exp });
      }
    }
    if (priv && !contactOp) {
      try {
        const { payload } = await jwtVerify(
          (req.headers.authorization || "").replace(/^Bearer /, ""),
          secret,
          { algorithms: ["HS256"], issuer: "dfp", audience: "workspace" },
        );
        if (!payload.unlocked) throw Error();
      } catch {
        return fail(403, "Private access required.");
      }
    } else if (scope !== "shared") return fail(400, "Invalid scope.");
    const { region, id, value } = req.body;
    if (
      contactOp &&
      (![0, 1].includes(region) || (op !== "exportContacts" && !safe(id)))
    )
      return fail(400, "Invalid selection.");
    const path = "dfp/v1/" + scope + ".json";
    if (["read", "history", "contact", "exportContacts"].includes(op)) {
      const { current } = await load(path, priv, token, false);
      if (contactOp) {
        const rows = current.data[region].orgs.map((o) => ({
          id: o.id,
          ngo: o.ngo,
          founder: o.founder?.name || "",
          contact: contactFor(current, region, o),
        }));
        if (op === "exportContacts") {
          const b = current.data[region],
            key = (x) => x.trim().replace(/\s+/g, " ").toLowerCase();
          return res.json({
            rows: rows.map((x, j) => ({
              ...x,
              org: b.orgs[j],
              kids: b.centres.filter((c) => key(c.ngo) === key(x.ngo)),
            })),
          });
        }
        const row = rows.find((o) => o.id === id);
        if (!row) return fail(404, "Refresh and select the NGO again.");
        return res.json({ value: row.contact, version: current.version });
      }
      if (op === "history")
        return res.json({
          events: priv ? current.events : redact(current.events),
        });
      return res.json({
        version: current.version,
        data: priv ? current.data : publicData(current),
      });
    }
    const updating = op === "updateContact";
    if (
      updating
        ? !str(value) || value.length > 250
        : op !== "save" || !valid(data, priv)
    )
      return fail(400, "Invalid workspace data.");
    const size = (x) => Buffer.byteLength(JSON.stringify(x));
    if (!updating && size(data) > 1500000)
      return fail(413, "Workspace size limit reached. Contact the owner.");
    // Every save writes a new random version, so a matching version means
    // nobody else has saved since this device last read. The ETag only guards
    // the moment between this read and the write; if storage refuses it, read
    // again and retry instead of failing the save.
    for (let attempt = 0; ; attempt++) {
      const { current, etag, exists, settled } = await load(
        path,
        priv,
        token,
        true,
      );
      if (current.version !== version)
        return fail(
          409,
          "Someone else saved first. Copy your edits, then refresh and reapply them.",
        );
      // After three refused conditional writes with no other save in between,
      // write without the ETag. The version check above still applies.
      const guarded = exists && attempt < 3;
      if (!settled || (guarded && !etag)) {
        if (attempt >= 3) throw Error("Storage did not settle");
        await pause(200 + Math.random() * 300);
        continue;
      }
      let nextData = data,
        contacts;
      if (!priv) {
        contacts = { ...current.contacts };
        current.data.forEach((b, i) =>
          b.orgs.forEach((o) => {
            const contact = contactFor(current, i, o);
            if (contact) contacts[i + ":" + o.id] = contact;
          }),
        );
        if (updating) {
          if (!current.data[region].orgs.some((o) => o.id === id))
            return fail(404, "NGO missing.");
          contacts[region + ":" + id] = value.trim();
          nextData = current.data;
        } else {
          for (const [i, b] of current.data.entries()) {
            if (b.schools && !data[i].schools) data[i].schools = b.schools;
            const ids = new Set(data[i].orgs.map((o) => o.id));
            if (b.orgs.some((o) => !ids.has(o.id)))
              return fail(400, "Cannot remove NGO profiles.");
          }
        }
        nextData = redact(nextData);
        if (size(nextData) + size(contacts) > 1500000)
          return fail(413, "Workspace size limit reached.");
      }
      const event = {
        by: who,
        at: Date.now(),
        changes: changes(priv ? current.data : redact(current.data), nextData),
      };
      const events = (
        updating ? current.events : [event, ...current.events]
      ).slice(0, 100);
      while (events.length > 1 && size(events) > 1750000) events.pop();
      const next = randomUUID();
      try {
        await put(
          path,
          JSON.stringify({
            version: next,
            data: nextData,
            contacts,
            events: priv ? events : redact(events),
          }),
          {
            token,
            access: "private",
            addRandomSuffix: false,
            contentType: "application/json",
            allowOverwrite: exists,
            ...(guarded ? { ifMatch: etag } : {}),
          },
        );
        if (attempt) console.warn("Save went through on attempt", attempt + 1);
        return res.json({ version: next });
      } catch (e) {
        if (!refused(e)) throw e;
        if (attempt >= 3)
          return fail(
            409,
            "Another save arrived. Copy your edits, then refresh.",
          );
        console.warn("Storage refused conditional write", {
          attempt: attempt + 1,
          etag,
          error: e.name,
        });
        await pause(200 + Math.random() * 300);
      }
    }
  } catch (e) {
    console.error("Workspace request failed", e.name);
    return fail(503, "Storage unavailable. Check the private Blob connection.");
  }
}
