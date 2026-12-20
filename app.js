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
  labels = [
    "Priorities",
    "NGOs",
    "People",
    "",
    "Operations",
    "DFP 2.0",
    "Vendors",
    "Ask DFP",
    "",
    "Weekly recap",
    "Notes",
    "Assignments",
  ],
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
      authorization: "Bearer " + elevated,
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
const teams = [
  ["Tanishq", "Ovia"],
  ["Kamran", "Ramling"],
];
let viewer = "",
  admin = false,
  homeRegion = 0,
  scopeAll = false,
  person = "",
  pins = [],
  recapBusy = false,
  recapCopy = null;
async function boot() {
  try {
    elevated = sessionStorage.getItem("dfp-session") || "";
    if (elevated) {
      try {
        let x = await api("session");
        expires = x.exp * 1000;
        await enterSpace(x.pm);
        return;
      } catch {
        elevated = "";
        sessionStorage.removeItem("dfp-session");
      }
    }
    pins = (await api("profiles")).locked;
    $("message").outerHTML =
      '<p class="intro">Choose your workspace</p><div class="regionPicker">' +
      ["South", "West", "Combined"]
        .map((x, i) => btn(x, "startRegion(" + i + ")"))
        .join("") +
      '</div><form id="welcome"></form>';
  } catch (e) {
    $("message").textContent = e.message;
  }
}
function startRegion(i) {
  document
    .querySelectorAll(".regionPicker button")
    .forEach((b, j) => b.classList.toggle("chosen", j === i));
  const f = $("welcome");
  f.innerHTML =
    (i === 2 ? "" : pick("pm", "Who’s here?", ["Select PM", ...teams[i]])) +
    '<label id="pinLabel">' +
    (i === 2 ? "Password" : "PIN") +
    '<input name="pin" type="password" autocomplete="current-password"></label><button class="rose">Continue</button><small id="welcomeError" role="alert"></small>';
  const update = () => {
    const need = i === 2 || pins.includes(f.elements.pm.value);
    $("pinLabel").hidden = !need;
    f.elements.pin.required = need;
    f.querySelector("button").disabled =
      i !== 2 && f.elements.pm.selectedIndex === 0;
  };
  f.onchange = update;
  update();
  f.onsubmit = async (e) => {
    e.preventDefault();
    const pm = i === 2 ? "Combined" : f.elements.pm.value;
    f.querySelector("button").disabled = true;
    try {
      const x = await api("login", { pm, pass: f.elements.pin.value });
      f.elements.pin.value = "";
      elevated = x.access;
      sessionStorage.setItem("dfp-session", elevated);
      expires = x.exp * 1000;
      await enterSpace(x.pm);
    } catch (err) {
      $("welcomeError").textContent = err.message;
      update();
    }
  };
}
async function enterSpace(pm) {
  viewer = pm;
  admin = pm === "Combined";
  homeRegion = teams[1].includes(pm) ? 1 : 0;
  r = homeRegion;
  scopeAll = admin;
  person = admin ? "" : pm;
  await loadScope("shared");
  if (admin) await loadScope("private");
  $("login").hidden = true;
  $("login").replaceChildren();
  $("workspace").hidden = false;
  $("lock").textContent = viewer + " ↗";
  $("lock").title = "Switch profile";
  render();
}
async function signOut() {
  await pending;
  if (failure && !confirm("Leave without saving your latest edits?")) return;
  sessionStorage.removeItem("dfp-session");
  location.reload();
}
function combinedHome() {
  scopeAll = true;
  person = "";
  go(0, 0);
}
function onTeam(i) {
  return admin || homeRegion === i;
}
function rangeTeam() {
  return scopeAll ? [0, 1] : [r];
}
function allFocus() {
  return rangeTeam()
    .flatMap((i) => (db[i].priorities || []).map((x) => ({ ...x, i })))
    .filter((x) => !person || x.pm === person);
}
const addDays = (s, n) =>
  new Date(Date.parse(s) + n * 86400000).toISOString().slice(0, 10);
function monday() {
  const d = istToday();
  return addDays(d, -((new Date(d).getUTCDay() + 6) % 7));
}
function shortDay(s) {
  return new Date(s + "T12:00:00Z").toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  });
}
function editGoal() {
  if (!admin) return;
  form(
    "Our immediate goal",
    field(
      "goal",
      "What are we working towards?",
      db[personal() ? 0 : r].goal || "",
      "area",
      false,
    ) +
      (scopeAll
        ? pick("region", "Apply to", ["Both regions", "South", "West"])
        : ""),
    (x) => {
      if (x.goal.length > 600) {
        alert("Keep the goal under 600 characters.");
        return false;
      }
      for (const i of rangeTeam())
        if (!scopeAll || x.region === "Both regions" || regions[i] === x.region)
          db[i].goal = x.goal;
    },
  );
}
function addFocus(text, pm, due) {
  const i = teams.findIndex((t) => t.includes(pm));
  if (i < 0 || !onTeam(i) || (!admin && pm !== viewer) || !text.trim())
    return false;
  (db[i].priorities ??= []).push({
    id: uid(),
    text: text.trim(),
    pm,
    created: istToday(),
    completed: "",
    due,
    assigned: admin,
  });
  return true;
}
function changeFocus(i, id) {
  const x = db[i].priorities.find((t) => t.id === id);
  if (!admin && x.pm !== viewer) return;
  x.completed = x.completed ? "" : istToday();
  render();
}
function focusEdit(i, id) {
  const x = id && db[i].priorities.find((t) => t.id === id);
  if (!admin && (x?.assigned || (x && x.pm !== viewer))) return;
  const list = scopeAll || personal() ? teams.flat() : teams[i];
  form(
    x ? "Edit priority" : "Assign a priority",
    field("text", "Priority", x?.text, "area") +
      (admin ? pick("pm", "For", list, x?.pm || person) : "") +
      field("due", "Due", x?.due || istToday(), "date", false),
    (z) => {
      if (!z.text || z.text.length > 1200) {
        alert("Write a priority of up to 1,200 characters.");
        return false;
      }
      if (!x) return addFocus(z.text, z.pm || viewer, z.due);
      const pm = z.pm || viewer,
        j = teams.findIndex((t) => t.includes(pm));
      if (j !== i) {
        db[i].priorities = db[i].priorities.filter((t) => t !== x);
        (db[j].priorities ??= []).push(x);
      }
      if (pm !== x.pm) x.assigned = true;
      Object.assign(x, { pm, text: z.text, due: z.due });
    },
    x
      ? () => {
          db[i].priorities = db[i].priorities.filter((t) => t !== x);
        }
      : null,
  );
}
function focusLines(list) {
  return list
    .map((x) => {
      const own = admin || x.pm === viewer,
        canEdit = admin || (own && !x.assigned);
      const date = x.completed || x.due,
        today = istToday(),
        label =
          date === today
            ? "Today"
            : date === addDays(today, 1)
              ? "Tomorrow"
              : date
                ? shortDay(date)
                : "";
      return (
        '<div class="priorityLine ' +
        (x.completed ? "finished" : "") +
        '"><input type="checkbox" aria-label="Complete ' +
        esc(x.text) +
        '" ' +
        (own ? "" : "disabled ") +
        (x.completed ? "checked" : "") +
        ' onchange="changeFocus(' +
        x.i +
        ",'" +
        x.id +
        '\')"><div class="focusText">' +
        (canEdit
          ? btn(esc(x.text), "focusEdit(" + x.i + ",'" + x.id + "')")
          : esc(x.text)) +
        (!person || x.assigned
          ? "<small>" +
            esc(
              [
                !person ? x.pm : "",
                scopeAll ? regions[x.i] : "",
                x.assigned ? "Assigned" : "",
              ]
                .filter(Boolean)
                .join(" · "),
            ) +
            "</small>"
          : "") +
        '</div><span class="' +
        (!x.completed && date && date < today ? "missed" : "") +
        '">' +
        label +
        "</span></div>"
      );
    })
    .join("");
}
function scopeSwitch() {
  return admin
    ? '<select class="whoFilter" aria-label="View priorities for" onchange="person=this.value;render()"><option value="">Everyone</option>' +
        options(
          rangeTeam().flatMap((i) => teams[i]),
          person,
        ) +
        "</select>"
    : '<div class="viewPick">' +
        btn("Mine", "person=viewer;render()", person ? "chosen" : "") +
        btn(
          regions[r] + " team",
          "person='';render()",
          person ? "" : "chosen",
        ) +
        "</div>";
}
function focusHome() {
  const today = istToday(),
    week = monday(),
    list = allFocus(),
    open = list
      .filter((t) => !t.completed)
      .sort((a, b) => (a.due || "9999").localeCompare(b.due || "9999")),
    completed = list
      .filter((t) => t.completed >= week)
      .sort((a, b) => b.completed.localeCompare(a.completed));
  const now = open.filter((x) => !x.due || x.due <= today),
    later = open.filter((x) => x.due > today);
  const goals = unique(rangeTeam().map((i) => db[i].goal));
  const goal =
    scopeAll && db[0].goal !== db[1].goal
      ? rangeTeam()
          .filter((i) => db[i].goal)
          .map((i) => regions[i] + " · " + db[i].goal)
          .join("\n")
      : goals[0];
  const h = new Date(Date.now() + 19800000).getUTCHours(),
    greeting =
      h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : "Good evening";
  const heading = admin
    ? person
      ? person + "’s priorities"
      : scopeAll
        ? "South & West"
        : regions[r] + " priorities"
    : greeting + ", " + viewer + ".";
  $("bar").innerHTML = "";
  $("foot").textContent = "";
  $("page").innerHTML =
    '<section class="focus"><div class="headFocus"><div><small>' +
    new Date(today + "T12:00Z").toLocaleDateString("en-GB", {
      weekday: "long",
      day: "numeric",
      month: "long",
      timeZone: "UTC",
    }) +
    "</small><h2>" +
    esc(heading) +
    "</h2></div>" +
    scopeSwitch() +
    "</div>" +
    (goal || admin
      ? '<div class="goal"><div><small>OUR FOCUS</small><p>' +
        esc(goal || "What are we working towards?") +
        "</p></div>" +
        (admin ? btn(goal ? "Edit" : "Set goal", "editGoal()") : "") +
        "</div>"
      : "") +
    (week === today
      ? btn(
          "Your Monday recap is ready →",
          personal() ? "go(0,9)" : "go(r,9)",
          "mondayLink",
        )
      : "") +
    '<div class="headFocus"><h3>Today</h3>' +
    (admin ? btn("Assign priority", "focusEdit(r)", "rose") : "") +
    "</div>" +
    (!admin
      ? '<form id="capture"><input name="text" placeholder="What’s your priority?" aria-label="New priority" required maxlength="1200"><input name="due" aria-label="Due date" type="date" value="' +
        today +
        '"><button class="rose">Add</button></form>'
      : "") +
    focusLines(now) +
    (!now.length ? '<p class="soft">Nothing due today.</p>' : "") +
    (later.length ? "<h3>Coming up</h3>" + focusLines(later) : "") +
    '<details class="doneFold" ' +
    (completed.length && completed.length <= 3 ? "open" : "") +
    "><summary>Completed this week <span>" +
    completed.length +
    "</span></summary>" +
    focusLines(completed) +
    "</details>" +
    '<div class="focusLinks">' +
    (scopeAll ? "" : btn("Notes", "go(r,10)")) +
    btn("View weekly recap →", personal() ? "go(0,9)" : "go(r,9)") +
    "</div></section>";
  if ($("capture"))
    $("capture").onsubmit = (e) => {
      e.preventDefault();
      const f = e.target.elements;
      if (addFocus(f.text.value, viewer, f.due.value)) render();
    };
}
function recapData() {
  const mon = monday(),
    prev = addDays(mon, -7),
    next = addDays(mon, 7),
    list = allFocus(),
    label = (x) => (person ? "" : x.pm + " · ") + x.text;
  const last = list.filter((x) => x.completed >= prev && x.completed < mon),
    now = list
      .filter(
        (x) => x.completed >= mon || (!x.completed && (!x.due || x.due < next)),
      )
      .sort((a, b) => (a.due || "9999").localeCompare(b.due || "9999"));
  const title = person || (scopeAll ? "South & West" : regions[r]),
    period =
      shortDay(prev) +
      " – " +
      shortDay(addDays(mon, -1)) +
      "  /  " +
      shortDay(mon) +
      " – " +
      shortDay(addDays(mon, 6));
  const region = scopeAll ? "All regions" : regions[r],
    key = JSON.stringify([mon, region, person, state.shared.version, list]);
  return {
    title,
    period,
    region,
    key,
    sections: [
      ["Last week", last.map(label)],
      [
        "This week",
        now.map(
          (x) =>
            label(x) +
            (x.completed ? " · Done" : x.due ? " · " + shortDay(x.due) : ""),
        ),
      ],
    ],
  };
}
function recapHome() {
  const t = recapData(),
    copy = recapCopy?.key === t.key ? recapCopy.text : "";
  $("bar").innerHTML = "";
  $("foot").textContent = "";
  $("page").innerHTML =
    '<section class="focus"><div class="headFocus">' +
    scopeSwitch() +
    '<div class="recapTools">' +
    btn(
      recapBusy
        ? "Writing…"
        : copy
          ? "Refresh summary"
          : "Summarise with Claude",
      "writeRecap()",
      "light",
    ) +
    btn("Save image", "saveRecap()", "rose") +
    '</div></div><div class="report"><small>DFP　 /　 WEEKLY RECAP</small><h2>' +
    esc(t.title) +
    '</h2><div class="soft">' +
    t.period +
    "</div>" +
    (copy ? '<p class="prose">' + esc(copy) + "</p>" : "") +
    t.sections
      .map(
        ([heading, items]) =>
          "<h3>" +
          heading +
          "</h3>" +
          (items.length
            ? items
                .map((text) => '<p class="point">' + esc(text) + "</p>")
                .join("")
            : '<p class="soft">' +
              (heading === "Last week"
                ? "No completed priorities recorded."
                : "No priorities recorded for this week.") +
              "</p>"),
      )
      .join("") +
    "</div></section>";
}
async function writeRecap() {
  if (recapBusy) return;
  recapBusy = true;
  recapHome();
  try {
    await pending;
    if (failure) throw Error(failure);
    const t = recapData();
    let device = localStorage.getItem("dfp-device") || crypto.randomUUID();
    localStorage.setItem("dfp-device", device);
    const res = await api("recap", { device, region: t.region, person });
    recapCopy = { key: t.key, text: res.answer };
  } catch (e) {
    alert(e.message);
  } finally {
    recapBusy = false;
    if (v === 9) recapHome();
  }
}
async function saveRecap() {
  await document.fonts.ready;
  const t = recapData(),
    canvas = document.createElement("canvas"),
    ctx = canvas.getContext("2d"),
    lines = [];
  let y = 88;
  function line(text, size, color, weight = 400) {
    const font = weight + " " + size + "px DM, sans-serif";
    ctx.font = font;
    let s = "";
    for (const w of text.split(/(\s+)/)) {
      if (ctx.measureText(s + w).width > 912) {
        lines.push({ s, y, font, color });
        y += size * 1.45;
        s = "";
      }
      for (const c of w) {
        if (ctx.measureText(s + c).width > 912) {
          lines.push({ s, y, font, color });
          y += size * 1.45;
          s = "";
        }
        s += c;
      }
    }
    lines.push({ s, y, font, color });
    y += size * 1.45;
  }
  line("DFP    /    WEEKLY RECAP", 24, "#c33449", 600);
  y += 34;
  line(t.title, 52, "#29272a", 600);
  line(t.period, 26, "#777178");
  if (recapCopy?.key === t.key) {
    y += 40;
    line(recapCopy.text, 30, "#433b40");
  }
  for (const [h, items] of t.sections) {
    y += 46;
    line(h, 34, "#242228", 600);
    y += 8;
    for (const s of items.length ? items : ["No entries recorded."]) {
      line("•  " + s, 28, "#454047");
      y += 12;
    }
  }
  canvas.width = 1080;
  canvas.height = Math.ceil(y + 60);
  ctx.fillStyle = "#fffafa";
  ctx.fillRect(0, 0, 1080, canvas.height);
  ctx.fillStyle = "#d73850";
  ctx.fillRect(0, 0, 1080, 12);
  for (const l of lines) {
    ctx.fillStyle = l.color;
    ctx.font = l.font;
    ctx.fillText(l.s, 80, l.y);
  }
  canvas.toBlob((blob) => {
    if (!blob) return alert("Try a single PM for a shorter recap.");
    const a = document.createElement("a");
    a.download = "DFP-" + t.title + "-" + monday() + ".png";
    a.href = URL.createObjectURL(blob);
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 3000);
  });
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
        [
          "notes",
          "tasks",
          "centres",
          "orgs",
          "schools",
          "vendors",
          "events",
          "logs",
          "priorities",
        ].includes(k) &&
        [b[k], m[k], t[k]].every((x) => x === undefined || Array.isArray(x))
      ) {
        value = mergeRows(b[k] || [], m[k] || [], t[k] || []);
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
    x.vendor,
    x.model,
    x.feedback,
    x.date,
    x.category,
    x.status,
    x.bid,
    x.bidNote,
    x.bidDate,
    x.bidDone,
    x.bidOut,
    x.nextCost,
    x.mouDate,
    x.addDate,
    x.reviewDate,
    x.price,
    x.proposal,
    x.compliance,
    x.legal,
    x.addendum,
    x.mou,
    x.until,
    x.context,
    Object.keys(x.orders || {})
      .filter((k) => x.orders[k])
      .join(", "),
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
  if (priv && !vault) return signOut();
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
function lockPeople() {
  signOut();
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
  if (!admin && (a !== homeRegion || b === 2 || b === 11)) return;
  if (b !== 9 && b !== 0) scopeAll = false;
  if (b === 11) scopeAll = true;
  if (!admin && b === 0 && v !== 9) person = viewer;
  if (admin && !scopeAll && person && !teams[a]?.includes(person)) person = "";

  trackFilter = "";
  hideContacts(false);
  vendorFilter = modelFilter = "";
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
  scopeAll = false;
  person = admin ? "" : viewer;
  if (a === 2) return go(2, 11);

  go(a, a === 2 || personal() || v === 7 ? 0 : v);
}
function render() {
  document.querySelector("main").classList.toggle("wide", v === 1 || v >= 4);
  if (v === 1 || v === 4) syncOrgs();
  save();
  if (vault) keepPeople();
  $("lock").hidden = false;
  let b = D(),
    count = b?.tasks.filter((t) => !t.done).length;
  $("side").innerHTML =
    '<div class="box askSide">' +
    btn("Ask DFP", "go(" + homeRegion + ",7)", v === 7 ? "selected" : "") +
    '</div><div class="box regionBox">' +
    (admin
      ? btn(
          "Combined",
          "combinedHome()",
          scopeAll && !personal() ? "selected" : "",
        )
      : "") +
    [0, 1]
      .filter(onTeam)
      .map((i) =>
        btn(
          regions[i],
          "changeRegion(" + i + ")",
          !scopeAll && r === i && v !== 7 ? "selected" : "",
        ),
      )
      .join("") +
    "</div>" +
    (admin
      ? '<div class="box">' +
        btn("Personal", "changeRegion(2)", personal() ? "selected" : "") +
        "</div>"
      : "");
  if (v === 7) return askView();
  const tabs = personal()
    ? [11, 3, 0]
    : admin
      ? [0, 9, 1, 4, 5, 2]
      : [0, 9, 1, 4, 5];
  $("tabs").innerHTML = tabs
    .map((i) =>
      btn(
        personal()
          ? i === 11
            ? "Assignments"
            : i === 3
              ? "To-do"
              : "Feedback received"
          : labels[i],
        "go(r," + i + ")",
        v === i || (v === 10 && i === 0) ? "active" : "",
      ),
    )
    .join("");
  if (v === 11 || (!personal() && v === 0)) return focusHome();
  if (v === 9) return recapHome();
  if (v === 10)
    $("tabs").insertAdjacentHTML(
      "beforeend",
      btn("Back to priorities", "go(r,0)", "end"),
    );
  $("tabs").scrollLeft = 0;
  if ([1, 4, 5].includes(v)) {
    $("foot").textContent = "";
    $("bar").innerHTML =
      '<div class="bar box"><input id="query" type="search" aria-label="Search" placeholder="' +
      (v === 8
        ? "Search queries and requests…"
        : v === 4
          ? "Search " + kinds[kindNow()][0].toLowerCase() + "…"
          : v === 5
            ? "Search schools or states…"
            : "Search NGOs, PMs or notes…") +
      '" value="' +
      esc(filter) +
      '" oninput="filter=this.value;sheet()"></div>';
    sheet();
    return;
  }
  if ((v === 2 || personal()) && !vault) {
    signOut();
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
const sections = [
  "Note",
  "Best practices",
  "Feedback",
  "Visit notes",
  "Leadership interaction",
];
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
    x.vendor,
    x.model,
    x.feedback,
    x.date,
    x.category,
    x.status,
    x.bid,
    x.bidNote,
    x.bidDate,
    x.bidDone,
    x.bidOut,
    x.nextCost,
    x.mouDate,
    x.addDate,
    x.reviewDate,
    x.price,
    x.proposal,
    x.compliance,
    x.legal,
    x.addendum,
    x.mou,
    x.until,
    x.context,
    Object.keys(x.orders || {})
      .filter((k) => x.orders[k])
      .join(", "),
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
      stateField(o?.state) +
      field("vendor", "Vendor", o?.vendor, "text", false).replace(
        "<input ",
        '<input list="names" ',
      ) +
      '<datalist id="names">' +
      options(vendorNames()) +
      "</datalist>" +
      pick("model", "Meal model", ["", ...models], o?.model) +
      field("founder", "Head name", o?.founder?.name, "text", false) +
      field(
        "context",
        "NGO context · story and background",
        (o && entries(o, "Context")[0]?.text) ?? o?.founder?.text ?? "",
        "area",
        false,
      ) +
      '<p class="sub">Contact details can be edited after revealing the contact column.</p>',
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
      if (o && a.vendor !== x.vendor) a.hideSupply = false;
      a.vendor =
        vendorNames().find((n) => norm(n) === norm(x.vendor)) || x.vendor;
      a.model = x.model;
      locationFilter = modelFilter = vendorFilter = "";
      a.state = canonicalState(x.state);
      pmFilter = condition = "";
      a.founder = { name: x.founder, text: o?.founder?.text || "", phone: "" };
      const old = entries(a, "Context")[0];
      if (x.context !== (old?.text ?? a.founder.text))
        a.history.unshift({ kind: "Context", d: Date.now(), text: x.context });
      filter = "";
    },
  );
  if (o)
    $("edit")
      .querySelector(".actions")
      .insertAdjacentHTML(
        "afterbegin",
        btn("Delete NGO", "deleteDirectory('" + id + "')", "late"),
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
    (v === 5 && !best ? "pipeline" : v === 1 ? "rosterNew" : "") +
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
      ? [
          "Maharashtra",
          "Gujarat",
          "Goa",
          "Rajasthan",
          "Madhya Pradesh",
          "Daman and Diu",
        ]
      : [
          "Karnataka",
          "Tamil Nadu",
          "Andhra Pradesh",
          "Telangana",
          "Kerala",
          "Puducherry",
          "Lakshadweep",
          "Andaman and Nicobar Islands",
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
    states = unique([
      ...pool.map((x) => x.state),
      ...(r
        ? [
            "Maharashtra",
            "Gujarat",
            "Goa",
            "Rajasthan",
            "Madhya Pradesh",
            "Daman and Diu",
          ]
        : [
            "Karnataka",
            "Kerala",
            "Tamil Nadu",
            "Telangana",
            "Andhra Pradesh",
            "Puducherry",
            "Lakshadweep",
            "Andaman and Nicobar Islands",
          ]),
    ]);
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
  visible = selected;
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
    tools33() +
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
let revealed = null,
  revealTimer,
  deleteMode = false;
const eye = icon(
  '<path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7-10-7-10-7Z"/><circle cx="12" cy="12" r="3"/>',
);
const stateNames = () =>
  unique([
    ...D().orgs.map((o) => o.state),
    ...D().centres.map((c) => c.state),
    ...(r
      ? [
          "Maharashtra",
          "Gujarat",
          "Goa",
          "Rajasthan",
          "Madhya Pradesh",
          "Daman and Diu",
        ]
      : [
          "Karnataka",
          "Tamil Nadu",
          "Andhra Pradesh",
          "Telangana",
          "Kerala",
          "Puducherry",
          "Lakshadweep",
          "Andaman and Nicobar Islands",
        ]),
  ]);
function stateField(value) {
  return (
    field("state", "State", value, "text", false).replace(
      "<input ",
      '<input list="stateOptions" ',
    ) +
    '<datalist id="stateOptions">' +
    options(stateNames()) +
    "</datalist>"
  );
}
function canonicalState(s) {
  return stateNames().find((x) => norm(x) === norm(s)) || s;
}
function orgStates(o) {
  return unique([o.state, ...childrenOf(o).map((c) => c.state)]);
}
function addMenu() {
  pop(
    "Add",
    '<div class="actions">' +
      btn("NGO", "profile()", "light") +
      btn("Centre", "centre()", "light") +
      "</div>",
  );
}
function hideContacts(redraw = true) {
  clearTimeout(revealTimer);
  const was = revealed;
  revealed = null;
  if (was && redraw && v === 1) {
    if (modal.open) modal.close();
    sheet();
  }
}
document.addEventListener("visibilitychange", () => {
  if (document.hidden) hideContacts();
});
window.addEventListener("pagehide", () => hideContacts(false));
function toggleContacts() {
  if (!admin) return;
  if (revealed) {
    hideContacts();
    return;
  }
  const region = r;
  pop(
    "Show contacts",
    '<form id="showContacts">' +
      field("pass", "Private password", "", "password") +
      '<button class="rose">Show</button><p role="alert" id="contactError"></p></form>',
  );
  const f = $("showContacts");
  f.onsubmit = async (e) => {
    e.preventDefault();
    const pass = f.elements.pass.value;
    f.reset();
    f.querySelector("button").disabled = true;
    try {
      await pending;
      if (failure) throw Error(failure);
      const out = await api("exportContacts", {
        scope: "shared",
        region,
        pass,
      });
      if (r !== region || v !== 1 || f !== $("showContacts")) return;
      revealed = {
        region,
        pass,
        values: new Map(out.rows.map((x) => [x.id, x.contact])),
      };
      modal.close();
      sheet();
      revealTimer = setTimeout(hideContacts, 120000);
    } catch (err) {
      if (f === $("showContacts")) {
        $("contactError").textContent = err.message;
        f.querySelector("button").disabled = false;
      }
    }
  };
}
function editVisibleContact(id) {
  if (!admin) return;
  if (!revealed) return toggleContacts();
  const active = revealed,
    region = r;
  pop(
    "Edit contact · " + recordById(id).ngo,
    '<form id="editVisible" autocomplete="off">' +
      field(
        "value",
        "Phone or email",
        active.values.get(id) || "",
        "text",
        false,
      ) +
      '<button class="rose">Save</button><p role="alert" id="contactError"></p></form>',
  );
  const f = $("editVisible");
  f.onsubmit = async (e) => {
    e.preventDefault();
    const value = f.elements.value.value.trim();
    f.querySelector("button").disabled = true;
    try {
      await pending;
      if (failure) throw Error(failure);
      if (active !== revealed) throw Error("Unlock contacts again.");
      const base = state.shared,
        version = base.version;
      const result = await api("updateContact", {
        scope: "shared",
        region,
        id,
        value,
        pass: active.pass,
        version,
      });
      if (state.shared === base && base.version === version) {
        const snapshot = JSON.parse(base.base),
          row = snapshot[region].orgs.find((o) => o.id === id),
          live = db[region].orgs.find((o) => o.id === id);
        if (row && live) {
          row.hasContact = live.hasContact = !!value;
          base.base = JSON.stringify(snapshot);
          base.queued = JSON.stringify(db);
          base.version = result.version;
        }
      }
      if (active === revealed) active.values.set(id, value);
      modal.close();
      render();
    } catch (err) {
      if (f === $("editVisible")) {
        $("contactError").textContent = err.message;
        f.querySelector("button").disabled = false;
      }
    }
  };
}
function deleteDirectory(id) {
  hideContacts(false);
  sheet();
  const b = D(),
    region = r;
  pop(
    "Delete NGOs or centres",
    '<form id="deleteForm"><p>Select records to delete. Selecting an NGO also deletes its centres, notes and operations.</p><input id="deleteSearch" placeholder="Find records"><div class="actions">' +
      btn("Select all", "selectDelete(true)", "light") +
      btn("Clear", "selectDelete(false)", "light") +
      '<span id="deleteCount"></span></div><div id="deleteItems">' +
      b.orgs
        .slice()
        .sort((a, b) => a.ngo.localeCompare(b.ngo))
        .map(
          (o) =>
            '<section data-label="' +
            esc(
              norm(
                o.ngo +
                  " " +
                  childrenOf(o)
                    .map((c) => c.name)
                    .join(" "),
              ),
            ) +
            '"><label><input type="checkbox" name="org" value="' +
            o.id +
            '"> <b>' +
            esc(o.ngo) +
            "</b></label>" +
            childrenOf(o)
              .map(
                (c) =>
                  '<label class="indent"><input type="checkbox" name="centre" value="' +
                  c.id +
                  '"> ' +
                  esc(c.name) +
                  "</label>",
              )
              .join("") +
            "</section>",
        )
        .join("") +
      '</div><label>Type DELETE to confirm<input name="confirm" required autocomplete="off"></label><button class="danger" disabled id="deleteSubmit">Delete selected</button></form>',
  );
  const f = $("deleteForm");
  const count = () => {
    const n = f.querySelectorAll("input[type=checkbox]:checked").length;
    $("deleteCount").textContent = n + " selected";
    $("deleteSubmit").disabled = !n || f.elements.confirm.value !== "DELETE";
  };
  f.oninput = count;
  f.onchange = (e) => {
    const box = e.target;
    if (box.name === "org")
      box
        .closest("section")
        .querySelectorAll("[name=centre]")
        .forEach((c) => (c.checked = box.checked));
    else if (box.name === "centre" && !box.checked)
      box.closest("section").querySelector("[name=org]").checked = false;
    count();
  };
  $("deleteSearch").oninput = (e) => {
    for (const row of $("deleteItems").children)
      row.hidden = !row.dataset.label.includes(norm(e.target.value));
  };
  if (id) {
    const box = Array.from(f.querySelectorAll("input[type=checkbox]")).find(
      (x) => x.value === id,
    );
    if (!box) {
      modal.close();
      return;
    }
    box.click();
    for (const item of [...f.querySelectorAll("input[type=checkbox]")]) {
      if (!item.checked) item.closest("label").remove();
      else item.hidden = true;
    }
    for (const row of [...$("deleteItems").children])
      if (!row.contains(box)) row.remove();
    $("deleteSearch").remove();
    f.querySelector(".actions").replaceChildren($("deleteCount"));
    f.querySelector("p").textContent =
      box.name === "org"
        ? "This deletes the NGO, its centres, notes, contacts and operations."
        : "This deletes only this centre and its notes. The NGO stays.";
    f.elements.confirm.focus();
  }
  f.onsubmit = (e) => {
    e.preventDefault();
    if (r !== region || f.elements.confirm.value !== "DELETE") return;
    const data = new FormData(f),
      orgIds = new Set(data.getAll("org")),
      centreIds = new Set(data.getAll("centre"));
    for (const o of b.orgs)
      if (orgIds.has(o.id)) for (const c of childrenOf(o)) centreIds.add(c.id);
    if (b.logs) b.logs = b.logs.filter((t) => !orgIds.has(t.link));
    b.events = (b.events || []).filter((e) => !orgIds.has(e.org));
    b.orgs = b.orgs.filter((o) => !orgIds.has(o.id));
    b.centres = b.centres.filter((c) => !centreIds.has(c.id));
    b.tasks = b.tasks.filter(
      (t) => !orgIds.has(t.link) && !centreIds.has(t.link),
    );
    modal.close();
    render();
    notify(orgIds.size + " NGOs · " + centreIds.size + " centres deleted");
  };
}
function selectDelete(flag) {
  const f = $("deleteForm");
  f.querySelectorAll("input[type=checkbox]").forEach((x) => {
    if (!flag || !x.closest("section").hidden) x.checked = flag;
  });
  f.dispatchEvent(new Event("input"));
}
function elapsed(s) {
  if (!s) return "—";
  const n = Math.round((Date.parse(istToday()) - Date.parse(s)) / 86400000);
  return !Number.isFinite(n)
    ? "—"
    : !n
      ? "Today"
      : (n < 0 ? "In " : "") +
        Math.abs(n) +
        (Math.abs(n) === 1 ? " day" : " days") +
        (n > 0 ? " ago" : "");
}
function coverage() {
  pop(
    "South & West",
    '<img class="mapBig" src="./india.svg" alt="DFP coverage highlighted in red"><p>Andhra Pradesh · Goa · Gujarat · Karnataka · Kerala · Madhya Pradesh · Maharashtra · Rajasthan · Tamil Nadu · Telangana</p><p>Andaman and Nicobar Islands · Daman and Diu · Lakshadweep · Puducherry</p><small>Territory markers enlarged. Adapted from <a href="https://mapsvg.com/maps/india">MapSVG</a> via @svg-maps/india · <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a></small>',
  );
}
const models = ["Raw material", "Cooked meal"],
  istToday = () => new Date(Date.now() + 19800000).toISOString().slice(0, 10);
function vendorNames() {
  return unique(D().orgs.map((o) => o.vendor));
}
const groups = [
  ["cost", "suppliers", "bid", "feedback"],
  ["compliance"],
  ["event"],
  ["message"],
];
const kinds = {
  cost: ["Purchase orders", "Cost ID", "ngo vendor raised due"],
  suppliers: ["Vendors", "Vendor", "vendor model ngo"],
  bid: ["Rebidding", "Rebidding", "ngo reason submitted out done"],
  feedback: ["Vendor feedback", "Feedback", "vendor feedback date status"],
  compliance: ["Compliance", "Compliance", "ngo follow date"],
  event: ["Events", "Event", "ngo title date context notes"],
  message: ["Communication", "Communication", "message ngo pm mail whatsapp"],
  query: [
    "Queries & requests",
    "Query or request",
    "ngo category query date status reply",
  ],
  pipeline: [
    "Pipeline",
    "School",
    "name state stage reached scheduled visit details",
  ],
  best: ["Repository", "School", "name state details"],
};
const fields = {
  ngo: "NGO",
  vendor: "Vendor",
  raised: "Cost ID",
  due: "Next Cost ID due",
  model: "Meal model",
  reason: "Reason",
  submitted: "Form submitted",
  out: "Out for bidding",
  done: "Bid completed",
  feedback: "Feedback or request",
  date: "Date",
  status: "Status",
  follow: "Compliance and follow-up",
  title: "Event",
  context: "Context",
  notes: "Notes",
  message: "Message",
  pm: "PM",
  mail: "Email",
  whatsapp: "WhatsApp",
  category: "Topic",
  query: "Query or request",
  reply: "Response",
  name: "School",
  state: "State",
  stage: "Stage",
  reached: "Contacted",
  scheduled: "Visit scheduled",
  visit: "Visit date",
  details: "Details",
};
const checks33 = [
    "raised",
    "out",
    "done",
    "mail",
    "whatsapp",
    "reached",
    "scheduled",
  ],
  dates33 = ["date", "submitted", "visit"];
let group = 0,
  section = 0,
  modelFilter = "",
  trackFilter = "",
  visible = [],
  vendorFilter = "";
const kindNow = () =>
  v === 8
    ? "query"
    : v === 5
      ? best
        ? "best"
        : "pipeline"
      : groups[group][section];
const keysFor = (k) => kinds[k][2].split(" ");
function opSwitch(g, s) {
  group = g;
  section = s;
  trackFilter =
    filter =
    locationFilter =
    vendorFilter =
    pmFilter =
    modelFilter =
    condition =
      "";
  render();
}
function asRows(k, b = D()) {
  let a = (b.logs || [])
    .filter((x) => x.kind === k)
    .map((x) => ({
      ...x,
      origin: "logs",
      ngo: b.orgs.find((o) => o.id === x.link)?.ngo || x.ngo,
    }));
  const mapped = (o, data) =>
    a.push({ ...data, ngo: o.ngo, id: o.id, origin: "org" });
  for (const o of b.orgs) {
    if (k === "cost" && !o.hideCost)
      mapped(o, {
        vendor: o.vendor || "",
        raised: o.cost === "Raised" ? "Yes" : "No",
        due: (o.nextCost || "").slice(0, 7),
      });
    if (k === "suppliers" && o.vendor && !o.hideSupply)
      mapped(o, { vendor: o.vendor, model: o.model });
    if (
      k === "bid" &&
      (o.bidNote ||
        o.bidDate ||
        o.bidOut ||
        o.bidDone ||
        (o.bid && o.bid !== "Not initiated"))
    )
      mapped(o, {
        reason: o.bidNote,
        submitted: o.bidDate,
        out: o.bidOut || "No",
        done: o.bidDone || (o.bid === "Completed" ? "Yes" : "No"),
      });
    if (k === "compliance" && o.compliance)
      mapped(o, { follow: o.compliance, date: o.reviewDate });
  }
  if (k === "feedback")
    a.push(...(b.vendors || []).map((x) => ({ ...x, origin: "vendors" })));
  if (k === "event")
    a.push(
      ...(b.events || []).map((x) => ({
        ...x,
        origin: "events",
        ngo: b.orgs.find((o) => o.id === x.org)?.ngo || x.ngo,
        notes: x.text,
      })),
    );
  if (k === "pipeline" || k === "best")
    return (b.schools || [])
      .filter((x) => x.best === (k === "best"))
      .map((x) => ({ ...x, origin: "schools" }));
  return a;
}
function lateCost(x) {
  return x.raised !== "Yes" && x.due && istToday() >= x.due + "-10";
}
function removeTrack(b, k, x) {
  if (x.origin === "org") {
    const o = b.orgs.find((o) => o.id === x.id);
    if (k === "cost")
      Object.assign(o, { hideCost: true, cost: "", nextCost: "" });
    if (k === "suppliers") o.hideSupply = true;
    if (k === "bid")
      for (const key of [
        "bid",
        "bidNote",
        "bidDate",
        "bidOut",
        "bidDone",
        "price",
        "proposal",
      ])
        delete o[key];
    if (k === "compliance") {
      delete o.compliance;
      delete o.reviewDate;
    }
  } else {
    const key = x.origin || "logs";
    b[key] = b[key].filter((y) => y.id !== x.id);
  }
}
function choices33(k, f) {
  if (checks33.includes(f)) return ["No", "Yes"];
  if (f === "status")
    return k === "query"
      ? ["Open", "Resolved"]
      : ["Open", "Resolved", "Positive feedback"];
  if (f === "stage") return stages;
  if (f === "model") return ["", ...models];
}
function putTrack(b, k, input, old) {
  const z = {};
  for (const f of keysFor(k)) {
    let val = String(input[f] || "").trim();
    const opts = choices33(k, f);
    if (opts) {
      if (checks33.includes(f) && /^(true|1|raised|checked)$/i.test(val))
        val = "Yes";
      if (checks33.includes(f) && /^(false|0|pending|unchecked)$/i.test(val))
        val = "No";
      val = val ? opts.find((t) => norm(t) === norm(val)) : opts[0];
      if (val === undefined) throw Error("Check " + fields[f]);
    }
    if (f === "due" && val) {
      val = val.replace(/^(\d{4}-\d\d)-\d\d$/, "$1");
      if (!/^\d{4}-(0[1-9]|1[012])$/.test(val))
        throw Error("Use YYYY-MM for the due month.");
    }
    if (
      dates33.includes(f) &&
      val &&
      (!/^\d{4}-\d\d-\d\d$/.test(val) ||
        !Number.isFinite(Date.parse(val)) ||
        new Date(val).toISOString().slice(0, 10) !== val)
    )
      throw Error("Use YYYY-MM-DD for dates.");
    z[f] = val;
  }
  const required = {
    feedback: ["vendor", "feedback"],
    suppliers: ["vendor"],
    cost: ["ngo"],
    bid: ["ngo", "reason"],
    compliance: ["ngo", "follow"],
    event: ["ngo", "title", "date"],
    message: ["ngo", "message"],
    query: ["ngo", "query"],
    best: ["name", "state"],
    pipeline: ["name", "state"],
  }[k];
  for (const f of required) if (!z[f]) throw Error(fields[f] + " is required.");
  const org = b.orgs.find((o) => norm(o.ngo) === norm(z.ngo || ""));

  if (org) z.ngo = org.ngo;
  if (k === "best" || k === "pipeline") {
    let schools = (b.schools ??= []),
      x =
        schools.find((t) => t.id === old?.id) ||
        schools.find(
          (t) =>
            t.best === (k === "best") &&
            identity(t.state, t.name) === identity(z.state, z.name),
        );
    if (z.visit) z.scheduled = "Yes";
    if (z.stage === stages[2]) z.reached = "Yes";
    if (x) Object.assign(x, z);
    else schools.push({ ...z, id: uid(), best: k === "best" });
    return;
  }
  if (k === "feedback") {
    const list = (b.vendors ??= []),
      x = list.find((t) => t.id === old?.id);
    if (x) Object.assign(x, z);
    else
      list.push({
        id: uid(),
        category: "",
        ngo: "",
        centre: "",
        state: "",
        ...z,
      });
    return;
  }
  if (k === "event" && old?.origin === "events" && org) {
    Object.assign(
      b.events.find((x) => x.id === old.id),
      {
        org: org.id,
        title: z.title,
        text: z.notes,
        date: z.date,
        context: z.context,
      },
    );
    return;
  }
  if (old?.origin === "org") {
    const o = b.orgs.find((t) => t.id === old.id);
    if (k === "bid") {
      Object.assign(o, {
        bidNote: z.reason,
        bidDate: z.submitted,
        bidDone: z.done,
        bidOut: z.out,
        bid:
          z.done === "Yes"
            ? "Completed"
            : z.out === "Yes"
              ? "In progress"
              : "Requested",
      });
      return;
    }
    if (k === "compliance") {
      Object.assign(o, { compliance: z.follow, reviewDate: z.date });
      return;
    }
  }
  if (k === "cost" && org) {
    if (z.vendor && org.vendor && norm(z.vendor) !== norm(org.vendor))
      throw Error("Change this NGO’s vendor in the directory first.");
    if (old?.origin === "logs") removeTrack(b, k, old);
    if (z.vendor && !org.vendor) org.vendor = z.vendor;
    Object.assign(org, {
      cost: z.raised === "Yes" ? "Raised" : "Pending",
      nextCost: z.due,
      hideCost: false,
    });
    return;
  }
  if (
    k === "suppliers" &&
    org &&
    (!org.vendor ||
      norm(org.vendor) === norm(z.vendor) ||
      old?.origin === "org")
  ) {
    if (old?.origin === "logs") removeTrack(b, k, old);
    Object.assign(org, { vendor: z.vendor, model: z.model, hideSupply: false });
    return;
  }
  if (k === "message" && !z.pm) z.pm = org?.pm || "";
  const logs = (b.logs ??= []);
  let x = logs.find((y) => y.id === old?.id);
  if (k === "message" || k === "cost") {
    const same = logs.find(
      (y) =>
        y.kind === k &&
        ((org && y.link === org.id) || norm(y.ngo) === norm(z.ngo)) &&
        y.message === z.message,
    );
    if (x && same && same !== x) throw Error("This entry already exists.");
    x = x || same;
  }
  if (old?.origin === "events") removeTrack(b, k, old);
  if (x) Object.assign(x, z, { link: org?.id || "" });
  else logs.push({ ...z, kind: k, link: org?.id || "", id: uid() });
}
function trackEdit(id) {
  const k = kindNow(),
    x = asRows(k).find((x) => x.id === id);
  const all = k === "message" && !x;
  let html = all ? pick("audience", "Recipients", ["All NGOs", "One NGO"]) : "";
  for (const f of keysFor(k)) {
    const val = x?.[f] ?? (f === "date" ? istToday() : ""),
      opts = choices33(k, f);
    if (opts) {
      html += pick(f, fields[f], opts, val);
      continue;
    }
    let type = dates33.includes(f)
      ? "date"
      : f === "due"
        ? "month"
        : [
              "reason",
              "feedback",
              "follow",
              "context",
              "notes",
              "query",
              "reply",
              "message",
            ].includes(f)
          ? "area"
          : "text";
    let el = field(f, fields[f], val, type, false);
    if (f === "ngo" && x && (x.origin === "org" || k === "cost"))
      el = el.replace("<input ", "<input readonly ");
    if (f === "vendor" && k === "cost" && x?.origin === "org")
      el = el.replace("<input ", "<input readonly ");
    if (["ngo", "vendor", "category"].includes(f)) {
      const items =
        f === "ngo"
          ? D().orgs.map((o) => o.ngo)
          : f === "category"
            ? asRows(k).map((t) => t.category)
            : k === "feedback"
              ? asRows(k).map((t) => t.vendor)
              : vendorNames();
      el =
        el.replace("<input ", '<input list="suggest' + f + '" ') +
        '<datalist id="suggest' +
        f +
        '">' +
        options(unique(items)) +
        "</datalist>";
    }
    html += el;
  }
  form(
    (x ? "Edit " : "New ") + kinds[k][1],
    html,
    (z) => {
      try {
        if (all && z.audience === "All NGOs") {
          if (!D().orgs.length) throw Error("Choose One NGO to enter a name.");
          if (asRows(k).some((t) => norm(t.message) === norm(z.message)))
            throw Error("Use a new message title to preserve previous ticks.");
          for (const o of D().orgs)
            putTrack(D(), k, {
              ...z,
              ngo: o.ngo,
              pm: o.pm || "",
              mail: "No",
              whatsapp: "No",
            });
        } else putTrack(D(), k, z, x);
        trackFilter = filter = pmFilter = locationFilter = vendorFilter = "";
      } catch (e) {
        alert(e.message);
        return false;
      }
    },
    x ? () => removeTrack(D(), k, x) : null,
  );
  const f = $("edit").elements;
  if (all) {
    const toggle = () => {
      for (const key of ["ngo", "pm", "mail", "whatsapp"])
        f[key].parentElement.hidden = f.audience.value === "All NGOs";
    };
    f.audience.onchange = toggle;
    toggle();
  }
  if (f.due && x)
    f.due.onchange = () => {
      if (x.due && f.due.value !== x.due) f.raised.value = "No";
    };
  if (f.ngo)
    f.ngo.oninput = () => {
      const o = D().orgs.find((o) => norm(o.ngo) === norm(f.ngo.value));
      if (f.pm) f.pm.value = o?.pm || "";
      if (k === "cost") {
        f.vendor.value = o?.vendor || "";
        f.vendor.readOnly = !!o?.vendor;
        f.due.value = (o?.nextCost || "").slice(0, 7);
        f.raised.value = o?.cost === "Raised" ? "Yes" : "No";
      }
    };
}
function changeTrack(i, f, val) {
  const x = visible[i],
    k = kindNow();
  if (
    k === "cost" &&
    f === "due" &&
    x.due &&
    val !== x.due &&
    x.raised === "Yes"
  )
    x.raised = "No";
  try {
    putTrack(D(), k, { ...x, [f]: val }, x);
    render();
  } catch (e) {
    alert(e.message);
    sheet();
  }
}
function tools33() {
  return (
    btn("Import CSV", "importTrack()", "light") +
    (admin ? btn(padlock + "Export CSV", "exportTrack()", "light") : "") +
    btn("Delete", "deleteTrack()", "light")
  );
}
function operations() {
  const k = kindNow(),
    keys = keysFor(k),
    pool = asRows(k);
  const nav =
    v === 8
      ? ""
      : '<div class="opsNav"><div class="modes">' +
        ["Supply", "Compliance", "Events", "Communication"]
          .map((s, i) =>
            btn(s, "opSwitch(" + i + ",0)", i === group ? "mode on" : "mode"),
          )
          .join("") +
        "</div>" +
        (!group
          ? '<div class="segments">' +
            groups[0]
              .map((t, i) =>
                btn(
                  kinds[t][0],
                  "opSwitch(0," + i + ")",
                  i === section ? "on" : "",
                ),
              )
              .join("") +
            "</div>"
          : "") +
        "</div>";
  const topic =
    k === "message"
      ? "message"
      : k === "query"
        ? "category"
        : k === "feedback" || k === "suppliers"
          ? "vendor"
          : "";
  const state =
    k === "message"
      ? ["Pending", "Communicated"]
      : k === "query" || k === "feedback"
        ? unique(pool.map((t) => t.status))
        : k === "cost"
          ? ["Raised", "Not raised", "Overdue"]
          : [];
  const optionsBar =
    (topic
      ? choice(
          "All " + (topic === "category" ? "topics" : topic + "s"),
          unique(pool.map((x) => x[topic])),
          trackFilter,
          "trackFilter=this.value;sheet()",
        )
      : "") +
    (state.length
      ? choice(
          "All statuses",
          state,
          vendorFilter,
          "vendorFilter=this.value;sheet()",
        )
      : "") +
    (k === "message" || k === "cost"
      ? choice(
          "All PMs",
          unique(pool.map((x) => x.pm || recordById(x.id)?.pm)),
          pmFilter,
          "pmFilter=this.value;sheet()",
        )
      : "");
  visible = pool
    .filter((x) => {
      const pm = x.pm || recordById(x.id)?.pm || "";
      const status =
        k === "message"
          ? x.mail === "Yes" || x.whatsapp === "Yes"
            ? "Communicated"
            : "Pending"
          : k === "cost"
            ? x.raised === "Yes"
              ? "Raised"
              : "Not raised"
            : x.status;
      return (
        (!pmFilter || pm === pmFilter) &&
        (!trackFilter || x[topic] === trackFilter) &&
        (!vendorFilter ||
          status === vendorFilter ||
          (vendorFilter === "Overdue" && lateCost(x))) &&
        norm(
          [...keys.map((f) => x[f]), pm, x.centre, x.state].join(" "),
        ).includes(norm(filter))
      );
    })
    .sort((a, b) =>
      k === "cost"
        ? Number(!!lateCost(b)) - Number(!!lateCost(a)) ||
          (a.ngo || "").localeCompare(b.ngo)
        : k === "suppliers"
          ? a.vendor.localeCompare(b.vendor)
          : String(b.date || "").localeCompare(a.date || ""),
    );
  let rows = visible
    .map(
      (x, i) =>
        "<tr>" +
        keys
          .map((f) => {
            const value = x[f] || "",
              action = "trackEdit('" + x.id + "')";
            let html = cellButton(
              fields[f],
              action,
              value || "—",
              f === keys[0] ? "dark" : "",
            );
            if (checks33.includes(f))
              html =
                '<input type="checkbox" aria-label="' +
                esc(fields[f]) +
                '" ' +
                (value === "Yes" ? "checked" : "") +
                ' onchange="changeTrack(' +
                i +
                ",'" +
                f +
                "',this.checked?'Yes':'No')\">";
            if (f === "due")
              html =
                '<input type="month" aria-label="Next Cost ID due" value="' +
                esc(value) +
                '" onchange="changeTrack(' +
                i +
                ",'due',this.value)\">" +
                (lateCost(x) ? '<small class="dueLate">Overdue</small>' : "");
            if (f === "date" && ["compliance", "event"].includes(k) && value)
              html += "<small>" + elapsed(value) + "</small>";
            if (k === "feedback" && f === "vendor")
              html +=
                "<small>" +
                esc(
                  [x.ngo, x.centre, x.state, x.category]
                    .filter(Boolean)
                    .join(" · "),
                ) +
                "</small>";
            return (
              '<td data-field="' +
              f +
              '" data-caption="' +
              esc(fields[f]) +
              '">' +
              html +
              "</td>"
            );
          })
          .join("") +
        "</tr>",
    )
    .join("");
  let summary = "";
  if (k === "query" && visible.length)
    summary = unique(visible.map((x) => x.category))
      .map((t) =>
        btn(
          esc(t) + " · " + visible.filter((x) => x.category === t).length,
          "trackFilter=this.dataset.topic;sheet()",
          "light",
        ).replace("<button ", '<button data-topic="' + esc(t) + '" '),
      )
      .join("");
  if (k === "message" && visible.length)
    summary =
      visible.filter((x) => x.mail === "Yes" || x.whatsapp === "Yes").length +
      " of " +
      visible.length +
      " communicated";
  if (k === "suppliers" && visible.length)
    summary = unique(visible.map((x) => x.vendor))
      .map((t) => {
        const list = visible.filter((x) => x.vendor === t),
          n = unique(list.map((x) => x.ngo)).length,
          c = list.reduce((v, x) => v + (x.ngo ? childrenOf(x).length : 0), 0);
        return (
          esc(t) +
          " · " +
          n +
          (n === 1 ? " NGO" : " NGOs") +
          " · " +
          c +
          (c === 1 ? " centre" : " centres")
        );
      })
      .join("　");
  const w = keys.map((f) =>
    checks33.includes(f)
      ? 11
      : ["feedback", "follow", "query", "message", "reason"].includes(f)
        ? 32
        : f === "date"
          ? 16
          : 21,
  );
  $("page").innerHTML =
    nav +
    '<div class="toolbar"><div>' +
    optionsBar +
    "</div><div>" +
    tools33() +
    btn(
      {
        feedback: "Add feedback",
        event: "New event",
        message: "New message",
        query: "New query",
      }[k] || "Add",
      "trackEdit()",
      "rose",
    ) +
    "</div></div>" +
    (summary ? '<div class="summary33">' + summary + "</div>" : "") +
    table(
      keys.map((f) => fields[f]),
      rows,
      w.map((n) => (100 * n) / w.reduce((a, b) => a + b)),
    ) +
    (rows ? "" : empty("No matching records."));
}
function downloadRows(k, rows) {
  const keys = keysFor(k),
    csv = [
      keys.map((f) => fields[f]),
      ...rows.map((x) => keys.map((f) => x[f] || "")),
    ]
      .map((row) =>
        row
          .map(
            (v) =>
              '"' +
              String(v)
                .replace(/^(\s*[=+@-])/, "'$1")
                .replaceAll('"', '""') +
              '"',
          )
          .join(","),
      )
      .join("\r\n");
  const a = document.createElement("a");
  a.href = URL.createObjectURL(
    new Blob(["\uFEFF" + csv], { type: "text/csv" }),
  );
  a.download = regions[r] + "-" + k + (rows.length ? "" : "-template") + ".csv";
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1500);
}
function exportTrack() {
  const k = kindNow(),
    rows = asRows(k);
  pop(
    "Export CSV",
    '<form id="trackPass">' +
      field("pass", "Password", "", "password") +
      '<button class="rose">Download CSV</button></form>',
  );
  $("trackPass").onsubmit = async (e) => {
    e.preventDefault();
    const f = e.target;
    try {
      await api("checkExport", { pass: f.elements.pass.value });
      if (f.isConnected && modal.open) {
        downloadRows(k, rows);
        modal.close();
      }
    } catch (err) {
      alert(err.message);
    }
  };
}
function importTrack() {
  const k = kindNow(),
    keys = keysFor(k);
  pop(
    "Import CSV",
    '<form id="trackFile">' +
      btn("Download template", "downloadRows(kindNow(),[])", "light") +
      '<input type="file" required accept=".csv" id="upload33"><p class="sub">' +
      keys.map((f) => fields[f]).join(" · ") +
      '</p><button class="rose">Import</button></form>',
  );
  $("trackFile").onsubmit = async (e) => {
    e.preventDefault();
    const f = e.target;
    try {
      const [header, ...rows] = readCSV(await $("upload33").files[0].text());
      if (!f.isConnected || !modal.open) return;
      if (!rows.length) throw Error("Choose a CSV with at least one record.");
      const idx = keys.map((key) =>
        header.findIndex((n) =>
          [fields[key], key, key === "ngo" ? "NGO name" : fields[key]].some(
            (t) => norm(t) === norm(n),
          ),
        ),
      );
      const copy = structuredClone(D());
      rows.forEach((row, i) => {
        const data = Object.fromEntries(
          keys.map((key, j) => [key, row[idx[j]] || ""]),
        );
        try {
          if (k === "cost" || k === "suppliers") {
            const o = copy.orgs.find((t) => norm(t.ngo) === norm(data.ngo));
            if (k === "cost" && o) {
              if (idx[keys.indexOf("raised")] < 0)
                data.raised = o.cost === "Raised" ? "Yes" : "No";
              if (idx[keys.indexOf("due")] < 0) data.due = o.nextCost || "";
            }
            if (k === "suppliers" && o && !data.model)
              data.model = o.model || "";
          }
          putTrack(copy, k, data);
        } catch (err) {
          throw Error("Row " + (i + 2) + " · " + err.message);
        }
      });
      Object.assign(D(), copy);
      filter = locationFilter = vendorFilter = pmFilter = trackFilter = "";
      modal.close();
      render();
      notify(rows.length + " imported");
    } catch (err) {
      alert(err.message);
    }
  };
}
function deleteTrack() {
  const k = kindNow(),
    rows = visible.slice();
  pop(
    "Delete · " + kinds[k][0],
    '<form id="purge"><p class="sub">Only selected entries in this view will be removed. The NGO directory stays intact.</p><div class="actions">' +
      btn("Select all", "pickRows(true)", "light") +
      btn("Clear", "pickRows(false)", "light") +
      '<small id="nRows"></small></div><div class="deleteRows">' +
      rows
        .map(
          (x, i) =>
            '<label><input type="checkbox" name="row" value="' +
            i +
            '">' +
            esc(
              keysFor(k)
                .map((f) => x[f])
                .filter(Boolean)
                .join(" · ")
                .slice(0, 145),
            ) +
            "</label>",
        )
        .join("") +
      "</div>" +
      field("confirm", "Type DELETE to confirm") +
      '<button class="danger" disabled>Delete selected</button></form>',
  );
  const f = $("purge");
  f.oninput = () => {
    const n = f.querySelectorAll("input:checked").length;
    $("nRows").textContent = n + " selected";
    f.querySelector(".danger").disabled =
      !n || f.elements.confirm.value !== "DELETE";
  };
  f.onsubmit = (e) => {
    e.preventDefault();
    if (f.elements.confirm.value !== "DELETE") return;
    for (const i of new FormData(f).getAll("row")) removeTrack(D(), k, rows[i]);
    modal.close();
    trackFilter = filter = vendorFilter = pmFilter = locationFilter = "";
    render();
  };
}
function pickRows(on) {
  $("purge")
    .querySelectorAll("input[type=checkbox]")
    .forEach((x) => (x.checked = on));
  $("purge").oninput();
}
async function dashboard() {
  const region = askRegion;
  try {
    const x = await api("dashboard", { region });
    if (v !== 7 || askMode !== "Dashboard" || region !== askRegion) return;
    asked = region;
    answerData = {
      metrics: x.metrics,
      answer: "Live totals · No AI credits used",
    };
    drawAnswer();
  } catch (e) {
    notify(e.message);
  }
}
function sheet() {
  if (v === 4) return operations();
  if (v === 5) return schoolView();
  const ops = false;
  const orgs = D()
    .orgs.filter((o) => {
      const kids = childrenOf(o);
      const vals = {
        Vendor: o.vendor,
        Model: o.model,
        PM: o.pm,
        State: orgStates(o).join(" "),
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
        ((ops && group === 0 && section === 1) ||
          !vendorFilter ||
          o.vendor === vendorFilter) &&
        (!modelFilter || o.model === modelFilter) &&
        (!locationFilter ||
          orgStates(o).includes(locationFilter) ||
          (locationFilter === "Unassigned" && !orgStates(o).length)) &&
        (!pmFilter || (o.pm || "Unassigned") === pmFilter) &&
        (!condition ||
          (condition === "Is empty"
            ? !val
            : condition === "Is filled"
              ? !!val
              : norm(val).includes(norm(phrase)))) &&
        norm(
          [
            ...Object.values(vals),
            recordText(o),
            o.bidNote,
            o.compliance,
            o.mou,
            o.addendum,
            o.legal,
            ...(D().events || [])
              .filter((e) => e.org === o.id)
              .map((e) => Object.values(e).join(" ")),
          ].join(" "),
        ).includes(norm(filter))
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
    choice(
      "All vendors",
      vendorNames(),
      vendorFilter,
      "vendorFilter=this.value;sheet()",
    ) +
    choice(
      "Meal model",
      models,
      modelFilter,
      "modelFilter=this.value;sheet()",
    ) +
    choice(
      "All states",
      unique([...D().orgs.flatMap(orgStates), "Unassigned"]),
      locationFilter,
      "locationFilter=this.value;sheet()",
    ) +
    (ops ? "" : btn("Filter", "filterDialog()", "light")) +
    (condition
      ? btn(esc(column) + " ×", "condition=phrase='';sheet()", "chip selected")
      : "");

  const actions =
    btn("Import CSV", "uploadCSV()", "light") +
    (admin ? btn(padlock + "Export CSV", "contactPrompt()", "light") : "") +
    btn("Delete", "deleteDirectory()", "light") +
    btn("Add", "addMenu()", "rose");
  let rows = "";
  for (const o of orgs) {
    const id = o.id,
      kids = childrenOf(o),
      edit = "profile('" + id + "')",
      notes = otherNotes(o);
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
      (o.vendor || o.model
        ? btn(
            esc([o.vendor, o.model].filter(Boolean).join(" · ")),
            edit,
            "tagline",
          )
        : "") +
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
      cellButton("State", edit, orgStates(o).join(", ")) +
      "</td><td>" +
      cellButton("Edit head", edit, o.founder?.name) +
      `<button class="secret" aria-label="Head contact" onclick="editVisibleContact('${id}')">` +
      (revealed
        ? esc(revealed.values.get(id) || "Edit contact")
        : o.hasContact
          ? "••••••"
          : "") +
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
          '</td><td colspan="3">' +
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
    table(
      [
        "PM",
        "NGO",
        "State",
        !admin
          ? "Head & contact"
          : "Head & contact " +
            '<button class="eye" title="' +
            (revealed ? "Hide contacts" : "Show contacts") +
            '" aria-label="' +
            (revealed ? "Hide contacts" : "Show contacts") +
            '" onclick="toggleContacts()">' +
            eye +
            "</button>",
        "Context",
        "Notes",
      ],
      rows,
      [11, 23, 12, 18, 18, 18],
    ) +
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
            "Vendor",
            "Meal model",
            "Next Cost ID due",
            "NGO state",
            "Centre state",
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
            "Compliance",
            "Current price",
            "Proposed price",
            "Rebidding",
            "Bid notes",
            "Form submitted",
            "Out for bidding",
            "Bid completed",
            "Tracked since",
          ],
          ...out.rows.flatMap((x) => {
            const o = x.org;
            return (x.kids.length ? x.kids : [null]).map((c) => [
              o.pm || "",
              o.ngo,
              o.vendor || "",
              o.model || "",
              (o.nextCost || "").slice(0, 7),
              o.state || "",
              c?.state || "",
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
              o.compliance || "",
              o.price || "",
              o.proposal || "",
              o.bid || "",
              o.bidNote || "",
              o.bidDate || "",
              o.bidOut || "",
              o.bidDone || "",
              o.reviewDate || "",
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
      stateField(
        c?.state ||
          D().orgs.find((o) => norm(o.ngo) === norm(c?.ngo || ""))?.state,
      ) +
      field("note", "New note (optional)", "", "area", false),
    (o) => {
      if (!o.ngo || !o.name) return false;
      if (b.centres.some((x) => x !== c && norm(x.name) === norm(o.name))) {
        alert("This centre already exists.");
        return false;
      }
      if (!c) {
        c = { id: uid(), history: [] };
        b.centres.push(c);
      }
      c.ngo = o.ngo;
      c.name = o.name;
      c.state = canonicalState(o.state);
      if (o.note) c.history.unshift({ text: o.note, d: Date.now() });
      filter = "";
      syncOrgs();
      collapsed.clear();
      expanded.add(D().orgs.find((x) => norm(x.ngo) === norm(o.ngo)).id);
    },
  );
  if (c)
    $("edit")
      .querySelector(".actions")
      .insertAdjacentHTML(
        "afterbegin",
        btn("Delete centre", "deleteDirectory('" + id + "')", "late"),
      );
}
function templateCSV() {
  let a = document.createElement("a");
  a.href = URL.createObjectURL(
    new Blob(["Centre name,NGO name,PM name,State,Vendor,Meal model\r\n"], {
      type: "text/csv",
    }),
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
    '<p class="quiet">Use Centre name, NGO name, optional PM name, State, Vendor and Meal model. A supplied PM updates the NGO assignment. Leave Centre name blank to add just the NGO. A header row is optional.</p>' +
      btn("Download CSV template", "templateCSV()", "sub light") +
      '<input id="file" type="file" accept=".csv,text/csv"><div id="preview"></div><p class="sub">Names are matched ignoring case and extra spaces. Centre names are unique within each region. Same NGO may appear on multiple rows. Conflicting centre ownership is rejected. Missing rows stay in the notebook.</p><div class="actions">' +
      btn("Cancel", "modal.close()") +
      '<button class="rose" id="importBtn" disabled>Import</button></div>',
  );
  const links = new Map(),
    assignments = new Map(),
    statesByCentre = new Map(),
    statesByOrg = new Map();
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
      let pm = -1,
        st = -1,
        vi = -1,
        mi = -1;
      links.clear();
      const pos = (keys) => headers.findIndex((x) => keys.includes(x));
      const ai = pos(["ngo", "ngoname", "organisation", "organization"]),
        bi = pos(["centre", "centrename", "center", "centername"]);
      if (ai >= 0 && bi >= 0) {
        a = ai;
        b = bi;
        pm = pos(["pm", "pmname", "portfoliomanager"]);
        st = pos(["state"]);
        vi = pos(["vendor"]);
        mi = pos(["mealmodel", "model"]);
        data.shift();
      } else if (headers.length >= 3) {
        pm = 2;
        if (headers.length >= 4) st = 3;
        if (headers.length >= 5) vi = 4;
        if (headers.length === 6) mi = 5;
      }
      if (
        headers.length !==
        2 +
          (pm >= 0 ? 1 : 0) +
          (st >= 0 ? 1 : 0) +
          (vi >= 0 ? 1 : 0) +
          (mi >= 0 ? 1 : 0)
      )
        throw Error(
          "Use Centre name, NGO name, optional PM name, State, Vendor and Meal model.",
        );
      assignments.clear();
      statesByCentre.clear();
      statesByOrg.clear();
      const owner = new Map(
        D().centres.map((c) => [norm(c.name), norm(c.ngo)]),
      );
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
        for (const [key, idx] of [
          ["vendor", vi],
          ["model", mi],
        ])
          if (row[idx]) {
            const m = links.get(norm(ngo)) || {},
              value =
                key === "model"
                  ? models.find((n) => norm(n) === norm(row[idx]))
                  : row[idx];
            if (!value)
              throw Error("Choose Raw material or Cooked meal for " + ngo);
            if (m[key] && norm(m[key]) !== norm(value))
              throw Error("Conflicting " + key + " for " + ngo);
            m[key] = value;
            links.set(norm(ngo), m);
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
        if (
          name &&
          owner.has(norm(name)) &&
          owner.get(norm(name)) !== norm(ngo)
        )
          throw Error("Centre already belongs to another NGO: " + name);
        if (name) owner.set(norm(name), norm(ngo));
        if (row[st]) {
          const map = name ? statesByCentre : statesByOrg;
          const key = norm(name || ngo),
            value = canonicalState(row[st]);
          if (map.has(key) && norm(map.get(key)) !== norm(value))
            throw Error("Conflicting state for " + (name || ngo));
          map.set(key, value);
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
      button.disabled =
        !csvRows.length &&
        !assignments.size &&
        !statesByCentre.size &&
        !statesByOrg.size &&
        !links.size;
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
    for (const o of D().orgs) Object.assign(o, links.get(norm(o.ngo)) || {});
    for (const c of D().centres)
      if (statesByCentre.has(norm(c.name)))
        c.state = statesByCentre.get(norm(c.name));
    for (const o of D().orgs)
      if (statesByOrg.has(norm(o.ngo))) o.state = statesByOrg.get(norm(o.ngo));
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
      ...(b.priorities || []).map((x) => [
        i,
        x.id,
        x.pm + " · Priority",
        x.text,
      ]),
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
    const match = b.priorities?.find((x) => x.id === id);
    if (match) {
      scopeAll = false;
      go(i, 0);
      person = match.pm === viewer || admin ? match.pm : "";
      render();
      pop(
        match.pm + " · Priority",
        "<p>" +
          esc(match.text) +
          "</p><small>" +
          esc(
            match.completed
              ? "Completed " + match.completed
              : match.due || "Open",
          ) +
          "</small>",
      );
      return;
    }
    const school = b.schools?.find((x) => x.id === id);
    if (school) {
      best = school.best;
      stage = Math.max(0, stages.indexOf(school.stage));
      go(i, 5);
      schoolEdit(id);
      return;
    }
    if (b.notes.some((n) => n.id === id)) go(i, 10);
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
let answerData,
  askRegion = "All regions",
  askMode = "Quick",
  asked = "",
  working = false;
function usageText(x) {
  return (
    "Today $" +
    x.daily.toFixed(4) +
    " / $0.15 · 31 days $" +
    x.rolling.toFixed(4) +
    " / $4.65"
  );
}
function sourceOpen(i) {
  const x = answerData.sources[i];
  if (!onTeam(x.i) || x.type === "Priority")
    return pop(x.type, "<p>" + esc(x.text) + "</p>");
  const log = db[x.i].logs?.find((t) => t.id === x.id);
  const k =
    log?.kind ||
    (x.type === "Vendor" ? "feedback" : x.type === "Event" ? "event" : null);
  if (!k) return jump(x.id, x.i);
  go(x.i, 4);
  if (k !== "query") {
    const g = groups.findIndex((a) => a.includes(k));
    opSwitch(g, groups[g].indexOf(k));
  }
  trackEdit(x.id);
}
function askView() {
  $("tabs").innerHTML = "<h2>Ask DFP</h2>";
  $("bar").innerHTML = "";
  $("foot").textContent = "Checking shared budget…";
  api("usage")
    .then((x) => {
      if (v === 7)
        $("foot").textContent = x.ready
          ? usageText(x)
          : "Add ANTHROPIC_API_KEY in Vercel to enable Claude.";
    })
    .catch(() => {
      if (v === 7) $("foot").textContent = "Usage unavailable";
    });
  $("page").innerHTML =
    '<form id="ask"><textarea name="question" maxlength="600" rows="3" required placeholder="What would you like to know about your portfolio?"></textarea><div class="toolbar"><div><select aria-label="Region" name="region">' +
    options(["All regions", "South", "West"], askRegion) +
    '</select><select aria-label="Mode" name="mode">' +
    options(["Quick", "Analysis", "Dashboard"], askMode) +
    '</select></div><button class="rose" ' +
    (working ? "disabled" : "") +
    ">" +
    (working ? "Asking…" : "Ask") +
    '</button></div><small>Claude receives selected shared records. Keep personal information out of questions.</small></form><div id="answer"></div>';
  if (answerData?.total !== undefined)
    $("ask").insertAdjacentHTML(
      "beforeend",
      '<label class="sub"><input type="checkbox" name="follow"> Include the previous question and answer</label>',
    );
  const ui = $("ask").elements;
  function modeChange() {
    const local = ui.mode.value === "Dashboard";
    ui.question.hidden = local;
    ui.mode.disabled = ui.region.disabled = working;
    ui.question.required = !local;
    $("ask").querySelector("button").hidden = local;
    $("ask").querySelector("small").hidden = local;
    if (ui.follow) ui.follow.parentElement.hidden = local;
    if (local) {
      askMode = "Dashboard";
      askRegion = ui.region.value;
      dashboard();
    } else if (askMode === "Dashboard") {
      askMode = ui.mode.value;
      answerData = null;
      $("answer").innerHTML = "";
    }
  }
  ui.mode.onchange = ui.region.onchange = modeChange;
  modeChange();
  if (answerData) drawAnswer();
  $("ask").onsubmit = async (e) => {
    e.preventDefault();
    if (working || ui.mode.value === "Dashboard") return;
    const f = e.target.elements;
    askRegion = f.region.value;
    askMode = f.mode.value;
    const previous = f.follow?.checked
      ? asked.slice(0, 200) + " " + answerData.answer.slice(0, 500)
      : "";
    asked = f.question.value.trim();
    if (!asked) return;
    working = true;
    answerData = null;
    askView();
    try {
      let device = localStorage.getItem("dfp-device") || crypto.randomUUID();
      localStorage.setItem("dfp-device", device);
      await pending;
      if (failure) throw Error(failure);
      answerData = await api("ask", {
        question: asked,
        previous,
        mode: askMode,
        region: askRegion,
        device,
      });
    } catch (err) {
      answerData = { answer: err.message };
    } finally {
      working = false;
      if (v === 7) askView();
    }
  };
}
function drawAnswer() {
  const x = answerData;
  let html =
    "<h3>" + esc(asked) + '</h3><p class="body">' + esc(x.answer) + "</p>";
  if (x.total !== undefined)
    html +=
      "<small>" +
      x.used +
      " of " +
      x.total +
      " excerpts included" +
      (x.cached ? " · Cached" : "") +
      "</small>";
  if (askMode === "Dashboard" && x.metrics) {
    const top = Math.max(1, ...x.metrics.map((a) => a[1]));
    html +=
      '<div class="bars">' +
      x.metrics
        .map(
          ([label, n]) =>
            "<div>" +
            esc(label) +
            '</div><div><i style="width:' +
            (100 * n) / top +
            '%"></i></div><b>' +
            n +
            "</b>",
        )
        .join("") +
      "</div>";
  }
  if (
    Array.isArray(x.headers) &&
    x.headers.length &&
    Array.isArray(x.rows) &&
    x.rows.length
  ) {
    const h = x.headers.slice(0, 6);
    html += table(
      h.map((a) => esc(a)),
      x.rows
        .filter(Array.isArray)
        .slice(0, 40)
        .map(
          (row) =>
            "<tr>" +
            h.map((_, i) => "<td>" + esc(row[i]) + "</td>").join("") +
            "</tr>",
        )
        .join(""),
      h.map(() => 100 / h.length),
    );
  }
  if (x.sources?.length)
    html +=
      "<h3>Sources</h3>" +
      x.sources
        .map((s, i) =>
          btn(esc(s.text.slice(0, 140)), "sourceOpen(" + i + ")", "result"),
        )
        .join("");
  $("answer").innerHTML = html;
}

boot();
