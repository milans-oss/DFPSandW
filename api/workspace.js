import { get, put } from "@vercel/blob";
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
// Self-reported display name used only for edit history.
const label = (x) =>
  String(x ?? "")
    .replace(/[\u0000-\u001f\u007f]/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 40) || "Team member";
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
                (j || str(c.name)) &&
                (!c.founder ||
                  ["name", "text", "phone"].every((k) => str(c.founder[k]))) &&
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
function changes(old, data) {
  const out = [];
  data.forEach((b, i) => {
    for (const key of ["people", "notes", "tasks", "centres", "orgs"]) {
      const map = (rows) => new Map(rows.map((x, j) => [x.id ?? j, x]));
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
// Best-effort brute-force brake. Counts reset every minute and per server instance.
const attempts = new Map();
const slot = (kind) => kind + ":" + Math.floor(Date.now() / 60000);
const blocked = (kind, max) => (attempts.get(slot(kind)) || 0) >= max;
function miss(kind) {
  const key = slot(kind);
  if (!attempts.has(key))
    for (const k of attempts.keys()) if (k.startsWith(kind + ":")) attempts.delete(k);
  attempts.set(key, (attempts.get(key) || 0) + 1);
}
export default async function handler(req, res) {
  res.setHeader("Cache-Control", "private, no-store");
  const fail = (status, error) => res.status(status).json({ error });
  try {
    const {
      DFP_TEAM_PASSWORD: team,
      DFP_PASSWORD: password,
      BLOB_READ_WRITE_TOKEN: token,
    } = process.env;
    if (
      !token ||
      !team ||
      team.length < 12 ||
      !password ||
      password.length < 12 ||
      team === password
    )
      return fail(503, "Complete Vercel setup using README.md, then redeploy.");
    if (req.method === "GET") return res.json({ ready: true });
    if (
      req.method !== "POST" ||
      !req.headers["content-type"]?.startsWith("application/json")
    )
      return fail(400, "Expected JSON");
    const { op, scope, pass, name, data, version } = req.body || {};
    const secret = createHmac("sha256", token)
      .update(JSON.stringify(["dfp-v2", team, password]))
      .digest();
    let who,
      unlocked = false,
      exp = Math.floor(Date.now() / 1000) + 43200;
    if (op === "login") {
      if (blocked("team", 20))
        return fail(429, "Too many attempts. Please wait one minute.");
      if (!matches(pass, team)) {
        miss("team");
        return fail(403, "Incorrect team password.");
      }
      who = label(name);
    } else {
      try {
        const { payload: p } = await jwtVerify(
          (req.headers.authorization || "").replace(/^Bearer /, ""),
          secret,
          { algorithms: ["HS256"], issuer: "dfp", audience: "workspace" },
        );
        who = label(p.sub);
        unlocked = p.unlocked === true;
        exp = p.exp;
      } catch {
        return fail(401, "Session ended. Reload and enter the team password.");
      }
    }
    const issue = (flag) =>
      new SignJWT({ unlocked: flag })
        .setProtectedHeader({ alg: "HS256" })
        .setSubject(who)
        .setExpirationTime(exp)
        .setIssuer("dfp")
        .setAudience("workspace")
        .setIssuedAt()
        .sign(secret);
    if (op === "login")
      return res.json({ name: who, access: await issue(false), exp });
    if (op === "unlock") {
      if (blocked("private", 6)) return fail(429, "Please wait one minute.");
      if (!matches(pass, password)) {
        miss("private");
        return fail(403, "Incorrect password.");
      }
      return res.json({ access: await issue(true) });
    }
    const priv = scope === "private";
    if (priv ? !unlocked : scope !== "shared")
      return fail(403, "Private access required.");
    const path = "dfp/v1/" + scope + ".json";
    const item = await get(path, { access: "private", useCache: false, token });
    if (item && item.statusCode !== 200) throw Error();
    if (item && !item.blob.etag) throw Error("Missing ETag");
    const current = item
      ? await new Response(item.stream).json()
      : {
          version: "0",
          data: Array.from({ length: priv ? 3 : 2 }, blank),
          events: [],
        };
    if (op === "read")
      return res.json({ version: current.version, data: current.data });
    if (op === "history") return res.json({ events: current.events });
    if (op !== "save" || !valid(data, priv))
      return fail(400, "Invalid workspace data.");
    if (current.version !== version)
      return fail(
        409,
        "Someone else saved first. Copy your edits, then refresh and reapply them.",
      );
    const size = (x) => Buffer.byteLength(JSON.stringify(x));
    if (size(data) > 1500000)
      return fail(413, "Workspace size limit reached. Contact the owner.");
    const event = {
      by: who,
      at: Date.now(),
      changes: changes(current.data, data),
    };
    const events = [event, ...current.events].slice(0, 100);
    while (events.length > 1 && size(events) > 1750000) events.pop();
    const next = randomUUID();
    try {
      await put(path, JSON.stringify({ version: next, data, events }), {
        token,
        access: "private",
        addRandomSuffix: false,
        contentType: "application/json",
        allowOverwrite: !!item,
        ...(item ? { ifMatch: item.blob.etag } : {}),
      });
    } catch (e) {
      if (/precondition|already exists|etag/i.test(e.name + " " + e.message))
        return fail(
          409,
          "Another save arrived. Copy your edits, then refresh.",
        );
      throw e;
    }
    return res.json({ version: next });
  } catch (e) {
    console.error("Workspace request failed", e.name);
    return fail(503, "Storage unavailable. Check the private Blob connection.");
  }
}
