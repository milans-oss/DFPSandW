const $ = (id) => document.getElementById(id),
  esc = (x) =>
    String(x ?? "")
      .replaceAll("&", "&amp;")
      .replaceAll("<", "&lt;")
      .replaceAll(">", "&gt;")
      .replaceAll('"', "&quot;"),
  icon = (p) => '<svg viewBox="0 0 24 24">' + p + "</svg>",
  bell = icon(
    '<path d="M4 17Q6 15 6 10a6 6 0 0 1 12 0Q18 15 20 17Z M10 20q2 3 4 0M12 4V2"/>',
  );
$("find").innerHTML =
  icon('<circle cx="10" cy="10" r="7.5"/><path d="M16 16L22 22"/>') +
  "Search <kbd>⌘ K</kbd>";
const regions = ["South", "West", "Personal"],
  labels = ["General notes", "NGOs", "People", "", "Operations", "DFP 2.0"],
  fmt = (d, opt) => new Date(d).toLocaleDateString("en-GB", opt),
  day = (d) => fmt(d, { weekday: "long", day: "numeric", month: "long" }),
  date = (d) => fmt(d, { day: "numeric", month: "short" }),
  clock = (d) =>
    new Date(d)
      .toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" })
      .toLowerCase(),
  when = (n, h, m = 0) => {
    let d = new Date();
    d.setDate(d.getDate() + n);
    d.setHours(h, m, 0, 0);
    return +d;
  },
  uid = () => Math.random().toString(36).slice(2),
  personal = () => r === 2;
let r = 0,
  v = 0,
  who = [0, 0],
  limit = 2,
  filter = "",
  db,
  timer,
  draft = {};
let elevated = "",
  vault = null,
  session = 0,
  saving = 0,
  pending = Promise.resolve(),
  failure = "",
  expires = 0;
const state = {},
  delivered = new Set();
const book = () => (v === 2 ? vault[r] : D());
async function api(op, body = {}) {
  const res = await fetch("/api/workspace", {
    method: "POST",
    cache: "no-store",
    headers: {
      "content-type": "application/json",
      authorization: "Bearer " + (body.scope === "private" ? elevated : ""),
    },
    body: JSON.stringify({ op, ...body }),
  });
  const x = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = Error(x.error || "Something went wrong. Reload the page.");
    err.status = res.status;
    throw err;
  }
  return x;
}
async function boot() {
  try {
    localStorage.removeItem("dfp-access");
  } catch {}
  try {
    await loadScope("shared");
    $("login").hidden = true;
    $("workspace").hidden = false;
    render();
  } catch (e) {
    $("message").textContent = e.message;
  }
}
async function loadScope(scope, seq = session) {
  const x = await api("read", { scope });
  if (scope === "private" && seq !== session) return;
  const base = JSON.stringify(x.data);
  // base: what the server last confirmed. queued: what this tab last sent off.
  state[scope] = { base, queued: base, version: x.version };
  if (scope === "private") vault = x.data;
  else db = x.data;
}
const live = (scope) => (scope === "private" ? vault : db);
// Three-way merge of this tab's edits with edits saved elsewhere since this
// tab's last save. Returns null if both changed the same item differently.
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
function pickValue(b, m, t) {
  if (same(m, b)) return [t];
  if (same(t, b) || same(m, t)) return [m];
  return null;
}
function mergeRows(base, mine, theirs) {
  const ids = (list) => list.map((x) => x.id),
    B = new Map(base.map((x) => [x.id, x])),
    M = new Map(mine.map((x) => [x.id, x])),
    T = new Map(theirs.map((x) => [x.id, x])),
    keep = new Map();
  for (const id of new Set([...B.keys(), ...M.keys(), ...T.keys()])) {
    const pick = pickValue(B.get(id), M.get(id), T.get(id));
    if (!pick) return null;
    // Reuse this tab's own object where it is unchanged, so open editors keep working.
    if (pick[0] !== undefined)
      keep.set(id, same(M.get(id), pick[0]) ? M.get(id) : pick[0]);
  }
  const order = (list, other) =>
    ids(list)
      .filter((id) => other.has(id))
      .join("\n");
  const mineMoved = order(mine, B) !== order(base, M),
    theirsMoved = order(theirs, B) !== order(base, T);
  if (mineMoved && theirsMoved && order(mine, T) !== order(theirs, M))
    return null;
  // Follow the side that reordered. Slot the other side's additions in next to
  // the item they followed.
  const [first, second] = mineMoved ? [mine, theirs] : [theirs, mine],
    out = ids(first).filter((id) => keep.has(id)),
    placed = new Set(out);
  let prev = null;
  for (const id of ids(second)) {
    if (!keep.has(id)) continue;
    if (!placed.has(id)) {
      out.splice(prev === null ? 0 : out.indexOf(prev) + 1, 0, id);
      placed.add(id);
    }
    prev = id;
  }
  return out.map((id) => keep.get(id));
}
function merge(base, mine, theirs) {
  if (
    !Array.isArray(theirs) ||
    theirs.length !== mine.length ||
    base.length !== mine.length
  )
    return null;
  const out = [];
  for (let i = 0; i < mine.length; i++) {
    const b = base[i],
      m = mine[i],
      t = theirs[i],
      book = {};
    for (const k of new Set([b, m, t].flatMap(Object.keys))) {
      let value;
      // People are a plain list that notes point into by position, so they
      // merge only as a whole.
      if (
        ["notes", "tasks", "centres", "orgs", "schools"].includes(k) &&
        [b[k], m[k], t[k]].every(Array.isArray)
      ) {
        value = mergeRows(b[k], m[k], t[k]);
        if (!value) return null;
      } else {
        const pick = pickValue(b[k], m[k], t[k]);
        if (!pick) return null;
        value = pick[0];
      }
      if (value !== undefined) book[k] = value;
    }
    out.push(book);
  }
  return out;
}
// Writes the merged result into this tab's data in place, so lists and items
// that the page is holding on to stay the same objects.
function adopt(target, merged) {
  merged.forEach((book, i) => {
    const t = target[i];
    for (const k of Object.keys(t)) if (!(k in book)) delete t[k];
    for (const [k, value] of Object.entries(book))
      if (Array.isArray(value) && Array.isArray(t[k]))
        t[k].splice(0, t[k].length, ...value);
      else t[k] = value;
  });
}
// Brings in changes saved elsewhere. Returns false if they clash with this tab's edits.
function absorb(scope, s, latest) {
  const merged = merge(JSON.parse(s.base), live(scope), latest.data);
  if (!merged) return false;
  adopt(live(scope), merged);
  s.version = latest.version;
  s.base = JSON.stringify(latest.data);
  return true;
}
function statusLine() {
  $("status").textContent = failure
    ? "Unsaved · " + failure
    : saving
      ? "Saving…"
      : "Saved online";
  $("status").classList.toggle("late", !!failure);
}
// Sends this tab's latest data. If another tab or device saved first, merges
// their changes in and tries again, so nobody has to copy and re-enter edits.
async function push(scope, s) {
  let merged = false;
  for (let tries = 0; ; tries++) {
    if (state[scope] !== s || !live(scope)) return;
    const body = JSON.stringify(live(scope));
    if (body === s.base) break;
    try {
      s.version = (
        await api("save", { scope, data: JSON.parse(body), version: s.version })
      ).version;
      s.base = body;
    } catch (e) {
      if (e.status !== 409 || tries >= 3) throw e;
      const latest = await api("read", { scope });
      if (state[scope] !== s || !live(scope)) return;
      if (!absorb(scope, s, latest))
        throw Error(
          "Someone else changed the same item at the same time. Copy your edits, then refresh.",
        );
      s.queued = JSON.stringify(live(scope));
      merged = true;
    }
  }
  if (merged) {
    render();
    notify("Added changes saved on another device");
  }
}
function enqueue(scope) {
  const s = state[scope];
  if (!s || !live(scope) || failure) return;
  const snapshot = JSON.stringify(live(scope));
  if (s.queued === snapshot) return;
  s.queued = snapshot;
  saving++;
  statusLine();
  pending = pending
    .then(() => (failure ? undefined : push(scope, s)))
    .catch((e) => {
      failure = e.message;
      alert("Changes not saved. " + failure);
    })
    .finally(() => {
      saving--;
      statusLine();
    });
}
function save() {
  enqueue("shared");
  statusLine();
}
function keepPeople() {
  enqueue("private");
}
// When this tab comes back into view, pick up what other tabs and devices
// saved meanwhile, so it doesn't keep editing an old copy.
async function catchUp() {
  if (document.hidden || !db || saving || failure || $("modal")?.open) return;
  const seq = session;
  let changed = false;
  try {
    for (const scope of vault ? ["shared", "private"] : ["shared"]) {
      const s = state[scope];
      if (!s) continue;
      const latest = await api("read", { scope });
      if (seq !== session || state[scope] !== s || saving || failure) return;
      if (latest.version === s.version) continue;
      if (!absorb(scope, s, latest)) continue;
      s.queued = s.base;
      changed = true;
    }
  } catch {
    return;
  }
  if (changed) render();
}
document.addEventListener("visibilitychange", catchUp);
window.addEventListener("beforeunload", (e) => {
  if (saving || failure) {
    e.preventDefault();
    e.returnValue = true;
  }
});
window.addEventListener("pageshow", (e) => {
  if (e.persisted) location.reload();
});
setInterval(() => {
  if (expires && Date.now() >= expires) {
    expires = 0;
    document.body.replaceChildren("Session ended. Reload to sign in.");
    location.reload();
  }
}, 5000);
async function refreshData() {
  await pending;
  if (failure && !confirm("Discard unsaved edits and load the latest version?"))
    return;
  const seq = ++session;
  $("workspace").inert = true;
  try {
    await loadScope("shared");
    if (vault) await loadScope("private", seq);
    failure = "";
    render();
    notify("Up to date");
  } catch (e) {
    alert(e.message);
  } finally {
    $("workspace").inert = false;
  }
}
function describe(x) {
  if (typeof x === "string") return x;
  return [
    x.ngo,
    x.pm,
    x.state,
    x.stage,
    x.details,
    x.reached,
    x.scheduled,
    x.visit,
    x.cost,
    x.supply,
    x.issues,
    x.name,
    x.title,
    x.text,
    x.done ? "Completed" : "",
    x.d ? new Date(x.d).toLocaleString("en-IN") : "",
    ...Object.values(x.founder || {}),
    ...(x.history || []).map((h) => (h.kind || "Note") + " · " + h.text),
  ]
    .filter(Boolean)
    .join("\n");
}
async function historyLog() {
  const seq = session,
    priv = personal() || v === 2;
  if (priv && !vault) return gate();
  await pending;
  if (seq !== session) return;
  try {
    const { events } = await api("history", {
      scope: priv ? "private" : "shared",
    });
    if (seq !== session) return;
    pop(
      priv ? "Private edit history" : "Shared edit history",
      events
        .map(
          (e) =>
            '<section class="log"><strong>' +
            esc(e.by || e.email) +
            "</strong><br><small>" +
            new Date(e.at).toLocaleString("en-IN", {
              timeZone: "Asia/Kolkata",
            }) +
            " IST</small>" +
            e.changes
              .map(
                (c) =>
                  "<details><summary>" +
                  esc(c.label) +
                  " · " +
                  (c.before === undefined
                    ? "Added"
                    : c.after === undefined
                      ? "Deleted"
                      : "Edited") +
                  " · " +
                  esc(describe(c.after ?? c.before).slice(0, 58)) +
                  "</summary>" +
                  ["before", "after"]
                    .filter((k) => c[k] !== undefined)
                    .map(
                      (k) =>
                        '<p class="body"><b>' +
                        k.toUpperCase() +
                        "</b><br>" +
                        esc(describe(c[k])) +
                        "</p>",
                    )
                    .join("") +
                  "</details>",
              )
              .join("") +
            "</section>",
        )
        .join("") || empty("No changes yet."),
    );
  } catch (e) {
    alert(e.message);
  }
}
async function lockPeople() {
  await pending;
  if (failure) {
    if (confirm("Discard unsaved changes and lock?")) {
      failure = "";
      location.reload();
    }
    return;
  }
  session++;
  vault = null;
  expires = 0;
  elevated = "";
  delete state.private;
  who = [0, 0];
  draft = {};
  modal.close();
  modal.innerHTML = "";
  audioDialog.close();
  dismissAudio();
  window.removeItem = null;
  render();
}
function gate() {
  $("bar").innerHTML =
    '<div class="bar placeholder">People &amp; Personal</div>';
  $("foot").textContent =
    "One private password opens People in both regions and Personal.";
  $("page").innerHTML =
    '<form id="unlock"><h2>Private notes</h2><input type="password" placeholder="Private password" aria-label="Private password" autocomplete="off" required><button class="rose">Unlock</button><p id="warning" role="alert"></p></form>';
  const form = $("unlock");
  form.onsubmit = async (e) => {
    e.preventDefault();
    const seq = ++session,
      pass = form.querySelector("input").value;
    form.reset();
    form.querySelector("button").disabled = true;
    try {
      const result = await api("unlock", { pass });
      if (seq !== session) return;
      elevated = result.access;
      expires = result.exp * 1000;
      await loadScope("private", seq);
      if (seq === session) render();
    } catch (err) {
      if (seq === session) {
        $("warning").textContent = err.message;
        form.querySelector("button").disabled = false;
      }
    }
  };
}
const D = () => (personal() ? vault?.[2] : db[r]),
  taskView = () => v === 3,
  context = () => [r, v, v === 2 ? who[r] : 0].join("-"),
  btn = (txt, fn, cls = "") =>
    '<button type="button" class="' +
    cls +
    '" onclick="' +
    fn +
    '">' +
    txt +
    "</button>";
function notify(t) {
  clearTimeout(timer);
  $("toast").textContent = t;
  $("toast").hidden = false;
  timer = setTimeout(() => ($("toast").hidden = true), 3300);
}
function go(a, b) {
  session++;
  r = a;
  v = b;
  filter = "";
  pmFilter = condition = phrase = column = locationFilter = "";
  expanded.clear();
  collapsed.clear();
  limit = 2;
  render();
}
function changeRegion(a) {
  go(a, a === 2 ? 0 : personal() ? 0 : v);
}
function render() {
  document.querySelector("main").classList.toggle("wide", v === 1 || v >= 4);
  if (v === 1 || v === 4) syncOrgs();
  save();
  if (vault) keepPeople();
  $("lock").hidden = !vault;
  let b = D(),
    count = b?.tasks.filter((t) => !t.done).length;
  $("side").innerHTML =
    '<div class="box"><strong>Regions</strong>' +
    regions
      .map(
        (s, i) =>
          (i === 2 ? '</div><div class="box">' : "") +
          btn(s, "changeRegion(" + i + ")", i === r ? "selected" : ""),
      )
      .join("") +
    "</div>";
  $("tabs").innerHTML = (personal() ? [3, 0] : [0, 1, 4, 5, 2])
    .map((i) =>
      btn(
        (personal() ? (i ? "To-do" : "Feedback received") : labels[i]) +
          (i === 3 && count ? "<em>" + count + "</em>" : ""),
        "go(r," + i + ")",
        v === i ? "active" : "",
      ),
    )
    .join("");
  $("tabs").scrollLeft = 0;
  if (v === 1 || v >= 4) {
    $("foot").textContent = "";
    $("bar").innerHTML =
      '<div class="bar box"><input id="query" type="search" aria-label="Search" placeholder="' +
      (v === 5 ? "Search schools or states…" : "Search NGOs, PMs or notes…") +
      '" value="' +
      esc(filter) +
      '" oninput="filter=this.value;sheet()"></div>';
    sheet();
    return;
  }
  if ((v === 2 || personal()) && !vault) {
    gate();
    return;
  }
  if (v === 2 && !book().people.length) {
    $("bar").innerHTML =
      '<div class="bar placeholder">Private team notes</div>';
    $("page").innerHTML =
      '<div class="empty"><p>Add someone to start a notebook for ' +
      regions[r] +
      ".</p>" +
      btn("+ Add person", "addPerson()", "rose") +
      "</div>";
    $("foot").innerHTML = "Only available while unlocked";
    return;
  }
  let ph = taskView()
    ? "Add a personal task…"
    : v === 1
      ? "Find an NGO or centre…"
      : v === 2
        ? "Write a note for " + book().people[who[r]] + "…"
        : personal()
          ? "Add feedback you received…"
          : "Write a note for " + regions[r] + "…";
  $("bar").innerHTML =
    '<form class="bar box" onsubmit="event.preventDefault();quick()">' +
    (v === 1
      ? '<input type="search" id="query" placeholder="' +
        ph +
        '" value="' +
        esc(filter) +
        '" oninput="filter=this.value;collapsed.clear();sheet()">'
      : '<textarea rows="1" id="query" placeholder="' +
        esc(ph) +
        '" oninput="draft[context()]=this.value;resize()" onkeydown="if(event.key===\'Enter\'&&!event.shiftKey&&!event.isComposing){event.preventDefault();quick()}">' +
        esc(draft[context()]) +
        "</textarea>") +
    "<button>" +
    (v === 1 ? "Search" : "Add") +
    "</button></form>";
  $("query").setAttribute("aria-label", ph);
  if (v !== 1) {
    $("query").insertAdjacentHTML("afterend", voiceBtn("query"));
    resize();
  }
  if (v === 1) sheet();
  else if (taskView()) tasks();
  else notes();
}
function resize() {
  let q = $("query");
  q.style.height = "60px";
  q.style.height = q.scrollHeight + "px";
}
function quick() {
  let q = $("query"),
    text = q.value.trim();
  if (v === 1) {
    filter = text;
    sheet();
    return;
  }
  if (taskView() && personal()) {
    if (!text) {
      q.focus();
      return;
    }
    D().tasks.unshift({ id: uid(), text, d: null });
    taskFilter = "All";
    draft[context()] = "";
    render();
    $("query").focus();
    return;
  }
  if (taskView()) {
    editTask("", text);
    return;
  }
  if (!text) {
    q.focus();
    return;
  }
  let n = {
    id: uid(),
    text,
    title: "",
    p: v === 2 ? who[r] : -1,
    d: Date.now(),
  };
  book().notes.unshift(n);
  draft[context()] = "";
  render();
}
function suggest(text, reference = Date.now()) {
  let baseDate = new Date(reference),
    at = (n, h, m = 0) => {
      let d = new Date(reference);
      d.setDate(d.getDate() + n);
      d.setHours(h, m, 0, 0);
      return +d;
    };
  let line = text
    .split("\n")
    .find((x) =>
      /\b(remind me|follow[ -]?up|tomorrow|today|tonight|next week|in \d+ (?:hours?|mins?|minutes?|days?)|(?:mon|tues|wednes|thurs|fri|satur|sun)day|at \d{1,2}\s*(?:am|pm))\b/i.test(
        x,
      ),
    );
  if (!line) return;
  let rel = line.match(/\bin (\d+) (hours?|mins?|minutes?|days?)\b/i),
    m =
      line.match(/\b(\d{1,2})(?::([0-5]\d))?\s*(am|pm)\b/i) ||
      line.match(/\b([01]?\d|2[0-3]):([0-5]\d)\b/),
    w = line
      .toLowerCase()
      .match(/\b(sunday|monday|tuesday|wednesday|thursday|friday|saturday)\b/),
    d = 0;
  if (/tomorrow/i.test(line)) d = 1;
  else if (w)
    d =
      ([
        "sunday",
        "monday",
        "tuesday",
        "wednesday",
        "thursday",
        "friday",
        "saturday",
      ].indexOf(w[1]) -
        baseDate.getDay() +
        7) %
        7 || 7;
  else if (/next week/i.test(line)) d = 7;
  let h = m
    ? m[3]
      ? (+m[1] % 12) + (/pm/i.test(m[3]) ? 12 : 0)
      : +m[1]
    : /tonight/i.test(line)
      ? 20
      : 9;
  let due = at(d, h, m ? +m[2] || 0 : 0);
  if (!d && due < reference)
    due =
      m && !/today|tonight/i.test(line)
        ? at(1, h, +m[2] || 0)
        : reference + 3600000;
  if (rel)
    due =
      reference +
      Number(rel[1]) *
        60000 *
        (/^h/i.test(rel[2]) ? 60 : /^d/i.test(rel[2]) ? 1440 : 1);
  return {
    text:
      line.replace(/^\s*(?:[-•]\s*)?remind me (?:to )?/i, "").trim() || line,
    due,
  };
}
function fromNote(id) {
  let n = D().notes.find((x) => x.id === id),
    s = suggest(n.text, n.d);
  if (s && s.due < Date.now()) s.due = undefined;
  editTask("", s?.text || n.text, id, s?.due);
}
function notes() {
  let b = book(),
    p = v === 2 ? who[r] : -1,
    list = b.notes.filter((n) => n.p === p);
  $("page").innerHTML =
    (v === 2
      ? '<div class="chips">' +
        b.people
          .map((s, i) =>
            btn(
              esc(s),
              "who[r]=" + i + ";render()",
              "chip " + (p === i ? "selected" : ""),
            ),
          )
          .join("") +
        btn("+ Add person", "addPerson()", "end") +
        "</div>"
      : "") +
    (list
      .map((n) => {
        let edit = btn("Edit", "editNote('" + n.id + "')"),
          action = btn("+ To-do", "fromNote('" + n.id + "')");
        if (personal())
          return (
            '<div class="feedback" id="item' +
            n.id +
            '"><p class="body grow">' +
            esc(n.text) +
            '</p><div class="actions">' +
            edit +
            action +
            "</div></div>"
          );
        return (
          '<div class="entry" id="item' +
          n.id +
          '"><div class="line"><h2>' +
          day(n.d) +
          '</h2><div class="actions">' +
          (v === 2 ? "<small>" + clock(n.d) + "</small>" : "") +
          edit +
          "</div></div>" +
          (n.title ? "<h3>" + esc(n.title) + "</h3>" : "") +
          '<p class="body">' +
          esc(n.text) +
          "</p>" +
          "</div>"
        );
      })
      .join("") ||
      empty(
        personal() ? "Add feedback above." : "Write your first note above.",
      ));
  $("foot").innerHTML = btn(
    "Search " + (personal() ? "feedback" : "notes"),
    "searchAll(true)",
  );
}
function editNote(id) {
  let b = book(),
    n = b.notes.find((n) => n.id === id);
  form(
    personal() ? "Edit feedback" : "Edit entry",
    (personal() ? "" : field("title", "Title", n.title, "text", false)) +
      field("text", personal() ? "Feedback" : "Note", n.text, "area"),
    (o) => Object.assign(n, o),
    () => (b.notes = b.notes.filter((x) => x !== n)),
  );
}

function empty(t) {
  return '<div class="empty">' + t + "</div>";
}
function toggle(id) {
  let t = D().tasks.find((t) => t.id === id);
  t.done = !t.done;
  render();
}
let taskFilter = "All",
  moving = "";
function personalTasks() {
  const list = D().tasks,
    items = list.filter(
      (t) => taskFilter === "All" || (taskFilter === "Done" ? t.done : !t.done),
    );
  $("page").innerHTML =
    '<div class="line todoTop"><div class="actions">' +
    ["All", "Open", "Done"]
      .map((x) =>
        btn(
          x,
          "taskFilter='" + x + "';personalTasks()",
          taskFilter === x ? "chip selected" : "chip",
        ),
      )
      .join("") +
    "</div>" +
    btn("+ Scheduled task", "editTask()", "sub") +
    '</div><div id="todos">' +
    (items
      .map(
        (t) =>
          '<div class="todo" data-id="' +
          t.id +
          '" id="item' +
          t.id +
          '"><span class="handle" draggable="true" title="Drag to reorder">⋮⋮</span><input aria-label="Mark complete" type="checkbox" ' +
          (t.done ? "checked" : "") +
          " onchange=\"toggle('" +
          t.id +
          '\')"><div class="grow ' +
          (t.done ? "done" : "") +
          '" ondblclick="editTask(\'' +
          t.id +
          "')\">" +
          esc(t.text) +
          (t.d ? "<small>" + date(t.d) + " · " + clock(t.d) + "</small>" : "") +
          '</div><div class="actions">' +
          btn("↑", "moveTask('" + t.id + "',-1)", "shift") +
          btn("↓", "moveTask('" + t.id + "',1)", "shift") +
          btn("Edit", "editTask('" + t.id + "')") +
          "</div></div>",
      )
      .join("") || empty("No tasks in this view.")) +
    "</div>";
  $("foot").innerHTML =
    "<span>Enter to add · Double-click to edit · Drag to reorder</span>" +
    btn(bell + (alerts ? "Alerts on" : "Enable alerts"), "enableAlerts()");
  document.querySelectorAll(".todo").forEach((el) => {
    el.querySelector(".handle").ondragstart = (e) => {
      moving = el.dataset.id;
      e.dataTransfer.setData("text/plain", "Move task");
      e.dataTransfer.effectAllowed = "move";
    };
    el.ondragover = (e) => {
      if (moving) {
        e.preventDefault();
        el.classList.add("over");
      }
    };
    el.ondragleave = () => el.classList.remove("over");
    el.ondragend = () => {
      moving = "";
      document
        .querySelectorAll(".over")
        .forEach((x) => x.classList.remove("over"));
    };
    el.ondrop = (e) => {
      e.preventDefault();
      if (moving) reorder(moving, el.dataset.id);
      moving = "";
    };
  });
}
function reorder(id, target) {
  let list = D().tasks,
    a = list.findIndex((x) => x.id === id),
    b = list.findIndex((x) => x.id === target);
  if (a >= 0 && b >= 0) list.splice(b, 0, list.splice(a, 1)[0]);
  render();
}
function moveTask(id, by) {
  let ids = Array.from(
      document.querySelectorAll(".todo"),
      (el) => el.dataset.id,
    ),
    next = ids[ids.indexOf(id) + by];
  if (next) reorder(id, next);
}

function tasks() {
  personalTasks();
}
let alerts = false;
async function enableAlerts() {
  if (alerts) {
    alerts = false;
    tasks();
    return;
  }
  try {
    alerts = (await Notification.requestPermission()) === "granted";
  } catch {}
  if (!alerts) notify("Notifications unavailable. Check browser permissions.");
  if (taskView()) tasks();
}
setInterval(() => {
  if (!alerts || !db) return;
  (vault ? [vault[2]] : []).forEach((b) =>
    b.tasks.forEach((t) => {
      if (
        t.d &&
        !t.done &&
        !delivered.has(t.id + ":" + t.d) &&
        t.d <= Date.now() &&
        Date.now() - t.d < 60000
      ) {
        try {
          new Notification("Personal", {
            body: "A personal task is due.",
          });
          delivered.add(t.id + ":" + t.d);
        } catch {
          alerts = false;
        }
      }
    }),
  );
}, 10000);
const modal = $("modal");
const audioDialog = $("speech"),
  mic = icon(
    '<rect x="9" y="2" width="6" height="13" rx="3"/><path d="M5 11a7 7 0 0014 0M12 18v4M9 22h6"/>',
  );
function voiceBtn(target) {
  return btn(mic + "Voice", "openVoice('" + target + "')", "voiceBtn");
}
let activeAudio = null;
function stopAudio(a) {
  if (!a) return;
  clearInterval(a.timer);
  if (a.rec?.state === "recording") a.rec.stop();
  a.stream?.getTracks().forEach((t) => t.stop());
  a.worker?.terminate();
  if (a.url) URL.revokeObjectURL(a.url);
  if (a.script) URL.revokeObjectURL(a.script);
}
function dismissAudio() {
  stopAudio(activeAudio);
  activeAudio = null;
  audioDialog.innerHTML = "";
}
audioDialog.onclose = () => {
  if (!audioDialog.open) dismissAudio();
};
window.addEventListener("pagehide", dismissAudio);
function openVoice(target) {
  let dest =
    target === "query"
      ? $("query")
      : $(target).querySelector("textarea,input[name=text]");
  let a = (activeAudio = {});
  audioDialog.innerHTML =
    '<div class="line"><h2>Voice note</h2><button aria-label="Close voice note" onclick="audioDialog.close()">✕</button></div><p class="sub">Record with permission or choose an audio file. For short clips up to 10 minutes. Only the text you insert is kept.</p><div class="audioTools"><button class="rose" id="recBtn">' +
    mic +
    'Record</button><button class="light" id="loadBtn">Upload audio</button></div><input hidden style="display:none" type="file" id="audioFile" accept="audio/*,.m4a,.webm,.ogg,.wav,.mp3"><audio id="listen" controls hidden></audio><label>Spoken language<select id="lang">' +
    [
      "English",
      "Hindi",
      "Tamil",
      "Telugu",
      "Kannada",
      "Malayalam",
      "Marathi",
      "Gujarati",
      "Bengali",
    ]
      .map((x) => '<option value="' + x.toLowerCase() + '">' + x + "</option>")
      .join("") +
    '</select></label><p class="sub">Audio is processed in this browser. The first transcription downloads about 65 MB of software and model files.</p><div class="line"><button class="light" id="convert" disabled>Transcribe</button><small role="status" id="audioStatus"></small></div><label>Review transcript<textarea id="words" placeholder="Correct names and dates before inserting…" spellcheck="true"></textarea></label><div class="actions"><button onclick="audioDialog.close()">Cancel</button><button class="rose" id="insert" disabled>Insert text</button></div>';
  audioDialog.showModal();
  const status = $("audioStatus"),
    record = $("recBtn"),
    load = $("loadBtn"),
    file = $("audioFile"),
    convert = $("convert"),
    words = $("words"),
    insert = $("insert"),
    listen = $("listen");
  function busy(on) {
    load.disabled = record.disabled = on;
    convert.disabled = on || !a.file;
  }
  function ready(blob) {
    if (activeAudio !== a) return;
    if (a.url) URL.revokeObjectURL(a.url);
    a.file = blob;
    listen.src = a.url = URL.createObjectURL(blob);
    listen.hidden = false;
    words.value = "";
    insert.disabled = true;
    status.textContent = blob.name || "Recording ready";
    busy(false);
  }
  load.onclick = () => file.click();
  file.onchange = () => {
    if (file.files[0]) ready(file.files[0]);
  };
  record.onclick = async () => {
    if (a.rec?.state === "recording") {
      a.rec.stop();
      return;
    }
    try {
      busy(true);
      let stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      if (a !== activeAudio) {
        stream.getTracks().forEach((t) => t.stop());
        return;
      }
      a.stream = stream;
      let rec = (a.rec = new MediaRecorder(stream)),
        chunks = [],
        started = Date.now();
      rec.ondataavailable = (e) => chunks.push(e.data);
      rec.onstop = () => {
        clearInterval(a.timer);
        stream.getTracks().forEach((t) => t.stop());
        record.textContent = "Record again";
        ready(new Blob(chunks, { type: rec.mimeType }));
      };
      listen.pause();
      rec.start();
      record.disabled = false;
      record.textContent = "Stop";
      status.textContent = "Recording…";
      a.timer = setInterval(() => {
        let s = Math.floor((Date.now() - started) / 1000);
        status.textContent =
          "Recording · " +
          Math.floor(s / 60) +
          ":" +
          String(s % 60).padStart(2, "0");
        if (s >= 600 && rec.state === "recording") rec.stop();
      }, 500);
    } catch {
      stopAudio(a);
      status.textContent =
        "Microphone unavailable. Allow microphone access or upload a file.";
      busy(false);
    }
  };
  words.oninput = () => (insert.disabled = !words.value.trim());
  insert.onclick = () => {
    if (!dest.isConnected) return;
    dest.value +=
      (dest.value.trim() ? (dest.tagName === "TEXTAREA" ? "\n" : " ") : "") +
      words.value.trim();
    dest.dispatchEvent(new Event("input", { bubbles: true }));
    audioDialog.close();
    dest.focus();
  };
  convert.onclick = async () => {
    busy(true);
    listen.pause();
    status.textContent = "Reading audio…";
    try {
      let ctx = new OfflineAudioContext(1, 16000, 16000),
        buf = await ctx.decodeAudioData(await a.file.arrayBuffer());
      if (a !== activeAudio) return;
      if (buf.duration > 600.5) {
        status.textContent = "Choose a clip under 10 minutes.";
        busy(false);
        return;
      }
      const audio = new Float32Array(buf.length);
      for (let i = 0; i < buf.numberOfChannels; i++) {
        let chan = buf.getChannelData(i);
        for (let j = 0; j < chan.length; j++)
          audio[j] += chan[j] / buf.numberOfChannels;
      }
      status.textContent = "Loading speech model…";
      if (!a.worker) {
        a.worker = new Worker("./speech/worker.js");
      }
      let fail = (err) => {
        console.warn(err);
        status.textContent =
          "Speech model unavailable. Check your connection and retry in Chrome.";
        a.worker?.terminate();
        a.worker = null;
        busy(false);
      };
      a.worker.onerror = (e) => fail(e.message || e.type);
      a.worker.onmessage = ({ data }) => {
        if (data.error) return fail(data.error);
        if (data.status) {
          status.textContent = data.status;
          return;
        }
        words.value = data.text;
        words.oninput();
        status.textContent = data.text
          ? "Ready for review"
          : "No speech detected. Try another clip.";
        busy(false);
      };
      a.worker.postMessage({ audio, language: $("lang").value }, [
        audio.buffer,
      ]);
    } catch {
      status.textContent =
        "Could not read this recording. Try a WAV or MP3 file.";
      busy(false);
    }
  };
}

function pop(title, html) {
  modal.innerHTML =
    '<div class="line"><h2>' +
    esc(title) +
    '</h2><button aria-label="Close" onclick="modal.close()">✕</button></div>' +
    html;
  if (!modal.open) modal.showModal();
  modal.querySelector("input,textarea")?.focus();
}
function field(name, label, x = "", type = "text", req = true) {
  let a = ' name="' + name + '" ' + (req ? "required" : "");
  return (
    "<label>" +
    label +
    (type === "area"
      ? "<textarea " + a + ">" + esc(x) + "</textarea>"
      : "<input " + a + ' type="' + type + '" value="' + esc(x) + '">') +
    "</label>"
  );
}
function form(title, html, apply, del) {
  pop(
    title,
    '<form id="edit">' +
      html +
      '<div class="actions">' +
      (del ? btn("Delete", "removeItem()", "late") : "") +
      btn("Cancel", "modal.close()", "end light") +
      '<button class="rose">Save</button></div></form>',
  );
  if ($("edit").querySelector("textarea,input[name=text]"))
    $("edit")
      .querySelector(".actions")
      .insertAdjacentHTML("afterbegin", voiceBtn("edit"));
  window.removeItem = () => {
    if (confirm("Delete this entry?")) {
      del();
      modal.close();
      render();
    }
  };
  $("edit").onsubmit = (e) => {
    e.preventDefault();
    let o = Object.fromEntries(new FormData(e.target));
    for (let k in o) o[k] = o[k].trim();
    if (apply(o) === false) return;
    modal.close();
    render();
  };
}
modal.addEventListener("close", () => {
  if (!modal.open) {
    modal.innerHTML = "";
    window.removeItem = null;
  }
});
function addPerson() {
  form("Add person", field("name", "Name"), (o) => {
    if (!o.name) return false;
    who[r] = book().people.push(o.name) - 1;
  });
}
function editTask(id = "", text = "", link = "", due) {
  let b = D(),
    t = b.tasks.find((t) => t.id === id),
    d = new Date(
      t?.d || due || Math.ceil((Date.now() + 3600000) / 60000) * 60000,
    );
  form(
    "Personal to-do",
    field("text", "Task", t?.text || text) +
      field(
        "due",
        personal() ? "Due · optional" : "Due · local time",
        personal() && t && !t.d
          ? ""
          : new Date(+d - d.getTimezoneOffset() * 60000)
              .toISOString()
              .slice(0, 16),
        "datetime-local",
        !personal(),
      ),
    (o) => {
      if (!o.text) return false;
      let u = { text: o.text, d: o.due ? +new Date(o.due) : null, sent: false };
      if (t) Object.assign(t, u);
      else {
        b.tasks.push({ ...u, id: uid(), link });
        if (personal()) taskFilter = "All";
        if (taskView()) draft[context()] = "";
      }
    },
    t ? () => (b.tasks = b.tasks.filter((x) => x !== t)) : null,
  );
}
const collapsed = new Set(),
  expanded = new Set(),
  norm = (s) => s.trim().replace(/\s+/g, " ").toLowerCase(),
  identity = (a, b) => JSON.stringify([norm(a), norm(b)]);
let csvRows = [];
function syncOrgs() {
  let seen = new Set(D().orgs.map((x) => norm(x.ngo)));
  for (let c of D().centres)
    if (!seen.has(norm(c.ngo))) {
      seen.add(norm(c.ngo));
      D().orgs.push({ ngo: c.ngo, id: uid(), history: [] });
    }
}
const sections = ["Note", "Best practices", "Feedback"];
const heading = (k) => (k === "Note" ? "Notes" : k);
const recordById = (id) =>
  D()
    .orgs.concat(D().centres)
    .find((x) => x.id === id);
const childrenOf = (o) =>
  D()
    .centres.filter((c) => norm(c.ngo) === norm(o.ngo))
    .sort((a, b) => a.name.localeCompare(b.name));
const recordText = (x) =>
  [
    x.ngo,
    x.pm,
    x.state,
    x.stage,
    x.details,
    x.reached,
    x.scheduled,
    x.visit,
    x.cost,
    x.supply,
    x.issues,
    x.name,
    x.founder?.name,
    x.founder?.text,
    ...x.history.map((h) => h.text),
  ].join(" ");
const entries = (x, k) => x.history.filter((h) => (h.kind || "Note") === k);
function profile(id) {
  const o = id && recordById(id);
  form(
    o ? "Edit NGO" : "Add NGO",
    field("ngo", "NGO name", o?.ngo) +
      field("pm", "PM name", o?.pm, "text", false) +
      field("founder", "Head name", o?.founder?.name, "text", false) +
      field(
        "context",
        "NGO context · story and background",
        (o && entries(o, "Context")[0]?.text) ?? o?.founder?.text ?? "",
        "area",
        false,
      ) +
      '<p class="sub">These fields are public. Use the locked Contact button for phone numbers and emails.</p>',
    (x) => {
      if (!x.ngo) return false;
      if (D().orgs.some((a) => a !== o && norm(a.ngo) === norm(x.ngo))) {
        alert("This NGO already exists.");
        return false;
      }
      const a = o || { id: uid(), history: [] };
      if (o) childrenOf(o).forEach((c) => (c.ngo = x.ngo));
      else D().orgs.push(a);
      a.ngo = x.ngo;
      a.pm = x.pm;
      pmFilter = condition = "";
      a.founder = { name: x.founder, text: o?.founder?.text || "", phone: "" };
      const old = entries(a, "Context")[0];
      if (x.context !== (old?.text ?? a.founder.text))
        a.history.unshift({ kind: "Context", d: Date.now(), text: x.context });
      filter = "";
    },
  );
}
const padlock = icon(
  '<rect x="5" y="10" width="14" height="11" rx="2"/><path d="M8 10V7a4 4 0 018 0v3M12 14v3"/>',
);
const stages = [
  "Schools identified",
  "Schools shortlisted",
  "Visits completed",
];
let stage = 0,
  best = false,
  locationFilter = "",
  pmFilter = "",
  condition = "",
  column = "",
  phrase = "";
const schoolList = () => D().schools ?? [];
function options(values, selected) {
  return values
    .map(
      (x) =>
        "<option " +
        (x === selected ? "selected" : "") +
        ">" +
        esc(x) +
        "</option>",
    )
    .join("");
}
function choice(label, values, selected, action) {
  return (
    '<select aria-label="' +
    label +
    '" onchange="' +
    action +
    '"><option value="">' +
    label +
    "</option>" +
    options(values, selected) +
    "</select>"
  );
}
function pick(name, label, values, selected) {
  return (
    "<label>" +
    label +
    '<select name="' +
    name +
    '">' +
    options(values, selected) +
    "</select></label>"
  );
}
function table(head, rows, widths) {
  return (
    '<div class="dataWrap"><table class="dataGrid ' +
    (v === 5 && !best ? "pipeline" : "") +
    ' "><colgroup>' +
    widths.map((x) => '<col style="width:' + x + '%">').join("") +
    "</colgroup><thead><tr>" +
    head.map((x) => "<th>" + x + "</th>").join("") +
    "</tr></thead><tbody>" +
    rows +
    "</tbody></table></div>"
  );
}
function cellButton(label, action, value, css = "") {
  return (
    '<button class="datum ' +
    css +
    '" type="button" aria-label="' +
    esc(label) +
    '" onclick="' +
    action +
    '"><span>' +
    esc(value) +
    "</span></button>"
  );
}
const unique = (xs) =>
  [...new Set(xs.filter(Boolean))].sort((a, b) => a.localeCompare(b));
function schoolEdit(id) {
  const old = schoolList().find((x) => x.id === id);
  const states = unique([
    ...schoolList().map((x) => x.state),
    ...(r
      ? ["Maharashtra", "Gujarat", "Goa", "Rajasthan", "Madhya Pradesh"]
      : [
          "Karnataka",
          "Tamil Nadu",
          "Andhra Pradesh",
          "Telangana",
          "Kerala",
          "Puducherry",
        ]),
  ]);
  form(
    old ? "Edit school" : "New school",
    field("name", "School name", old?.name) +
      field("state", "State", old?.state || locationFilter).replace(
        "<input ",
        '<input list="stateList" ',
      ) +
      '<datalist id="stateList">' +
      options(states) +
      "</datalist>" +
      (best
        ? ""
        : pick("stage", "Stage", stages, old?.stage || stages[stage]) +
          pick("reached", "Contacted", ["No", "Yes"], old?.reached) +
          pick("scheduled", "Visit scheduled", ["No", "Yes"], old?.scheduled) +
          field("visit", "Visit date (optional)", old?.visit, "date", false)) +
      field("details", best ? "Details" : "Notes", old?.details, "area", false),
    (data) => {
      if (!data.name || !data.state) return false;
      const rows = (D().schools ??= []);
      data.state =
        states.find((x) => norm(x) === norm(data.state)) || data.state;
      if (
        rows.some(
          (x) =>
            x !== old &&
            x.best === best &&
            identity(x.state, x.name) === identity(data.state, data.name),
        )
      ) {
        alert("This school is already listed for that state.");
        return false;
      }
      if (!best) {
        if (data.visit) data.scheduled = "Yes";
        if (data.stage === stages[2]) data.reached = "Yes";
        stage = stages.indexOf(data.stage);
      }
      if (old) Object.assign(old, data);
      else rows.push({ ...data, id: uid(), best });
      if (locationFilter) locationFilter = data.state;
      filter = "";
    },
    old
      ? () => {
          D().schools = schoolList().filter((x) => x !== old);
          locationFilter = "";
        }
      : null,
  );
  if (!best) {
    const f = $("edit").elements;
    f.visit.onchange = () => {
      if (f.visit.value) f.scheduled.value = "Yes";
    };
    f.scheduled.onchange = () => {
      if (f.scheduled.value === "No") f.visit.value = "";
    };
  }
}
function schoolView() {
  const pool = schoolList().filter((x) => x.best === best),
    states = unique(pool.map((x) => x.state));
  const list = pool
    .filter(
      (x) =>
        (!locationFilter || x.state === locationFilter) &&
        norm([x.name, x.state, x.details, x.visit].join(" ")).includes(
          norm(filter),
        ),
    )
    .sort(
      (a, b) => a.state.localeCompare(b.state) || a.name.localeCompare(b.name),
    );
  const selected = list.filter((x) => best || x.stage === stages[stage]);
  const modes = ["New partnership pipeline", "Best school repository"]
    .map((x, i) =>
      btn(
        x,
        "best=" + !!i + ";locationFilter='';filter='';render()",
        best === !!i ? "mode on" : "mode",
      ),
    )
    .join("");
  const toggles = best
    ? ""
    : '<div class="segments">' +
      stages
        .map((x, i) =>
          btn(
            x + " <b>" + list.filter((a) => a.stage === x).length + "</b>",
            "stage=" + i + ";schoolView()",
            i === stage ? "on" : "",
          ),
        )
        .join("") +
      "</div>";
  let body = "",
    prev = "";
  for (const x of selected) {
    const edit = "schoolEdit('" + x.id + "')";
    if (best && prev !== x.state) {
      prev = x.state;
      body +=
        '<tr class="stateRow"><td colspan="2">' + esc(prev) + "</td></tr>";
    }
    body +=
      "<tr><td>" + cellButton("Edit " + x.name, edit, x.name, "dark") + "</td>";
    if (!best)
      body +=
        "<td>" +
        esc(x.state) +
        "</td><td>" +
        cellButton(
          "Contacted",
          edit,
          x.reached,
          x.reached === "Yes" ? "positive" : "",
        ) +
        "</td><td>" +
        cellButton(
          "Visit",
          edit,
          (stage === 2 ? "Completed" : x.scheduled) +
            (x.visit ? " · " + date(Date.parse(x.visit + "T12:00")) : ""),
        ) +
        "</td>";
    body += "<td>" + cellButton("Details", edit, x.details) + "</td></tr>";
  }
  $("page").innerHTML =
    '<div class="toolbar"><div class="modes">' +
    modes +
    "</div><div>" +
    choice(
      "All states",
      states,
      locationFilter,
      "locationFilter=this.value;schoolView()",
    ) +
    btn("New school", "schoolEdit()", "rose") +
    "</div></div>" +
    toggles +
    (best
      ? table(["School", "Details"], body, [38, 62])
      : table(
          [
            "School",
            "State",
            "Contacted",
            stage === 2 ? "Visit" : "Visit scheduled",
            "Notes",
          ],
          body,
          [25, 17, 13, 20, 25],
        )) +
    (body
      ? ""
      : empty(
          filter || locationFilter
            ? "No matching schools."
            : best
              ? "No schools in the repository yet."
              : "No schools at this stage.",
        ));
}
function opsEdit(id) {
  const o = recordById(id);
  form(
    o.ngo,
    pick(
      "cost",
      "Cost ID",
      ["Unconfirmed", "Raised", "Pending", "Not required"],
      o.cost,
    ) +
      field("supply", "Supply issues", o.supply, "area", false) +
      field("issues", "Other issues", o.issues, "area", false),
    (data) => Object.assign(o, data, { updated: Date.now() }),
  );
}
function filterDialog() {
  const names =
    v === 4
      ? ["PM", "NGO", "Cost ID", "Supply issues", "Other issues"]
      : [
          "PM",
          "NGO",
          "Head",
          "Contact",
          "Context",
          "Notes",
          "Centre",
          "Centre notes",
        ];
  form(
    "Filter",
    pick("column", "Column", names, column) +
      pick(
        "condition",
        "Match",
        ["Contains", "Is empty", "Is filled"],
        condition,
      ) +
      field("phrase", "Text", phrase, "text", false),
    (x) => {
      column = x.column;
      condition = x.condition;
      phrase = x.phrase;
      if (condition === "Contains" && !phrase) condition = "";
    },
  );
  const f = $("edit").elements;
  f.condition.onchange = () =>
    (f.phrase.parentElement.hidden = f.condition.value !== "Contains");
  f.condition.onchange();
}
const contextText = (o) =>
  entries(o, "Context")[0]?.text ?? o.founder?.text ?? "";
const otherNotes = (o) => o.history.filter((h) => h.kind !== "Context");
function sheet() {
  if (v === 5) return schoolView();
  const ops = v === 4;
  const orgs = D()
    .orgs.filter((o) => {
      const kids = childrenOf(o);
      const vals = {
        PM: o.pm,
        NGO: o.ngo,
        Head: o.founder?.name,
        Contact: o.hasContact ? "Masked" : "",
        Context: contextText(o),
        Notes: otherNotes(o)
          .map((h) => h.text)
          .join(" "),
        Centre: kids.map((c) => c.name).join(" "),
        "Centre notes": kids
          .flatMap((c) => c.history.map((h) => h.text))
          .join(" "),
        "Cost ID": o.cost || "Unconfirmed",
        "Supply issues": o.supply,
        "Other issues": o.issues,
      };
      const val = vals[column] || "";
      return (
        (!pmFilter || (o.pm || "Unassigned") === pmFilter) &&
        (!condition ||
          (condition === "Is empty"
            ? !val
            : condition === "Is filled"
              ? !!val
              : norm(val).includes(norm(phrase)))) &&
        norm([...Object.values(vals), recordText(o)].join(" ")).includes(
          norm(filter),
        )
      );
    })
    .sort((a, b) => a.ngo.localeCompare(b.ngo));
  const pm = choice(
    "All PMs",
    unique(D().orgs.map((o) => o.pm || "Unassigned")),
    pmFilter,
    "pmFilter=this.value;sheet()",
  );
  const tools =
    pm +
    btn("Filter", "filterDialog()", "light") +
    (condition
      ? btn(esc(column) + " ×", "condition=phrase='';sheet()", "chip selected")
      : "");
  const actions = ops
    ? ""
    : btn("Import CSV", "uploadCSV()", "light") +
      btn(padlock + "Export", "contactPrompt()", "light") +
      btn("New centre", "centre()", "light") +
      btn("New NGO", "profile()", "rose");
  let rows = "";
  for (const o of orgs) {
    const id = o.id,
      kids = childrenOf(o),
      edit = "profile('" + id + "')",
      op = "opsEdit('" + id + "')",
      notes = otherNotes(o);
    if (ops) {
      rows +=
        "<tr>" +
        [
          o.pm,
          o.ngo,
          o.cost || "Unconfirmed",
          o.supply,
          o.issues,
          o.updated ? date(o.updated) : "",
        ]
          .map(
            (x, i) =>
              "<td>" +
              cellButton(
                ["PM", "NGO", "Cost ID", "Supply", "Issues", "Updated"][i],
                op,
                x,
                i === 1 ? "dark" : i === 2 && x === "Raised" ? "positive" : "",
              ) +
              "</td>",
          )
          .join("") +
        "</tr>";
      continue;
    }
    const open = expanded.has(id),
      single = kids.length === 1;
    const nameAction = single
      ? "historyOf('" + kids[0].id + "')"
      : kids.length
        ? "toggleOrg('" + id + "')"
        : edit;
    rows +=
      "<tr><td>" +
      cellButton("Edit PM", edit, o.pm) +
      '</td><td><div class="orgName">' +
      cellButton(o.ngo, nameAction, o.ngo, "dark") +
      btn(
        '<span aria-label="Edit NGO" title="Edit NGO">' +
          icon('<path d="m4 16 12-12 4 4-12 12H4zM14 6l4 4"/>') +
          "</span>",
        edit,
        "pencil",
      ) +
      "</div>" +
      (kids.length > 1
        ? btn(
            (open ? "▾ " : "▸ ") + kids.length + " centres",
            nameAction,
            "branch",
          )
        : single && norm(kids[0].name) !== norm(o.ngo)
          ? btn(esc(kids[0].name), nameAction, "branch")
          : "") +
      "</td><td>" +
      cellButton("Edit head", edit, o.founder?.name) +
      '<button class="secret" aria-label="Head contact" onclick="contactPrompt(\'' +
      id +
      "')\">" +
      padlock +
      (o.hasContact ? "••••••" : "") +
      "</button></td><td>" +
      cellButton("Context", edit, contextText(o)) +
      "</td><td>" +
      cellButton("Notes", "historyOf('" + id + "')", notes[0]?.text) +
      "</td></tr>";
    if (open && kids.length > 1)
      for (const c of kids) {
        const fn = "historyOf('" + c.id + "')";
        rows +=
          '<tr class="kid"><td></td><td colspan="2">' +
          cellButton(c.name, fn, c.name) +
          '</td><td colspan="2">' +
          cellButton("Centre notes", fn, c.history[0]?.text) +
          "</td></tr>";
      }
  }
  $("page").innerHTML =
    '<div class="toolbar"><div>' +
    tools +
    "</div><div>" +
    actions +
    "</div></div>" +
    (ops
      ? table(
          ["PM", "NGO", "Cost ID", "Supply issues", "Other issues", "Updated"],
          rows,
          [13, 24, 15, 19, 18, 11],
        )
      : table(
          ["PM", "NGO", "Head & contact", "Context", "Notes"],
          rows,
          [12, 25, 18, 22, 23],
        )) +
    (rows
      ? ""
      : empty(
          D().orgs.length
            ? "No matching NGOs."
            : "No NGOs in " + regions[r] + " yet.",
        ));
  $("foot").textContent =
    orgs.length +
    " NGOs · " +
    orgs.reduce((n, o) => n + childrenOf(o).length, 0) +
    " centres";
}
function toggleOrg(id) {
  if (expanded.has(id)) expanded.delete(id);
  else expanded.add(id);
  sheet();
}
function historyOf(id, kind = "Note") {
  const c = recordById(id);
  const child = D().centres.includes(c);
  const old = D().tasks.filter((t) => t.link === id && !t.done);
  pop(
    c.ngo + (child ? " · " + c.name : ""),
    '<div class="line sub">' +
      (child
        ? btn("Edit centre", "centre('" + id + "')")
        : btn("Edit NGO", "profile('" + id + "')") +
          btn("New centre", "centre(null,'" + id + "')")) +
      "</div>" +
      '<form id="record">' +
      (child
        ? '<input type="hidden" name="kind" value="Note">'
        : '<label>Section<select name="kind">' +
          sections
            .map(
              (k) =>
                '<option value="' +
                k +
                '" ' +
                (k === kind ? "selected" : "") +
                ">" +
                heading(k) +
                "</option>",
            )
            .join("") +
          "</select></label>") +
      field(
        "note",
        kind === "Best practices"
          ? "What makes this NGO or centre special?"
          : child
            ? "Centre notes"
            : "Notes",
        "",
        "area",
      ) +
      voiceBtn("record") +
      ' <button class="rose">Save entry</button></form>' +
      (c.founder?.text
        ? '<p class="body"><small>Head context</small><br>' +
          esc(c.founder.text) +
          "</p>"
        : "") +
      old
        .map(
          (t) =>
            '<div class="log">Actionable · ' +
            esc(t.text) +
            (t.done ? " ✓" : "") +
            "</div>",
        )
        .join("") +
      c.history
        .map(
          (h, i) =>
            '<div class="log"><div class="line"><small>' +
            esc(heading(h.kind || "Note")) +
            " · " +
            date(h.d) +
            "</small>" +
            btn("Edit", "editEntry('" + id + "'," + i + ")", "sub") +
            '</div><p class="body">' +
            esc(h.text) +
            "</p></div>",
        )
        .join(""),
  );
  $("record").onsubmit = (e) => {
    e.preventDefault();
    const f = new FormData(e.target),
      text = f.get("note").trim();
    if (!text) return;
    c.history.unshift({ kind: f.get("kind"), text, d: Date.now() });
    save();
    sheet();
    historyOf(id, f.get("kind"));
  };
}
function editEntry(id, i) {
  const c = recordById(id),
    h = c.history[i];
  form(
    "Edit " + heading(h.kind || "Note"),
    field("text", "Entry", h.text, "area"),
    (o) => {
      if (!o.text) return false;
      h.text = o.text;
    },
    () => c.history.splice(i, 1),
  );
}
function contactPrompt(id) {
  const region = r;
  pop(
    id
      ? recordById(id).ngo + " · Head contact"
      : "Export " + regions[r] + " NGO directory",
    '<form id="verify" autocomplete="off">' +
      field("pass", "Private password", "", "password") +
      '<button class="rose">' +
      (id ? "Reveal contact" : "Download CSV") +
      '</button><p role="alert" id="err"></p></form>',
  );
  const form = $("verify"),
    error = $("err");
  form.onsubmit = async (e) => {
    e.preventDefault();
    const pass = form.elements.pass.value;
    form.reset();
    const args = { scope: "shared", region, id, pass };
    form.querySelector("button").disabled = true;
    try {
      await pending;
      if (failure) throw Error("Resolve unsaved changes first.");
      const out = await api(id ? "contact" : "exportContacts", args);
      if (!modal.open || form !== $("verify")) return;
      if (!id) {
        const quote = (x) =>
          '"' +
          String(x)
            .replace(/^([\s]*[=+@-])/, "'$1")
            .replaceAll('"', '""') +
          '"';
        const log = (items) =>
          items
            .map(
              (h) =>
                new Date(h.d).toISOString().slice(0, 10) +
                " · " +
                (h.kind || "Note") +
                " · " +
                h.text,
            )
            .join("\n");
        const csv = [
          [
            "PM",
            "NGO",
            "Head",
            "Phone or email",
            "Context",
            "Notes",
            "Centre",
            "Centre notes",
            "Cost ID",
            "Supply issues",
            "Other issues",
            "Head background",
            "Context history",
          ],
          ...out.rows.flatMap((x) => {
            const o = x.org;
            return (x.kids.length ? x.kids : [null]).map((c) => [
              o.pm || "",
              o.ngo,
              x.founder,
              x.contact,
              contextText(o),
              log(otherNotes(o)),
              c?.name || "",
              log(c?.history || []),
              o.cost || "",
              o.supply || "",
              o.issues || "",
              o.founder?.text || "",
              log(entries(o, "Context")),
            ]);
          }),
        ]
          .map((row) => row.map(quote).join(","))
          .join("\r\n");
        const a = document.createElement("a");
        a.href = URL.createObjectURL(
          new Blob(["\uFEFF" + csv], { type: "text/csv;charset=utf-8" }),
        );
        a.download = regions[r] + "-NGOs.csv";
        a.click();
        setTimeout(() => URL.revokeObjectURL(a.href), 1500);
        modal.close();
        return;
      }
      if (out.version !== state.shared.version)
        throw Error("The directory changed. Close and refresh.");
      pop(
        recordById(id).ngo,
        '<form id="contactEdit" autocomplete="off">' +
          field("value", "Head phone or email", out.value, "text", false) +
          '<div class="actions">' +
          btn("Hide", "modal.close()", "light") +
          '<button class="rose">Save & hide</button></div><p role="alert" id="contactError"></p></form>',
      );
      const editor = $("contactEdit");
      const hide = () => {
        if (editor === $("contactEdit")) modal.close();
      };
      const timeout = setTimeout(hide, 120000);
      const onHidden = () => {
        if (document.hidden) hide();
      };
      document.addEventListener("visibilitychange", onHidden);
      modal.addEventListener(
        "close",
        () => {
          clearTimeout(timeout);
          document.removeEventListener("visibilitychange", onHidden);
        },
        { once: true },
      );

      editor.onsubmit = async (e) => {
        e.preventDefault();
        const value = editor.elements.value.value.trim();
        editor.querySelector(".rose").disabled = true;
        try {
          const result = await api("updateContact", {
            ...args,
            version: out.version,
            value,
          });
          if (state.shared.version === out.version) {
            const base = JSON.parse(state.shared.base);
            base[region].orgs.find((x) => x.id === id).hasContact = !!value;
            db[region].orgs.find((x) => x.id === id).hasContact = !!value;
            state.shared.base = state.shared.queued = JSON.stringify(base);
            state.shared.version = result.version;
          }
          if (editor === $("contactEdit")) modal.close();
          render();
          notify("Contact saved");
        } catch (err) {
          if (editor === $("contactEdit")) {
            $("contactError").textContent = err.message;
            editor.querySelector(".rose").disabled = false;
          }
        }
      };
    } catch (err) {
      error.textContent = err.message;
      form.querySelector("button").disabled = false;
    }
  };
}
function centre(id, parent) {
  let b = D(),
    c = b.centres.find((x) => x.id === id);
  form(
    c ? "Edit centre" : "Add centre",
    field(
      "ngo",
      "NGO",
      c?.ngo || D().orgs.find((x) => x.id === parent)?.ngo,
    ).replace("<input ", '<input list="organisations" ') +
      '<datalist id="organisations">' +
      b.orgs
        .map((o) => '<option value="' + esc(o.ngo) + '"></option>')
        .join("") +
      "</datalist>" +
      field("name", "Centre", c?.name) +
      field("note", "New note (optional)", "", "area", false),
    (o) => {
      if (!o.ngo || !o.name) return false;
      if (
        b.centres.some(
          (x) => x !== c && identity(x.ngo, x.name) === identity(o.ngo, o.name),
        )
      ) {
        alert("This centre already exists.");
        return false;
      }
      if (!c) {
        c = { id: uid(), history: [] };
        b.centres.push(c);
      }
      c.ngo = o.ngo;
      c.name = o.name;
      if (o.note) c.history.unshift({ text: o.note, d: Date.now() });
      filter = "";
      syncOrgs();
      collapsed.clear();
      expanded.add(D().orgs.find((x) => norm(x.ngo) === norm(o.ngo)).id);
    },
  );
}
function templateCSV() {
  let a = document.createElement("a");
  a.href = URL.createObjectURL(
    new Blob(["Centre name,NGO name,PM name\r\n"], { type: "text/csv" }),
  );
  a.download = "DFP-centres.csv";
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1500);
}
function readCSV(s) {
  s = s.replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n");
  let data = [],
    row = [],
    q = false,
    cell = "";
  for (let i = 0; i <= s.length; i++) {
    let ch = s[i] ?? "\n";
    if (ch === '"') {
      if (q && s[i + 1] === '"') {
        cell += '"';
        i++;
      } else q = !q;
    } else if (!q && (ch === "," || ch === "\n")) {
      row.push(cell.trim());
      cell = "";
      if (ch === "\n") {
        if (row.some(Boolean)) data.push(row);
        row = [];
      }
    } else cell += ch;
  }
  if (q) throw Error("Unclosed quotation mark. Check the CSV file.");
  return data;
}
function uploadCSV() {
  pop(
    "Import NGOs and centres into " + regions[r],
    '<p class="quiet">Use Centre name, NGO name and optionally PM name. A supplied PM updates the NGO assignment. Leave Centre name blank to add just the NGO. A header row is optional.</p>' +
      btn("Download CSV template", "templateCSV()", "sub light") +
      '<input id="file" type="file" accept=".csv,text/csv"><div id="preview"></div><p class="sub">Names are matched ignoring case and extra spaces. New pairs are added. Missing rows stay in the notebook. Renames count as new pairs.</p><div class="actions">' +
      btn("Cancel", "modal.close()") +
      '<button class="rose" id="importBtn" disabled>Import</button></div>',
  );
  const assignments = new Map();
  let f = $("file"),
    p = $("preview"),
    button = $("importBtn"),
    version = 0;
  f.onchange = async () => {
    let current = ++version;
    button.disabled = true;
    p.textContent = "";
    let file = f.files[0];
    if (!file) return;
    try {
      let data = readCSV(await file.text());
      if (current !== version) return;
      let headers = (data[0] || []).map((x) => norm(x).replace(/[^a-z]/g, "")),
        a = 1,
        b = 0;
      let pm = -1;
      const pos = (keys) => headers.findIndex((x) => keys.includes(x));
      const ai = pos(["ngo", "ngoname", "organisation", "organization"]),
        bi = pos(["centre", "centrename", "center", "centername"]);
      if (ai >= 0 && bi >= 0) {
        a = ai;
        b = bi;
        pm = pos(["pm", "pmname", "portfoliomanager"]);
        data.shift();
      } else if (headers.length === 3) pm = 2;
      if (headers.length !== (pm < 0 ? 2 : 3))
        throw Error("Use Centre name, NGO name and optionally PM name.");
      assignments.clear();
      let seen = new Set(D().centres.map((x) => identity(x.ngo, x.name))),
        orgNames = new Set(D().orgs.map((o) => norm(o.ngo))),
        skip = 0,
        other = 0,
        known = 0;
      csvRows = [];
      for (let row of data) {
        let ngo = row[a],
          name = row[b];
        if (!ngo || row.length !== headers.length) {
          skip++;
          continue;
        }
        if (row[pm]) {
          const key = norm(ngo);
          if (
            assignments.has(key) &&
            norm(assignments.get(key)) !== norm(row[pm])
          )
            throw Error("Multiple PMs for " + ngo);
          assignments.set(key, row[pm]);
        }
        let k = identity(ngo, name);
        if (!name ? orgNames.has(norm(ngo)) : seen.has(k)) {
          known++;
          continue;
        }
        seen.add(k);
        orgNames.add(norm(ngo));
        csvRows.push({ id: uid(), ngo, name, history: [] });
      }
      p.innerHTML =
        "<p>" +
        csvRows.length +
        " new · " +
        known +
        " duplicate or existing · " +
        skip +
        " invalid</p>" +
        csvRows
          .slice(0, 4)
          .map(
            (x) =>
              '<div class="quiet">' +
              esc(x.name) +
              " — " +
              esc(x.ngo) +
              "</div>",
          )
          .join("");
      p.insertAdjacentHTML(
        "beforeend",
        "<p>" + assignments.size + " PM assignments</p>",
      );
      button.disabled = !csvRows.length && !assignments.size;
    } catch (e) {
      p.textContent = e.message;
    }
  };
  button.onclick = () => {
    let old = D().centres;
    D().centres = old.concat(csvRows.filter((x) => x.name));
    for (const x of csvRows)
      if (!x.name) D().orgs.push({ id: x.id, ngo: x.ngo, history: [] });
    syncOrgs();
    for (const o of D().orgs)
      if (assignments.has(norm(o.ngo))) o.pm = assignments.get(norm(o.ngo));
    notify(
      csvRows.length + " new rows · " + assignments.size + " PM assignments",
    );
    csvRows = [];
    modal.close();
    go(r, 1);
  };
}
function searchAll(scope = false) {
  let privateSearch = scope && v === 2,
    all = [];
  if (scope)
    all = book()
      .notes.filter((n) => n.p === (privateSearch ? who[r] : -1))
      .map((n) => [
        r,
        n.id,
        privateSearch ? "People" : personal() ? "Feedback" : day(n.d),
        n.title + " " + n.text,
      ]);
  else
    all = db.flatMap((b, i) => [
      ...(b.schools || []).map((x) => [
        i,
        x.id,
        x.name,
        [x.state, x.details, x.stage].join(" "),
      ]),
      ...b.notes.map((n) => [
        i,
        n.id,
        i === 2 ? "Feedback" : "General notes",
        n.title + " " + n.text,
      ]),
      ...(i === 2
        ? []
        : b.centres
            .concat(b.orgs)
            .map((c) => [
              i,
              c.id,
              c.ngo + " " + (c.name || ""),
              [
                c.founder?.name,
                c.founder?.text,
                ...c.history.map((h) => h.text),
              ].join(" "),
            ])),
    ]);
  pop(
    scope
      ? personal()
        ? "Search feedback"
        : "Search notes"
      : "Search workspaces",
    '<input id="term" aria-label="Search" placeholder="Search…">' +
      (scope
        ? ""
        : "<small>People and Personal are excluded from global search.</small>") +
      '<div id="results"></div>',
  );
  $("term").oninput = () => {
    $("results").innerHTML =
      all
        .filter(([i, id, s, t]) =>
          norm(regions[i] + s + t).includes(norm($("term").value)),
        )
        .map(([i, id, s, t]) =>
          btn(
            "<small>" +
              regions[i] +
              " · " +
              esc(s) +
              "</small>" +
              esc(t.slice(0, 95)),
            "jump('" + id + "'," + i + "," + privateSearch + ")",
            "result",
          ),
        )
        .join("") || empty("No matches");
  };
  $("term").oninput();
}
function jump(id, i = r, priv = false) {
  modal.close();
  if (!priv && i !== 2) {
    let b = db[i];
    const school = b.schools?.find((x) => x.id === id);
    if (school) {
      best = school.best;
      stage = Math.max(0, stages.indexOf(school.stage));
      go(i, 5);
      schoolEdit(id);
      return;
    }
    if (b.notes.some((n) => n.id === id)) go(i, 0);
    else {
      go(i, 1);
      historyOf(id);
      return;
    }
  }
  let el = $("item" + id);
  el?.scrollIntoView({ block: "center" });
  el?.classList.add("flash");
  setTimeout(() => el?.classList.remove("flash"), 1200);
}

document.addEventListener("keydown", (e) => {
  if (!db) return;
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k" && !modal.open) {
    e.preventDefault();
    searchAll();
  }
});
boot();
