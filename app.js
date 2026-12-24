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
    "",
    "Notes",
    "Assignments",
    "Visit log",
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
  let page = {},
    joined = "";
  for (;;) {
    const request = JSON.stringify({ op, ...body, ...page });
    if (new Blob([request]).size > 4000000)
      throw Error(
        "This single batch is too large. Save or import smaller groups.",
      );
    const res = await fetch("/api/workspace", {
      method: "POST",
      cache: "no-store",
      headers: {
        "content-type": "application/json",
        authorization: "Bearer " + elevated,
      },
      body: request,
    });
    const x = await res.json().catch(() => ({}));
    if (!res.ok) {
      const err = Error(x.error || "Something went wrong. Reload the page.");
      err.status = res.status;
      throw err;
    }
    if (!x.__dfpPage) return x;
    joined += x.part;
    if (x.next === null) return JSON.parse(joined);
    page = { offset: x.next, pageTag: x.tag };
  }
}
const teams = [
  ["Tanishq", "Oviya"],
  ["Kamran", "Ramling"],
];
let viewer = "",
  admin = false,
  homeRegion = 0,
  scopeAll = false,
  person = "",
  pins = [],
  remembered = "";
async function boot() {
  try {
    remembered = localStorage.getItem("dfp-workspace") || "";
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
    const saved =
      remembered === "Combined"
        ? 2
        : teams.findIndex((t) => t.includes(remembered));
    if (saved >= 0) {
      startRegion(saved);
      const w = $("welcome");
      if (saved !== 2) {
        w.elements.pm.value = remembered;
        w.onchange();
        if (!pins.includes(remembered)) w.requestSubmit();
      }
    }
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
    if (!need) f.elements.pin.value = "";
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
      const x = await api("login", {
        pm,
        pass: $("pinLabel").hidden ? "" : f.elements.pin.value,
      });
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
  trip58=undefined;viewer = pm;
  localStorage.setItem("dfp-workspace", pm);
  admin = pm === "Combined";
  homeRegion = teams[1].includes(pm) ? 1 : 0;
  r = homeRegion;
  scopeAll = admin;
  person = admin ? "" : pm;
  try {
    await loadScope("shared");
  } catch (e) {
    if (!admin || e.status !== 423) throw e;
    await runMigration();
    await loadScope("shared");
  }
  if (admin) await loadScope("private");
  $("login").hidden = true;
  $("login").replaceChildren();
  $("workspace").hidden = false;
  $("lock").textContent = viewer + " ↗";
  $("lock").title = "Switch profile";
  render();
}
async function runMigration() {
  const info = await api("migrationPreview");
  if (info.done) return;
  const overview = info.regions
    .map(
      (x) =>
        x.name +
        ": " +
        x.ngos +
        " NGOs, " +
        x.centres +
        " centres, " +
        x.notes +
        " notes, " +
        x.visits +
        " visits",
    )
    .join("\n");
  const warning =
    "Move existing DFP records to Supabase?\n\n" +
    overview +
    "\nPrivate notes: " +
    info.privateNotes +
    "\nRetained edits: " +
    (info.sharedEdits + info.privateEdits) +
    "\nAI usage days: " +
    info.aiDays +
    "\n\nStop editing in older deployments first. Original Blob files will not be deleted.";
  let empty = false;
  if (!info.present.shared) {
    empty =
      prompt(
        "No shared Blob was found. If you have any existing data, CANCEL and check the Vercel store connection. Only type START EMPTY if there really is no shared data.",
      ) === "START EMPTY";
    if (!empty)
      throw Error("Migration cancelled. Check the old Blob connection.");
  }
  if (!confirm(warning))
    throw Error("Migration cancelled. Sign in to Combined when ready.");
  const result = await api("migrate", { fingerprint: info.fingerprint, empty });
  if (!result.done) throw Error("Migration not completed. Try Combined again.");
  alert(
    "Supabase is ready. Compare the old totals and check contacts, private notes and AI usage before sharing.",
  );
}
async function signOut() {
  await pending;
  if (failure && !confirm("Leave without saving your latest edits?")) return;
  sessionStorage.removeItem("priority-" + viewer);
  sessionStorage.removeItem("priority-deadline-" + viewer);
  sessionStorage.removeItem("dfp-session");
  localStorage.removeItem("dfp-workspace");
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
// Deadlines are explicitly India time, even if the device is in another zone.
const clockIST = (at) => new Date(at + 19800000).toISOString().slice(0, 16);
const validDueTime = (value) => /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(value);
function priorityLate(x, at = Date.now()) {
  if (x.completed || !x.due) return false;
  const local = clockIST(at);
  return (
    x.due < local.slice(0, 10) ||
    (x.due === local.slice(0, 10) &&
      validDueTime(x.dueTime) &&
      local.slice(11, 16) >= x.dueTime)
  );
}
function priorityTime(value) {
  if (!validDueTime(value)) return "";
  const [h, m] = value.split(":").map(Number);
  return (
    (h % 12 || 12) +
    ":" +
    String(m).padStart(2, "0") +
    " " +
    (h < 12 ? "am" : "pm")
  );
}
function priorityDeadlineFields(due, time = "") {
  return (
    '<div class="priorityDeadlineFields">' +
    field("due", "Due date (IST)", due, "date", false) +
    field("dueTime", "Time (optional)", time, "time", false) +
    "</div>"
  );
}
function bindDeadline(f) {
  shortcuts52(f);
  const sync = () => {
    f.dueTime.disabled = !f.due.value;
    if (!f.due.value) f.dueTime.value = "";
  };
  f.due.addEventListener("input", sync);
  f.due.addEventListener("change", sync);
  sync();
}
function addFocus(text, pm, due, dueTime = "") {
  const i = teams.findIndex((t) => t.includes(pm));
  if (i < 0 || !onTeam(i) || (!admin && pm !== viewer) || !text.trim())
    return false;
  if (dueTime && (!due || !validDueTime(dueTime))) {
    alert("Choose a valid date and time.");
    return false;
  }
  (db[i].priorities ??= []).push({
    id: uid(),
    text: text.trim(),
    pm,
    created: istToday(),
    completed: "",
    due,
    dueTime,
    assigned: admin,
  });
  return true;
}
function changeFocus(i, id) {
  const x = db[i].priorities.find((t) => t.id === id);
  if (!admin && x.pm !== viewer) return;
  const prev =
    document.querySelector(".dayMeter i")?.getBoundingClientRect().width || 0;
  x.completed = x.completed ? "" : istToday();
  const line = document.querySelector('[data-pid="' + id + '"]');
  if (x.completed && line && !still()) {
    const rect = line.getBoundingClientRect(),
      ghost = line.cloneNode(true);
    ghost.removeAttribute("data-pid");
    ghost.inert = true;
    ghost.setAttribute("aria-hidden", "true");
    ghost.classList.add("done52");
    ghost.style.cssText =
      "position:fixed;pointer-events:none;z-index:20;top:" +
      rect.top +
      "px;left:" +
      rect.left +
      "px;width:" +
      rect.width +
      "px;height:" +
      rect.height +
      "px";
    ghost.querySelector("input").outerHTML =
      '<svg viewBox="0 0 24 24"><path d="M5 12l5 5 9-10"/></svg>';
    document.body.append(ghost);
    setTimeout(() => ghost.remove(), 380);
  }
  render();
  const meter = document.querySelector(".dayMeter i");
  if (meter && !still())
    meter.animate([{ width: prev + "px" }, { width: meter.style.width }], {
      duration: 300,
      easing: "ease-out",
    });
  if (x.completed) {
    if (!still()) navigator.vibrate?.(10);
  }
  reveal(document.querySelector('[data-pid="' + id + '"]'));
}
function focusEdit(i, id) {
  const x = id && db[i].priorities.find((t) => t.id === id);
  if (!admin && (x?.assigned || (x && x.pm !== viewer))) return;
  const list = scopeAll || personal() ? teams.flat() : teams[i];
  form(
    x ? "Edit priority" : "Assign a priority",
    field("text", "Priority", x?.text, "area") +
      (admin ? pick("pm", "For", list, x?.pm || person) : "") +
      priorityDeadlineFields(x ? x.due : istToday(), x?.dueTime || ""),
    (z) => {
      if (!z.text || z.text.length > 1200) {
        alert("Write a priority of up to 1,200 characters.");
        return false;
      }
      z.dueTime = z.dueTime || "";
      if (z.dueTime && (!z.due || !validDueTime(z.dueTime))) {
        alert("Choose a valid date and time.");
        return false;
      }
      if (!x) return addFocus(z.text, z.pm || viewer, z.due, z.dueTime);
      const pm = z.pm || viewer,
        j = teams.findIndex((t) => t.includes(pm));
      if (j !== i) {
        db[i].priorities = db[i].priorities.filter((t) => t !== x);
        (db[j].priorities ??= []).push(x);
      }
      if (pm !== x.pm) x.assigned = true;
      Object.assign(x, { pm, text: z.text, due: z.due, dueTime: z.dueTime });
    },
    x
      ? () => {
          db[i].priorities = db[i].priorities.filter((t) => t !== x);
        }
      : null,
  );
  bindDeadline($("edit").elements);
}
function focusLines(list, at = Date.now()) {
  return list
    .map((x) => {
      const own = admin || x.pm === viewer,
        canEdit = admin || (own && !x.assigned);
      const date = x.completed || x.due,
        today = clockIST(at).slice(0, 10),
        label =
          date === today
            ? "Today"
            : date === addDays(today, 1)
              ? "Tomorrow"
              : date
                ? shortDay(date)
                : "";
      return (
        '<div data-pid="' +
        x.id +
        '" class="priorityLine ' +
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
        '</div><span class="priorityWhen ' +
        (priorityLate(x, at) ? "missed" : "") +
        '"><span>' +
        esc(label) +
        "</span>" +
        (!x.completed && x.due && x.dueTime
          ? "<strong>" + esc(priorityTime(x.dueTime)) + "</strong>"
          : "") +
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
function showComposer() {
  const f = $("capture");
  f.classList.toggle("writing");
  if (f.classList.contains("writing")) {
    morph52(f);
    f.elements.text.focus();
  }
}
function teamIdeas() {
  const ideas = rangeTeam()
    .flatMap((i) =>
      db[i].notes.filter((n) => n.p === -1 && n.idea).map((n) => ({ ...n, i })),
    )
    .sort((a, b) => b.d - a.d);
  form(
    "Team ideas",
    field(
      "text",
      "What could we try with our NGO partners?",
      "",
      "area",
      false,
    ) +
      (scopeAll
        ? pick("region", "Share with", regions.slice(0, 2), regions[r])
        : ""),
    (z) => {
      if (!z.text) return false;
      const i = scopeAll ? regions.indexOf(z.region) : r;
      db[i].notes.unshift({
        id: uid(),
        idea: true,
        title: "Team idea · " + viewer,
        p: -1,
        d: Date.now(),
        text: z.text,
      });
      notify("Added to " + regions[i] + " notes");
    },
  );
  $("edit").elements.text.placeholder =
    "Ask the cook what comes back on children’s plates and why.";
  $("edit").querySelector(".actions .rose").textContent = "Share idea";
  $("edit").insertAdjacentHTML(
    "afterend",
    ideas
      .map(
        (n) =>
          '<div class="log"><small>' +
          esc(n.title) +
          " · " +
          esc(regions[n.i]) +
          " · " +
          date(n.d) +
          '</small><p class="body">' +
          esc(n.text) +
          "</p></div>",
      )
      .join(""),
  );
}
function greetingFor(time, name) {
  const hour = new Date(time + 19800000).getUTCHours();
  const greeting =
    hour < 5 || hour >= 21
      ? "Good night"
      : hour < 12
        ? "Good morning"
        : hour < 17
          ? "Good afternoon"
          : "Good evening";
  return greeting + ", " + name + ".";
}
function refreshGreeting() {
  const title = $("helloDFP");
  if (!title || document.hidden) return;
  title.textContent = greetingFor(Date.now(), admin ? "team" : viewer);
  $("todayDFP").textContent = displayDay(istToday());
  refreshPriorityClock();
}
function displayDay(today) {
  return new Date(today + "T12:00Z").toLocaleDateString("en-GB", {
    weekday: "long",
    day: "numeric",
    month: "long",
    timeZone: "UTC",
  });
}
setInterval(refreshGreeting, 15000);
document.addEventListener("visibilitychange", refreshGreeting);
let priorityClockStamp = "";
function focusSections(at = Date.now()) {
  const today = clockIST(at).slice(0, 10),
    week = addDays(today, -((new Date(today).getUTCDay() + 6) % 7)),
    list = allFocus(),
    deadline = (x) => (x.due ? x.due + "T" + (x.dueTime || "23:59") : "9999"),
    open = list
      .filter((x) => !x.completed)
      .sort((a, b) => deadline(a).localeCompare(deadline(b))),
    completed = list
      .filter((x) => x.completed >= week)
      .sort((a, b) => b.completed.localeCompare(a.completed)),
    overdue = open.filter((x) => priorityLate(x, at)),
    now = open.filter(
      (x) => (!x.due || x.due <= today) && !priorityLate(x, at),
    ),
    later = open.filter((x) => x.due > today),
    thisWeek = later.filter((x) => x.due < addDays(week, 7)),
    future = later.filter((x) => x.due >= addDays(week, 7)),
    finishedToday = completed.filter((x) => x.completed === today),
    total = overdue.length + now.length + finishedToday.length;
  return {
    today,
    overdue,
    now,
    thisWeek,
    future,
    completed,
    finishedToday,
    total,
    at,
    stamp: JSON.stringify([today, overdue.map((x) => [x.i, x.id])]),
  };
}
function paintPrioritySections(data) {
  const {
    overdue,
    now,
    thisWeek,
    future,
    completed,
    finishedToday,
    total,
    at,
    stamp,
  } = data;
  priorityClockStamp = stamp;
  const doneWasOpen = $("focusDone").querySelector("details")?.open;
  $("todayCount").innerHTML = total
    ? ' <small class="fraction">' +
      finishedToday.length +
      " of " +
      total +
      "</small>"
    : "";
  $("focusProgress").innerHTML = total
    ? '<div class="dayMeter" role="progressbar" aria-label="Completed today" aria-valuenow="' +
      finishedToday.length +
      '" aria-valuemin="0" aria-valuemax="' +
      total +
      '"><i style="width:' +
      (100 * finishedToday.length) / total +
      '%"></i></div>'
    : "";
  $("focusDue").innerHTML =
    (overdue.length
      ? '<section class="attention51"><div class="attentionHead51"><h3>Overdue <span>' +
        overdue.length +
        "</span></h3><p>Please finish these soon.</p></div>" +
        focusLines(overdue, at) +
        "</section>"
      : "") +
    focusLines(now, at) +
    (!now.length && !overdue.length
      ? '<p class="soft">' +
        (total ? "Everything for today is done." : "Nothing due today.") +
        "</p>"
      : "");
  $("focusFuture").innerHTML =
    (thisWeek.length
      ? "<h3>Later this week</h3>" + focusLines(thisWeek, at)
      : "") +
    (future.length ? "<h3>Coming up</h3>" + focusLines(future, at) : "");
  $("focusDone").innerHTML =
    '<details class="doneFold" ' +
    ((doneWasOpen ?? (completed.length > 0 && completed.length <= 3))
      ? "open"
      : "") +
    "><summary>Completed this week <span>" +
    completed.length +
    "</span></summary>" +
    focusLines(completed, at) +
    "</details>";
}
function refreshPriorityClock() {
  if (document.hidden || !$("focusDue") || !db) return;
  const state = focusSections();
  if (priorityClockStamp !== state.stamp) paintPrioritySections(state);
}
function focusHome() {
  const today = istToday(),
    heading = greetingFor(Date.now(), admin ? "team" : viewer);
  $("bar").innerHTML = "";
  $("foot").textContent = "";
  $("page").innerHTML =
    '<section class="focus"><div class="headFocus"><div><small id="todayDFP">' +
    displayDay(today) +
    '</small><h2 id="helloDFP">' +
    esc(heading) +
    "</h2></div>" +
    scopeSwitch() +
    "</div>" +
    '<div class="headFocus"><h3>Today<span id="todayCount"></span></h3>' +
    (admin
      ? btn("Assign priority", "focusEdit(r)", "rose")
      : btn("Add priority", "showComposer()", "composerLink")) +
    "</div>" +
    (!admin
      ? '<form id="capture"><textarea name="text" rows="1" placeholder="What’s your priority?" aria-label="New priority" required maxlength="1200"></textarea>' +
        priorityDeadlineFields(today) +
        '<button class="rose">Add</button></form>'
      : "") +
    '<div id="focusProgress"></div><div id="focusDue"></div>' +
    (personal() ? "" : '<div id="recapSlot"></div>') +
    '<div id="focusFuture"></div><div id="focusDone"></div>' +
    (!personal()
      ? '<div class="dailyBar">' +
        reminders58() +
        btn(icon('<path d="M4 20l1-5L17 3l4 4L9 19zM14 6l4 4"/>')+"General notes", "quickLog()", "notes59") +
        "</div>"
      : "") +
    (admin && scopeAll && !personal()
      ? btn("Storage", "usage46()", "allData") +
        btn("Download all data", "allData()", "allData")
      : "") +
    '<div class="focusLinks">' +
    (scopeAll ? "" : btn("All notes", "go(r,10)")) +
    "</div></section>";
  paintPrioritySections(focusSections());
  if ($("recapSlot")) showRecap();
  const capture = $("capture");
  if (capture) {
    const dkey = "priority-" + viewer,
      deadlineKey = "priority-deadline-" + viewer;
    const f = capture.elements;
    f.text.value = sessionStorage.getItem(dkey) || "";
    const deadline = JSON.parse(sessionStorage.getItem(deadlineKey) || "null");
    if (deadline) {
      f.due.value = deadline.due;
      f.dueTime.value = deadline.time;
    }
    if (f.text.value || deadline) capture.classList.add("writing");
    bindDeadline(f);
    const saveDeadline = () =>
      sessionStorage.setItem(
        deadlineKey,
        JSON.stringify({ due: f.due.value, time: f.dueTime.value }),
      );
    f.due.addEventListener("input", saveDeadline);
    f.due.addEventListener("change", saveDeadline);
    f.dueTime.addEventListener("input", saveDeadline);
    f.dueTime.addEventListener("change", saveDeadline);
    function grow() {
      f.text.style.height = "auto";
      f.text.style.height = Math.min(f.text.scrollHeight + 4, 180) + "px";
    }
    f.text.oninput = () => {
      sessionStorage.setItem(dkey, f.text.value);
      grow();
    };
    grow();
    f.text.onkeydown = (e) => {
      if (
        e.key === "Enter" &&
        !e.shiftKey &&
        !e.isComposing &&
        innerWidth > 740
      ) {
        e.preventDefault();
        capture.requestSubmit();
      }
    };
    capture.onsubmit = (e) => {
      e.preventDefault();
      if (addFocus(f.text.value, viewer, f.due.value, f.dueTime.value)) {
        sessionStorage.removeItem(dkey);
        sessionStorage.removeItem(deadlineKey);
        render();
        if (innerWidth > 760)
          $("capture").elements.text.focus({ preventScroll: true });
      }
    };
  }
}
const summaries = new Map(),
  writes = new Set(),
  attempts41 = new Map();
let openSummary = "";
function recapData() {
  const region = scopeAll ? "All regions" : regions[r],
    title = person || (scopeAll ? "South & West" : regions[r]),
    key = JSON.stringify([viewer, region, person]);
  const copy = summaries.get(key),
    from = copy?.period || addDays(istToday(), -3);
  return {
    title,
    region,
    key,
    person,
    period: shortDay(from) + " – " + shortDay(addDays(from, 2)),
    sections: [],
    copy,
  };
}
function seenDay(t) {
  return Number(localStorage.getItem("dfp-recap-" + t.key) || -1);
}
function showRecap(explicit = false) {
  const el = $("recapSlot");
  if (!el || personal()) return;
  const t = recapData(),
    day = Math.floor(Date.parse(istToday()) / 86400000);
  const auto = admin ? scopeAll && !person : person === viewer;
  if (!explicit && openSummary !== t.key && (!auto || day - seenDay(t) < 3)) {
    el.innerHTML = btn(
      t.copy || day - seenDay(t) < 3 ? "Replay recap" : "View recap",
      "showRecap(true)",
      "replay",
    );
    return;
  }
  if (t.copy && day - t.copy.day < 3) {
    openSummary = t.key;
    el.innerHTML =
      '<div class="recapCard"><div class="recapTop"><strong>A little recap · ' +
      esc(t.period) +
      "</strong>" +
      btn("Dismiss", "dismissSummary()") +
      "</div><p>" +
      esc(t.copy.answer) +
      "</p>" +
      (t.copy.attention
        ? '<p class="attention">' + esc(t.copy.attention) + "</p>"
        : "") +
      btn("Save image", "saveRecap()", "saveImage") +
      "</div>";
    if (!document.hidden)
      localStorage.setItem("dfp-recap-" + t.key, String(t.copy.day));
    return;
  }
  if (writes.has(t.key)) {
    el.innerHTML = "<small>Preparing your recap…</small>";
    return;
  }
  if (!explicit && attempts41.get(t.key) === day) {
    el.innerHTML = btn("View recap", "showRecap(true)", "replay");
    return;
  }
  attempts41.set(t.key, day);
  writeRecap(t, explicit);
}
function dismissSummary() {
  openSummary = "";
  const t = recapData();
  $("recapSlot").innerHTML = btn(
    t.copy ? "Replay recap" : "View recap",
    "showRecap(true)",
    "replay",
  );
}
async function writeRecap(t, explicit) {
  writes.add(t.key);
  $("recapSlot").innerHTML = "<small>Preparing your recap…</small>";
  let msg = "";
  try {
    await pending;
    if (failure) throw Error(failure);
    let device = localStorage.getItem("dfp-device") || crypto.randomUUID();
    localStorage.setItem("dfp-device", device);
    const out = await api("recap", {
      device,
      region: t.region,
      person: t.person,
    });
    if (out.empty) msg = "No recent activity to recap yet.";
    else if (out.period && out.answer) summaries.set(t.key, out);
    else msg = "No recap available yet.";
  } catch (e) {
    msg = e.message;
  } finally {
    writes.delete(t.key);
  }
  if (!$("recapSlot") || personal() || t.key !== recapData().key) return;
  if (!msg) return showRecap(true);
  $("recapSlot").innerHTML =
    (explicit ? "<small>" + esc(msg) + "</small> " : "") +
    btn(
      explicit ? "Close" : "View recap",
      explicit ? "dismissSummary()" : "showRecap(true)",
      "replay",
    );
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
  line("DFP    /    RECAP", 24, "#c33449", 600);
  y += 34;
  line(t.title, 52, "#29272a", 600);
  line(t.period, 26, "#777178");
  if (t.copy) {
    y += 40;
    line(t.copy.answer, 30, "#433b40");
    if (t.copy.attention) {
      y += 32;
      line(t.copy.attention, 29, "#b72c46", 500);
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
    a.download = "DFP-" + t.title + "-" + istToday() + ".png";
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
    let pick = pickValue(B.get(id), M.get(id), T.get(id));
    // Different centres at the same NGO can be visited concurrently.
    if(!pick && B.get(id)?.ngo && M.has(id) && T.has(id)){
      const base=B.get(id), mine=M.get(id), other=T.get(id)
      const without = ({visits,...rest})=>rest
      const rest=pickValue(without(base),without(mine),without(other))
      if(rest){
        const visits=mergeRows(base.visits||[],mine.visits||[],other.visits||[])
        if(visits){
          const keys=visits.map(t=>JSON.stringify([t.date,t.by,t.centre,t.state]))
          if(new Set(keys).size===keys.length)pick=[{...rest[0],visits}]
        }
      }
    }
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
      if (Array.isArray(value) && Array.isArray(t[k])) {
        t[k].length = 0;
        for (const row of value) t[k].push(row);
      } else t[k] = value;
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
  let sync=$("sync58")
  if(!sync){sync=document.createElement("div");sync.id="sync58";sync.setAttribute("role","status");$("tabs").after(sync)}
  sync.classList.toggle("warn58",!!failure)
  sync.innerHTML=failure?'Unsaved · '+esc(failure)+btn("Retry","retry58()","light"):saving?"Saving…":"Saved online"
  $("status").textContent = failure
    ? "Unsaved · " + failure
    : saving
      ? "Saving…"
      : "Saved online";
  $("status").classList.toggle("late", !!failure);
}
// Send only changed items, so a growing archive does not enlarge ordinary saves.
function workspacePatch(base, mine) {
  const patch = [],
    lists = new Set([
      "notes",
      "tasks",
      "centres",
      "orgs",
      "schools",
      "vendors",
      "events",
      "logs",
      "priorities",
    ]);
  mine.forEach((b, i) => {
    for (const k of new Set([...Object.keys(base[i]), ...Object.keys(b)])) {
      const before = base[i][k],
        after = b[k];
      if (same(before, after)) continue;
      if (after === undefined) {
        patch.push({ i, k, remove: true });
        continue;
      }
      if (
        lists.has(k) &&
        Array.isArray(after) &&
        (before === undefined || Array.isArray(before)) &&
        [...(before || []), ...after].every(
          (x) => x && typeof x.id === "string",
        )
      ) {
        const old = new Map((before || []).map((x) => [x.id, x])),
          next = new Map(after.map((x) => [x.id, x]));
        const oldOrder = [...old.keys()],
          order = [...next.keys()];
        patch.push({
          i,
          k,
          up: after.filter((x) => !same(old.get(x.id), x)),
          del: oldOrder.filter((id) => !next.has(id)),
          ...(!same(oldOrder, order) ? { order } : {}),
        });
      } else patch.push({ i, k, value: after });
    }
  });
  return patch;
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
      const result = await api("patch", {
        scope,
        patch: workspacePatch(JSON.parse(s.base), JSON.parse(body)),
        version: s.version,
      });
      if(!result?.version)throw Error("Save not confirmed. Retry before leaving.")
      s.version = result.version;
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
  if (scope === "shared" && v !== 2 && !personal()) {
    // A cosmetic failure must never reject a committed write or stall the queue.
    try { tick52() } catch (err) { console.warn("Save animation skipped",err) }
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
  if (document.hidden || !db || saving || failure || $("modal")?.open || (v===12&&trip58?.picks.size)) return;
  const seq = session;
  let changed = false;
  try {
    for (const scope of vault ? ["shared", "private"] : ["shared"]) {
      const s = state[scope];
      if (!s) continue;
      const latest = await api("read", { scope, ifVersion: s.version });
      if (seq !== session || state[scope] !== s || saving || failure) return;
      if (latest.unchanged || latest.version === s.version) continue;
      if (!absorb(scope, s, latest)) continue;
      s.queued = s.base;
      changed = true;
    }
  } catch {
    return;
  }
  if (changed) render();
  else if ($("recapSlot") && !document.hidden) showRecap();
}
document.addEventListener("visibilitychange", catchUp);
window.addEventListener("beforeunload", (e) => {
  if (saving || failure || trip58?.picks.size) {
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
    ...(x.mappings || []).map(desc54),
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
  $("toast").classList.toggle(
    "saved",
    t.startsWith("✓") || t.startsWith("Completed ·"),
  );
  $("toast").textContent = t;
  $("toast").hidden = false;
  timer = setTimeout(() => ($("toast").hidden = true), 3300);
}
function go(a, b) {
  if(v===12&&trip58?.picks.size&&(b!==12||a!==r)){
    if(!confirm("Leave without marking selected visits?"))return
    trip58=undefined
  }
  if(b===12&&v!==12)trip58=undefined
  visitFilter = "";
  openSummary = "";
  if (!admin && (a !== homeRegion || b === 2 || b === 11)) return;
  if (b !== 9 && b !== 0 && b !== 12) scopeAll = false;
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
  drawDock();
  requestAnimationFrame(count52);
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
  const tabs = personal() ? [11, 3, 0] : admin ? [0, 12, 1, 4, 5, 2] : [0, 12, 1, 4, 5];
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
  if(v===12)return visits58()
  if (v === 11 || (!personal() && v === 0)) return focusHome();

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
      '" oninput="filter=this.value;animatedFilter52(sheet)"></div>';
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
  if (v === 10) {
    $("bar").insertAdjacentHTML("beforeend", '<div id="chips52"></div>');
    $("query").routing = quickControls($("chips52"), $("query"), () => r);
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
    by: viewer,
  };
  book().notes.unshift(n);
  if (v === 10 && q.routing) linkQuick(book(), n, q.routing.get());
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
    (v === 10 ? btn("Team ideas", "teamIdeas()", "light") : "") +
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
          (v === 10 ? noteExtras52(b, n) : "") +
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
  if (v === 10) return editQuick52(r, id);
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
      : $(target).querySelector("textarea[name=note]") ||
        $(target).querySelector("textarea,input[name=text]");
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
      if (!audio.some((sample) => Math.abs(sample) > 0.0001)) {
        words.value = "";
        words.oninput();
        status.textContent =
          "No speech detected. Check the microphone and try again.";
        busy(false);
        return;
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
  modal.classList.remove("field46");
  modal.innerHTML =
    '<div class="line"><h2>' +
    esc(title) +
    '</h2><button aria-label="Close" onclick="modal.close()">✕</button></div>' +
    html;
  modal.dataset.changed = "";
  if (!modal.open) modal.showModal();
  modal.scrollTop = 0;
  morph52(modal);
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
  const ed = $("edit");
  for (const ta of ed.querySelectorAll("textarea")) {
    const fit = () => {
      ta.style.height = "auto";
      ta.style.height = Math.min(240, ta.scrollHeight + 4) + "px";
    };
    ta.addEventListener("input", fit);
    fit();
  }
  ed.onkeydown = (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
      e.preventDefault();
      ed.requestSubmit();
    }
  };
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
    ...(x.mappings || []).map(desc54),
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
  if (id) remember52(r, id);
  const o = id && recordById(id);
  const mixed = o
    ? ["pm", "vendor", "model"].filter(
        (k) => new Set(group54(o).map((m) => norm(m[k]))).size > 1,
      )
    : [];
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
        "Context",
        (o && entries(o, "Context")[0]?.text) ?? o?.founder?.text ?? "",
        "area",
        false,
      ) +
      field("note", "New note", "", "area", false) +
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
      remember52(r, a.id);
      for (const k of ["vendor", "model", "pm"]) {
        if (mixed.includes(k)) x[k] = a[k] || "";
        else if ((a[k] || "") !== x[k])
          for (const c of childrenOf(a))
            if (c.mappings)
              set54(
                c,
                c.mappings.map((m) => ({ ...m, [k]: x[k] })),
              );
      }
      a.pm = x.pm;
      if (o && a.vendor !== x.vendor) a.hideSupply = false;
      a.vendor =
        vendorNames().find((n) => norm(n) === norm(x.vendor)) || x.vendor;
      a.model = x.model;
      locationFilter = modelFilter = vendorFilter = "";
      a.state = canonicalState(x.state);
      pmFilter = condition = "";
      a.founder = { name: x.founder, text: o?.founder?.text || "", phone: "" };
      saveContext53(a, x.context, contextRoutes);
      if (x.note) saveNote53(a, x.note, "Note", noteRoutes);
      filter = "";
    },
  );
  if (mixed.length) {
    for (const k of mixed) $("edit").elements[k].closest("label").hidden = true;
    $("edit").insertAdjacentHTML(
      "afterbegin",
      '<details class="mapDetails54"><summary>Assignments by centre</summary>' +
        childrenOf(o)
          .map((c) =>
            btn(
              esc(c.name) + summary54(c, o),
              "centre('" + c.id + "')",
              "light",
            ),
          )
          .join("") +
        "</details>",
    );
  }
  const contextRoutes = contextHints53($("edit").elements.context),
    noteRoutes = routePreview($("edit").elements.note);
  $("edit").elements.note.placeholder = "What happened?";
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
        if (old && old.stage !== data.stage)
          requestAnimationFrame(() =>
            reveal(document.querySelector(".pipeline tbody")),
          );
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
        matches68(filter,[x.name, x.state, x.details, x.visit].join(" ")),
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
          "Last visited",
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
  return unique([o.state, ...values54(group54(o), "state")]);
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
      row.hidden = !matches68(e.target.value,row.dataset.label);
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
    for (const c of b.centres)
      if (centreIds.has(c.id))
        for (const h of c.history) routeWork(b, c, h, true);
    if (b.vendors)
      b.vendors = b.vendors.filter((x) => !x.noteSource || !orgIds.has(x.link));
    if (b.logs) b.logs = b.logs.filter((t) => !orgIds.has(t.link));
    b.events = (b.events || []).filter((e) => !orgIds.has(e.org));
    b.notes = b.notes.filter((n) => !n.quick || !orgIds.has(n.org));
    b.orgs = b.orgs.filter((o) => !orgIds.has(o.id));
    const changedNames = new Set(
      b.centres.filter((c) => centreIds.has(c.id)).map((c) => norm(c.ngo)),
    );
    b.centres = b.centres.filter((c) => !centreIds.has(c.id));
    for (const o of b.orgs) if (changedNames.has(norm(o.ngo))) update54(o, b);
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
  if (viewer && !personal() && v !== 2) return livingMap();
  pop(
    "South & West",
    '<img class="mapBig" src="./india.svg" alt="DFP coverage highlighted in red"><p>Andhra Pradesh · Goa · Gujarat · Karnataka · Kerala · Madhya Pradesh · Maharashtra · Rajasthan · Tamil Nadu · Telangana</p><p>Andaman and Nicobar Islands · Daman and Diu · Lakshadweep · Puducherry</p><small>Territory markers enlarged. Adapted from <a href="https://mapsvg.com/maps/india">MapSVG</a> via @svg-maps/india · <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a></small>',
  );
}
const models = ["Raw material", "Cooked meal", "Subgrant"],
  istToday = () => new Date(Date.now() + 19800000).toISOString().slice(0, 10);
function vendorList54(a) {
  const seen = new Set();
  return a
    .filter((t) => {
      if (!t || seen.has(norm(t))) return false;
      seen.add(norm(t));
      return true;
    })
    .sort((a, b) => a.localeCompare(b));
}
function vendorNames() {
  return vendorList54(D().orgs.flatMap((o) => values54(group54(o), "vendor")));
}
const groups = [
  ["cost", "suppliers", "bid", "feedback"],
  ["compliance"],
  ["event"],
  ["message"],
];
const kinds = {
  cost: ["Cost IDs", "Cost ID", "ngo vendor raised due cycle"],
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
  raised: "Cost ID",cycle:"Cycle",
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
function costs58(o,b,includeHidden=false){
 const mappings=group54(o,b)
 const vendors=[...new Map(mappings.filter(m=>m.vendor).map(m=>[norm(m.vendor),m.vendor])).values()]
 if(!vendors.length)vendors.push('')
 return vendors.map((vendor,j)=>{
  const rows=mappings.filter(m=>norm(m.vendor||'')===norm(vendor))
  const old=o.costs58?.find(x=>norm(x.vendor)===norm(vendor))
  const legacy=!old&&!o.costs58?.length
  const review=vendors.length>1&&!old&&(o.prior58||(!o.costs58?.length&&(o.cost||o.nextCost)))
  const initial=o.prior58||{cost:o.cost,due:o.nextCost}
  return {origin:'org',link:o.id,id:o.id+'_cost'+j,ngo:o.ngo,vendor,pms:values54(rows,'pm'),centres:values54(rows,'centre'),reports:o.costReports||[],hidden:old?.hidden,
   raised:old?.raised??(legacy&&vendors.length===1&&o.cost==='Raised'?'Yes':'No'),
   due:old?.due??((legacy||review)?(initial.due||'').slice(0,7):''),cycle:old?.cycle||'Monthly',
   review:review?'Previous NGO status · '+(initial.cost||'Unspecified')+' '+(initial.due||'')+' · Confirm per vendor':''
  }
 }).filter(x=>includeHidden||!x.hidden)
}
function setCost58(b,o,z,hide=false){
 const rows=costs58(o,b,true)
 const x=rows.find(a=>norm(a.vendor)===norm(z.vendor||''))||(!z.vendor&&rows.length===1?rows[0]:null)
 if(!x)throw Error('Select one mapped vendor for '+o.ngo+'.')
 if(!o.costs58?.length&&(o.cost||o.nextCost))o.prior58={cost:o.cost||'',due:o.nextCost||''}
 const list=o.costs58??=[]
 let item=list.find(a=>norm(a.vendor)===norm(x.vendor))
 if(!item){item={vendor:x.vendor};list.push(item)}
 if(x.raised==="Yes"&&x.due&&(x.due!==z.due||z.raised!=="Yes"))(item.history??=[]).push({due:x.due,raised:"Yes",cycle:x.cycle})
 Object.assign(item,{raised:z.raised,due:z.due||'',cycle:z.cycle||x.cycle,hidden:hide})
 o.hideCost=false
 const active=costs58(o,b)
 o.cost=active.length&&active.every(a=>a.raised==='Yes')?'Raised':'Pending'
 o.nextCost=active.filter(a=>a.raised!=='Yes').map(a=>a.due).filter(Boolean).sort()[0]||active.map(a=>a.due).filter(Boolean).sort()[0]||''
}
function soon58(x,today=istToday()){
 if(!x.due||x.raised==='Yes')return false
 const m=today.slice(0,7)
 const next=addDays(m+'-01',32).slice(0,7)
 return x.due===m||x.due<m||(x.cycle&&x.cycle!=='Monthly'&&x.due===next)
}
function nextCycle58(i){
 const x=visible[i]
 const date=new Date(x.due+"-01T00:00:00Z")
 date.setUTCMonth(date.getUTCMonth()+(x.cycle==="Quarterly"?3:1))
 const month=date.toISOString().slice(0,7)
 form("Next Cost ID",'<p>'+esc(x.ngo+' · '+x.vendor)+'</p><p>Keep the raised entry in the history and start a pending cycle.</p>'+field("due","Next month",x.cycle==="Other multi-month"?"":month,"month"),z=>{
   if(!z.due||z.due<=x.due){alert("Choose a later month.");return false}
   try{putTrack(D(),"cost",{...x,raised:"No",due:z.due},x)}catch(e){alert(e.message);return false}
 })
}
function reminders58(){
 return rangeTeam().map(i=>{
  const list=asRows('cost',db[i]).filter(x=>soon58(x)&&(admin||!x.pms?.length||x.pms.includes(viewer)))
  return list.length?btn(esc(regions[i])+' · '+list.length+' Cost ID'+(list.length===1?'':'s')+' due or upcoming ›','go('+i+',4);opSwitch(0,0);vendorFilter="Due soon";sheet()','rem58'):''
 }).join('')
}
function retry58(){
 if(saving||!failure)return
 failure=''
 for(const k of ['shared','private'])if(state[k]&&live(k)){state[k].queued=null;enqueue(k)}
 statusLine()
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
    if(k==="cost"&&!o.hideCost)a.push(...costs58(o,b))
    if (k === "suppliers" && !o.hideSupply) a.push(...suppliers54(o, b));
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
    a.push(
      ...(b.vendors || []).map((x) => ({
        ...x,
        ngo: b.orgs.find((o) => o.id === x.link)?.ngo || x.ngo,
        origin: "vendors",
      })),
    );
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
  if (x.origin === "mapping") {
    const o = b.orgs.find((t) => t.id === x.link);
    (o.hiddenPairs ??= []).push(x.key);
    return;
  }
  if (x.origin === "org") {
    const o = b.orgs.find((o) => o.id === (x.link||x.id));
    if (k === "cost")return setCost58(b,o,x,true);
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
  if(f==="cycle")return ["Monthly","Quarterly","Other multi-month"]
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
  if (k === "suppliers" && old?.origin === "mapping") {
    setSupplier54(b, org, old, z);
    return;
  }
  if (
    k === "suppliers" &&
    org &&
    b.centres.some((c) => norm(c.ngo) === norm(org.ngo) && c.mappings)
  ) {
    const rows = group54(org, b);
    if (
      rows.some(
        (m) => identity(m.vendor, m.model) === identity(z.vendor, z.model),
      )
    ) {
      org.hiddenPairs = (org.hiddenPairs || []).filter(
        (x) => x !== identity(z.vendor, z.model),
      );
      org.hideSupply = false;
      return;
    }
    if (rows.some((m) => m.vendor))
      throw Error("Edit the centre assignment in NGOs for " + org.ngo + ".");
    for (const c of b.centres.filter((c) => norm(c.ngo) === norm(org.ngo)))
      set54(
        c,
        links54(c, org).map((m) => ({
          ...m,
          vendor: z.vendor,
          model: z.model || m.model,
        })),
      );
    org.hideSupply = false;
    update54(org, b);
    return;
  }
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
    if (input.partner !== undefined) {
      z.ngo = input.partner;
      z.link = b.orgs.find((o) => o.ngo === z.ngo)?.id || "";
    }
    const list = (b.vendors ??= []),
      x = list.find((t) => t.id === old?.id);
    if (z.status === "Resolved" && x?.status !== "Resolved")
      notify("✓ Vendor issue resolved");
    if (x) Object.assign(x, z, x.noteSource ? { managed: "yes" } : {});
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
  if (k === "cost" && org && old?.origin!=="logs") {
    if(old?.origin==="org"&&old.link!==org.id)throw Error("NGO changed. Reopen Cost IDs.")
    if (
      z.vendor &&
      joined54(org, "vendor", b) &&
      !values54(group54(org, b), "vendor")
        .concat(joined54(org, "vendor", b))
        .some((t) => norm(t) === norm(z.vendor))
    )
      throw Error("Change this NGO’s vendor in the directory first.");
    if (z.vendor && !joined54(org, "vendor", b)) {
      org.vendor = z.vendor;
      for (const c of b.centres.filter(
        (c) => norm(c.ngo) === norm(org.ngo) && c.mappings,
      ))
        set54(
          c,
          c.mappings.map((m) => ({ ...m, vendor: z.vendor })),
        );
    }
    setCost58(b,org,z)
    return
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
  if (k === "message" && !z.pm) z.pm = org ? joined54(org, "pm", b) : "";
  const logs = (b.logs ??= []);
  let x = logs.find((y) => y.id === old?.id);
  if (k === "message" || k === "cost") {
    const same = logs.find(
      (y) =>
        y.kind === k &&
        ((org && y.link === org.id) || norm(y.ngo) === norm(z.ngo)) &&
        y.message === z.message && (k!=="cost"||norm(y.vendor||"")===norm(z.vendor||"")),
    );
    if (x && same && same !== x) throw Error("This entry already exists.");
    x = x || same;
  }
  if (old?.origin === "events") removeTrack(b, k, old);
  if (x)
    Object.assign(
      x,
      z,
      { link: org?.id || "" },
      x.noteSource ? { managed: "yes" } : {},
    );
  else logs.push({ ...z, kind: k, link: org?.id || "", id: uid() });
}
function ngoPicker(f, k) {
  const selected = new Map(),
    pool = D()
      .orgs.slice()
      .sort((a, b) => a.ngo.localeCompare(b.ngo));
  const label = f.ngo.closest("label"),
    host = document.createElement("div");
  label.after(host);
  label.hidden = true;
  host.className = "batchBox";
  host.innerHTML =
    '<details open><summary>NGOs <span id="pickedCount"></span></summary><input id="lookupNgo" type="search" aria-label="Find NGOs" placeholder="Search NGO, state or PM"><div class="batchBar">' +
    btn("Select all", "", "takeAll") +
    btn("Clear", "", "clearBatch") +
    '</div><div id="batchList"></div></details><div id="pickedNames"></div>';
  const q = $("lookupNgo"),
    list = $("batchList"),
    tags = $("pickedNames");
  const matching = () =>
    pool.filter((o) =>
      norm([o.ngo, joined54(o, "pm"), ...orgStates(o)].join(" ")).includes(
        norm(q.value),
      ),
    );
  function sync() {
    $("pickedCount").textContent = selected.size
      ? selected.size + " selected"
      : "";
    f.ngo.value = Array.from(selected.values())[0] || "";
    const save = $("edit").querySelector(".actions button.rose");
    save.textContent =
      selected.size > 1 ? "Save for " + selected.size + " NGOs" : "Save";
    tags.replaceChildren();
    for (const [key, n] of selected) {
      const a = document.createElement("button");
      a.type = "button";
      a.textContent = n + " ×";
      a.onclick = () => {
        selected.delete(key);
        sync();
        draw();
      };
      tags.append(a);
    }
    if (k === "message") {
      f.pm.closest("label").hidden = selected.size > 1;
      f.pm.value =
        selected.size === 1
          ? joined54(
              pool.find((o) => norm(o.ngo) === norm(f.ngo.value)) || {
                ngo: "",
              },
              "pm",
            )
          : "";
    }
    if (k === "cost") {
      f.vendor.closest("label").hidden = selected.size !== 1;
      const o = pool.find((a) => norm(a.ngo) === norm(f.ngo.value));
      f.vendor.readOnly = !!o && !!joined54(o, "vendor");
      f.vendor.value = o ? joined54(o, "vendor") : "";
    }
  }
  function draw() {
    const rows = matching();
    list.replaceChildren();
    for (const o of rows) {
      const row = document.createElement("label"),
        c = document.createElement("input"),
        key = norm(o.ngo);
      c.type = "checkbox";
      c.checked = selected.has(key);
      c.onchange = () => {
        if (c.checked) selected.set(key, o.ngo);
        else selected.delete(key);
        sync();
      };
      row.append(c, document.createTextNode(o.ngo));
      list.append(row);
    }
    if (q.value.trim() && !pool.some((o) => norm(o.ngo) === norm(q.value))) {
      const a = document.createElement("button");
      a.type = "button";
      a.textContent = "Use typed name “" + q.value.trim() + "”";
      a.onclick = () => {
        selected.set(norm(q.value), q.value.trim());
        q.value = "";
        sync();
        draw();
      };
      list.append(a);
    }
    host.querySelector(".takeAll").textContent = q.value
      ? "Select matches (" + rows.length + ")"
      : "Select all (" + rows.length + ")";
  }
  host.querySelector(".takeAll").onclick = () => {
    for (const o of matching()) selected.set(norm(o.ngo), o.ngo);
    sync();
    draw();
  };
  host.querySelector(".clearBatch").onclick = () => {
    selected.clear();
    q.value = "";
    sync();
    draw();
  };
  q.oninput = draw;
  q.onkeydown = (e) => {
    if (e.key === "Enter") {
      e.preventDefault();
      const a = list.querySelector("input");
      if (a && list.querySelectorAll("input").length === 1) a.click();
    }
  };
  sync();
  draw();
  if (!host.hidden && k !== "message" && innerWidth > 740) q.focus();
  return { host, selected };
}
function batchTrack(k, z, names) {
  if (!names.length)
    throw Error("Select at least one NGO or type a name and tap Use.");
  const copy = structuredClone(D());
  const existing = k === "cost" ? asRows(k, copy) : [];
  if(z.cycle==="Keep current")z.cycle=""
  if (k === "cost" && z.raised === "Keep current" && !z.due&&!z.cycle)
    throw Error("Choose the Cost ID status or the next due month.");
  for (const ngo of names) {
    const org = copy.orgs.find((a) => norm(a.ngo) === norm(ngo));
    const input = { ...z, ngo };
    if (k === "cost") {
      const matches=existing.filter(x=>norm(x.ngo)===norm(ngo))
      if(matches.length>1||org&&costs58(org,copy,true).length>1){
        for(const a of matches)putTrack(copy,k,{...a,raised:z.raised==="Keep current"?a.raised:z.raised,due:z.due||a.due,cycle:z.cycle||a.cycle},a)
        continue
      }
      const original=matches[0];
      input.vendor =
        original?.vendor || org?.vendor || (names.length === 1 ? z.vendor : "");
      input.cycle=z.cycle||original?.cycle||"Monthly";input.due = z.due || original?.due || "";
      if (z.raised === "Keep current") input.raised = original?.raised || "No";
    }
    if (k === "message") {
      input.pm = names.length === 1 && z.pm ? z.pm : org?.pm || "";
      if (
        asRows(k, copy).some(
          (x) =>
            norm(x.ngo) === norm(ngo) && norm(x.message) === norm(z.message),
        )
      )
        throw Error(
          "This message already exists for " +
            ngo +
            ". Edit the existing entry to keep its ticks.",
        );
    }
    if (
      k === "suppliers" &&
      org &&
      org.vendor &&
      norm(org.vendor) !== norm(z.vendor)
    )
      throw Error(
        ngo +
          " already has a different vendor. Change it in the directory first.",
      );
    if (k === "suppliers" && !input.model) input.model = org?.model || "";
    putTrack(copy, k, input);
  }
  Object.assign(D(), copy);
  if (names.length > 1) notify("Saved for " + names.length + " NGOs");
}

function trackEdit(id) {
  const k = kindNow(),
    x = asRows(k).find((x) => x.id === id);
  const all = k === "message" && !x;
  const multi = !x && keysFor(k).includes("ngo");
  let picker;
  let html = all
    ? pick("audience", "Recipients", ["All NGOs", "Choose NGOs"])
    : "";
  for (const f of keysFor(k)) {
    const val = x?.[f] ?? (f === "date" ? istToday() : ""),
      opts = choices33(k, f);
    if (opts) {
      html += pick(
        f,
        fields[f],
        multi && ["raised","cycle"].includes(f) ? ["Keep current", ...opts] : opts,
        val,
      );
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
    if (
      f === "ngo" &&
      x &&
      (x.origin === "org" || x.origin === "mapping" || k === "cost")
    )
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
              ? [...vendorNames(), ...asRows(k).map((t) => t.vendor)]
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
  if (x?.origin === "mapping" && x.centres.length)
    html += '<p class="sub">Applies to ' + esc(x.centre) + "</p>";
  if (k === "feedback")
    html += pick(
      "partner",
      "NGO (optional)",
      ["", ...unique([x?.ngo, ...D().orgs.map((o) => o.ngo)])],
      x?.ngo || "",
    );
  form(
    (x ? "Edit " : "New ") + kinds[k][1],
    html,
    (z) => {
      try {
        if (multi) {
          const everyone = all && z.audience === "All NGOs";
          const names = everyone
            ? D().orgs.map((o) => o.ngo)
            : Array.from(picker.selected.values());
          if (!names.length && k === "suppliers") names.push("");
          if (everyone) {
            z.mail = z.whatsapp = "No";
            z.pm = "";
          }
          batchTrack(k, z, names);
        } else putTrack(D(), k, z, x);
        trackFilter = filter = pmFilter = locationFilter = vendorFilter = "";
      } catch (e) {
        let warning = $("inlineWarning");
        if (!warning) {
          warning = document.createElement("p");
          warning.id = "inlineWarning";
          warning.setAttribute("role", "alert");
          $("edit").querySelector(".actions").before(warning);
        }
        warning.textContent = e.message;
        warning.scrollIntoView({ block: "center" });
        return false;
      }
    },
    x ? () => removeTrack(D(), k, x) : null,
  );
  const f = $("edit").elements;
  if (multi) {
    picker = ngoPicker(f, k);
    if (k === "cost") {
      f.due.parentElement.firstChild.textContent =
        "Due month · applies to all vendors of selected NGOs";
      f.vendor.closest("label").hidden = true;
    }
  }
  if (all) {
    const toggle = () => {
      picker.host.hidden = f.audience.value === "All NGOs";
      for (const key of ["pm", "mail", "whatsapp"])
        f[key].parentElement.hidden =
          picker.host.hidden || (key === "pm" && picker.selected.size > 1);
      if (picker.host.hidden) f.message.focus();
      else $("lookupNgo").focus();
    };
    f.audience.onchange = toggle;
    toggle();
  }
  if (f.ngo && !multi)
    f.ngo.oninput = () => {
      const o = D().orgs.find((o) => norm(o.ngo) === norm(f.ngo.value));
      if (f.pm) f.pm.value = o ? joined54(o, "pm") : "";
      if (k === "cost") {
        f.vendor.value = o ? joined54(o, "vendor") : "";
        f.vendor.readOnly = !!o && !!joined54(o, "vendor");
        f.due.value = (o?.nextCost || "").slice(0, 7);
        f.raised.value = o?.cost === "Raised" ? "Yes" : "No";
      }
    };
}
function changeTrack(i, f, val) {
  const x = visible[i],
    k = kindNow();
  try {
    putTrack(D(), k, { ...x, [f]: val }, x);
    render();
    reveal(
      document.querySelectorAll(".dataGrid tbody tr")[
        visible.findIndex((t) => t.id === x.id)
      ],
    );
  } catch (e) {
    alert(e.message);
    sheet();
  }
}
function tools33(directory = false, expanded = false) {
  if (!expanded && matchMedia("(max-width:740px)").matches)
    return btn("More", "moreOptions(" + directory + ")", "light");
  return (
    btn("Import CSV", directory ? "uploadCSV()" : "importTrack()", "light") +
    (admin
      ? btn(
          padlock + "Export CSV",
          directory ? "contactPrompt()" : "exportTrack()",
          "light",
        )
      : "") +
    btn("Delete", directory ? "deleteDirectory()" : "deleteTrack()", "light")
  );
}
function moreOptions(directory) {
  pop(
    "More options",
    '<div class="fileChoices">' + tools33(directory, true) + "</div>",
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
          ? ["Raised", "Not raised", "Due soon", "Overdue"]
          : [];
  const optionsBar =
    (topic
      ? choice(
          "All " + (topic === "category" ? "topics" : topic + "s"),
          (topic === "vendor" ? vendorList54 : unique)(
            pool.map((x) => x[topic]),
          ),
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
          unique(pool.flatMap((x) => x.pms || [x.pm || recordById(x.id)?.pm])),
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
        (!pmFilter || pm === pmFilter || x.pms?.includes(pmFilter)) &&
        (!trackFilter ||
          (topic === "vendor"
            ? norm(x[topic] || "") === norm(trackFilter)
            : x[topic] === trackFilter)) &&
        (!vendorFilter ||
          status === vendorFilter ||
          (vendorFilter === "Overdue" && lateCost(x)) || (vendorFilter==="Due soon"&&soon58(x))) &&
        matches68(filter,
          [
            ...keys.map((f) => x[f]),
            pm,
            x.centre,
            x.state,
            ...(x.reports || []).map((t) => t.text),
          ].join(" "),
        )
      );
    })
    .sort((a, b) =>
      k === "cost"
        ? 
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
            if (f === "ngo" && x.centres?.length)
              html +=
                '<details class="mapDetails54"><summary>' +
                x.centres.length +
                (x.centres.length === 1 ? " centre" : " centres") +
                "</summary>" +
                x.centres
                  .map((n) => '<small class="mapLine54">' + esc(n) + "</small>")
                  .join("") +
                "</details>";
            if (f === keys[0] && x.noteSource)
              html += '<small class="via">From notes</small>';
            if (f === "ngo" && x.reports?.length)
              html +=
                '<details class="costHint" open><summary>From notes</summary>' +
                x.reports
                  .map(
                    (t) => "<p>" + esc(t.text) + " · " + esc(t.date) + "</p>",
                  )
                  .join("") +
                "</details>";
            if(f==="cycle")html='<select aria-label="Cost ID cycle" onchange="changeTrack('+i+',\'cycle\',this.value)">'+options(choices33(k,f),value)+'</select>'
            if(f==="vendor"&&x.review)html+='<small class="dueLate">'+esc(x.review)+'</small>'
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
                (lateCost(x) ? '<small class="dueLate">Overdue</small>' : soon58(x)?'<small class="dueLate">'+(x.due>istToday().slice(0,7)?'Due next month · 10th':'Due by 10th')+'</small>':'');
            if(f==="due"&&x.raised==="Yes"&&value&&x.origin==="org")html+=btn("Next cycle","nextCycle58("+i+")","open58")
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
  if(k==="cost")summary=visible.filter(x=>x.raised==="Yes").length+" of "+visible.length+" raised · "+visible.filter(x=>soon58(x)).length+" due or upcoming"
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
    summary = vendorList54(visible.map((x) => x.vendor))
      .map((t) => {
        const list = visible.filter((x) => norm(x.vendor) === norm(t)),
          n = unique(list.map((x) => x.ngo)).length,
          c = unique(
            list.flatMap(
              (x) =>
                x.centres || (x.ngo ? childrenOf(x).map((t) => t.name) : []),
            ),
          ).length;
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
              const list=costs58(o,copy,true)
              const prior=list.find(a=>norm(a.vendor)===norm(data.vendor||""))||(list.length===1?list[0]:null)
              if(!prior)throw Error("Specify one vendor per NGO row.")
              for(const f of ["raised","due","cycle"])if(idx[keys.indexOf(f)]<0||!data[f])data[f]=prior[f]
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
let visitFilter = "",
  visitSort = "",
  returnJournal = false;
const visitList = (o) =>
  [...(o.visits || [])].sort((a, b) => b.date.localeCompare(a.date));
const lastVisit = (o) => visitList(o)[0]?.date || "";
const quarterStart = () => {
  const d = istToday();
  return (
    d.slice(0, 5) +
    String(1 + 3 * Math.floor((Number(d.slice(5, 7)) - 1) / 3)).padStart(
      2,
      "0",
    ) +
    "-01"
  );
};
const visitLabel = (d) =>
  shortDay(d) +
  (d.slice(0, 4) === istToday().slice(0, 4) ? "" : " " + d.slice(0, 4));
const visitStatus = (t) =>
  t.status === "Open"
    ? "Follow-up needed"
    : t.status === "Acted"
      ? "Acted on"
      : "";
const hasFollow = (o) => (o.visits || []).some((t) => t.status === "Open");
const visitText = (t) =>
  [t.date, t.by, t.state, t.centre, t.note, visitStatus(t), t.outcome, t.acted]
    .filter(Boolean)
    .join(" · ");
const fieldMark = icon(
  '<path d="M4 20h16M6 17h12l-1-4H7l-1 4ZM10 13c1-4-2-4-2-8 0-4 8-4 8 0 0 4-3 4-2 8"/>',
);
function journalScope() {
  return v === 1 ? [r] : rangeTeam();
}
function partners() {
  return journalScope().flatMap((i) => db[i].orgs.map((o) => ({ i, o })));
}
function fieldStats() {
  const all = partners();
  return {
    total: all.length,
    count: all.filter((x) => !!lastVisit(x.o)).length,
    open: all.filter((x) => hasFollow(x.o)).length,
  };
}
function passportBar() {
  const { total, count, open } = fieldStats();
  if (!total) return "";
  const name = journalScope().length > 1 ? "South & West" : regions[r];
  return (
    '<div class="passport">' +
    btn(
      '<span class="passportSeal">' +
        fieldMark +
        "</span><span><strong>" +
        count +
        " of " +
        total +
        " NGOs visited</strong><small>" +
        esc(name) +
        " · All time" +
        "" +
        '</small><span class="stampTrack"><i style="width:' +
        (100 * count) / total +
        '%"></i></span></span>',
      "journal()",
      "bookButton",
    ) +
    btn("Map", "livingMap()", "visitPrimary") +
    btn("Visit", "chooseVisit()", "visitPrimary") +
    "</div>"
  );
}
const cityIndex55={"340040dc": "Subhani Nagar", "2c80bf3d": "Bollapalli Village", "445cfd61": "Piduguralla", "2af261d0": "Prakasam", "2388d17b": "Chirala", "5e606e89": "Bollapalli", "e05f0123": "Dande Colony", "dedb4300": "Gurralamadugu", "ad37bf86": "Kethagudipi", "190cdfd7": "Haripuram", "4a824f15": "Aspari", "e39d88fe": "Mangalagiri", "65859f94": "Madanapalle", "3b6a040b": "Kadapa", "b093e944": "Kadapa", "4dfddd6a": "Kolar", "9a4c6722": "Mundgod", "2d3d3271": "Madanapalle", "cc080fa1": "Madanapalle", "b726c1e": "Madanapalle", "dc9a31d6": "Madanapalle", "ee41074a": "Madanapalle", "b494e3b0": "Madanapalle", "ecb2f15b": "Madanapalle", "598eef3": "Madanapalle", "c7b321c9": "Madanapalle", "6d6ff8eb": "Madanapalle", "3c2c632f": "Madanapalle", "8d46f839": "Madanapalle", "6ba44d90": "Madanapalle", "3c3e36de": "Madanapalle", "a063fe4b": "Madanapalle", "ebf10570": "Madanapalle", "638e1063": "Madanapalle", "366c6561": "Madanapalle", "83900a8a": "Madanapalle", "1633b268": "Madanapalle", "5abd4b0f": "Madanapalle", "879c554d": "Madanapalle", "9f7432c": "Mysore", "b855126f": "Kollegal", "fff5e119": "Bengaluru", "d73e3f4f": "Madikeri", "2096f44c": "Bengaluru", "354ee86b": "Dharwad", "2f454512": "Belagavi", "610b9b0d": "Bengaluru", "2bb8c8b1": "Malur", "c78b784c": "Soraba", "87810710": "Bengaluru", "7c35e9cc": "Bengaluru", "64091d2b": "Bengaluru", "cf20d954": "Bengaluru", "3d4de567": "Bengaluru", "a700d9e9": "Bengaluru", "ea9ea7a8": "Bengaluru", "c39d1406": "Bengaluru", "576ab452": "Coorg", "f4b69391": "Coorg", "b899ed8c": "Bengaluru", "fd04783d": "Tirupati", "c1d6ebde": "Ananthpur", "7ff1445f": "Ananthpur", "836ad77f": "Ananthpur", "6e9b97fe": "Ananthpur", "e2bcee0e": "Shimoga", "9b1c83d9": "Bengaluru", "987abd42": "Bengaluru", "5f228ef0": "Mulbagal", "39897df5": "Bengaluru", "6389a793": "Bengaluru", "94909fd6": "Bengaluru", "27287749": "Hiriyur", "6e1b9881": "Bengaluru", "d17f15a0": "Bengaluru", "84f07c8d": "Sarguru", "c35523b2": "Heggadadevankote", "8bfaf394": "Bengaluru", "cecd4ea2": "Hyderabad", "821b172f": "Rangareddy", "cf47e978": "Hyderabad", "661e3ccc": "Bacharam", "8a4ea5c5": "Hyderabad", "c93b0da3": "Secunderabad", "8614233f": "Tirunelveli", "c9993527": "Tirunelveli", "8df35a3f": "Dindigul", "6228ea9b": "Theni", "3b49669f": "Theni", "84df5aea": "Dindigul", "93817489": "Kallakurichi", "c563ff43": "Kallakurichi", "cb8608f7": "Thiruninravur", "6a4e577a": "Thiruninravur", "36ad5a44": "Villupuram", "6bcaada0": "Thiruvallur", "db078f4e": "Chennai", "dc7d7f82": "Chennai", "b8e95741": "Perambalur", "102c8984": "Thiruvananthapuram", "1bd8ba69": "Kulithalai", "df945522": "Chennai", "3c1c6f2f": "Rainbow Nagar", "f172a6ee": "Vanur", "36ae68c6": "Puducherry", "9aaacee6": "Vikravandi", "1f2d7c24": "Thiruninravur", "255aa032": "Krishnagiri", "ede50aa8": "Thiruvallur", "d75c8410": "Tiruchirappalli", "1e001f9f": "Villupuram", "658305c": "Chennai", "13669224": "Chennai", "6b3e5de0": "Chennai", "22fa7949": "Palakkad", "a6dc8061": "Wayanad", "dee7da67": "Salem", "686475f1": "Batlagundu", "eca5e885": "Dindigul", "d9ca793a": "Dindigul", "5fbadaa1": "Mayiladuthurai", "6c37a0c": "Nagapattinam", "761fb594": "Madurai", "856052cf": "Madurai", "1ab60c88": "Madurai", "c8c0124c": "Madurai", "2842fa11": "Ahmedabad", "6f976ef": "Vadodara", "843f544a": "Vadodara", "b5a2b087": "Vadodara", "f63a6f1c": "Vadodara", "44eae52": "Vadodara", "bd8581fb": "Vadodara", "1a850eda": "Vadodara", "4a01c26f": "Vadodara", "5fb7cd9c": "Vadodara", "8a6b0685": "Vadodara", "dc900026": "Vadodara", "db347090": "Vadodara", "3c2637c0": "Vadodara", "dc3e17f9": "Vadodara", "f37016b8": "Vadodara", "858fa052": "Vadodara", "7e82fb95": "Vadodara", "a41fd60f": "Vadodara", "8f74e54": "Vadodara", "aa3eb79": "Vadodara", "2da052d7": "Vadodara", "1f2bb6c": "Vadodara", "1a5dacad": "Zuarinagar", "3de1da15": "Nagoa Verna", "103596f": "Vadodara", "3aa356d": "Vadodara", "93a5b2e1": "Vadodara", "57ee7a15": "Chikhli", "364ccfa": "Ahmedabad", "9f99d7ca": "Ahmedabad", "be0cfd9b": "Ahmedabad", "8c7cdb8b": "Ahmedabad", "e87c77d9": "Ahmedabad", "ad7185e0": "Ahmedabad", "99b02086": "Ahmedabad", "1b424296": "Chondha Village", "7dd83ec0": "Savli", "150d940b": "Vadodara", "9a690c16": "Shirole", "c073d179": "Babare Village", "4d21bc95": "Mumbai", "57c03e79": "Mumbai", "e4afdedf": "Mumbai", "f832ec09": "Mumbai", "cd94dbc3": "Mumbai", "a4baf8c8": "Mumbai", "e7fef723": "Mumbai", "480dca15": "Mumbai", "e0466a37": "Mumbai", "47bbc1f8": "Dahanu", "7a133a3a": "Navi Mumbai", "3b5131d3": "Navi Mumbai", "95d887db": "Thane", "a32e8017": "Mumbai", "65d7349f": "Mumbai", "6f694676": "Mumbai", "aa9435ca": "Mumbai", "7d9c69": "Mumbai", "73d34be5": "Mumbai", "7e4cdac0": "Mumbai", "db6bd991": "Mumbai", "54e5f7e": "Mohgaon", "e94f3f8d": "Mohgaon", "8fd94a7b": "Sheopur", "5b52f37f": "Jhabua", "b94245d2": "Barkhedabuzurg", "1a2da32d": "Ratlam", "9a2f6204": "Dhanpuri", "9bc94e81": "Jaipur", "1311f747": "Jaipur", "888f8420": "Jaipur", "cdc9519a": "Jaipur", "185d3d29": "Jhadol", "a0f3405": "Kotra", "ecb8b667": "Jhadol", "e7737e95": "Jhadol", "b7dbce96": "Dungarpur", "6160e3bc": "Jhadol", "bffbdf4e": "Udaipur", "2e0f6710": "Ajmer", "bc01abe0": "Chachiyawas", "f9af368b": "Alwar", "ead38970": "Alwar", "928801e0": "Alwar", "cb82eb84": "Alwar", "b7a3e95e": "Jaipur", "89c72dc4": "Ajmer", "1d2d3853": "Parner", "dcfcb942": "Barshi", "852f33bf": "Pune", "e84b7b2c": "Pune", "e6405a89": "Pune", "29e5b1c": "Pune", "5f19545": "Pune", "3442c039": "Pune", "cbb84e08": "Pune", "b929b3a0": "Ahilyanagar", "1e15f651": "Pune", "83eb5f21": "Pune", "b5b30908": "Pune", "373ddea4": "Pune", "ab0ebe21": "Pune", "822c4208": "Pune", "813e50d4": "Pune", "226c540a": "Pune", "cc9ee708": "Pune", "c0892e6d": "Ahilyanagar", "f6a33bc2": "Warora", "8886ddd7": "Warora", "779922e": "Warora", "140c9d47": "Warora", "3b02da83": "Warora", "af12b571": "Solapur", "550eaab4": "Parner", "2f91869": "Ahilyanagar", "696991dd": "Gadchiroli", "7edf7c50": "Pune", "e5755cfe": "Pune", "378618d1": "Shirur", "125de9c1": "Shirur", "f293d3e5": "Ahilyanagar", "3a443432": "Theni", "faf9e031": "Mumbai", "af6b1bcc": "Mumbai"};
let refresh55, map55
function city55(name,state){
 let h=2166136261
 for(const a of (name+'|'+state).toLowerCase().replace(/[^a-z0-9|]/g,''))h=Math.imul(h^a.charCodeAt(0),16777619)
 return cityIndex55[(h>>>0).toString(16)]||''
}
function pending56(t){return !t.note?.trim()&&!t.photo&&!t.drive69&&!t.outcome?.trim()}
let trip58, visitRows58=[], export58=[], coverage64=[]
function chooseVisit(){
 if(modal.open)modal.close()
 if(v!==12)go(r,12)
 else visits58()
}
function iso58(s){
 return /^\d{4}-\d\d-\d\d$/.test(s)&&Number.isFinite(Date.parse(s))&&new Date(s).toISOString().slice(0,10)===s&&s<=istToday()
}
const pretty58=d=>iso58(d)?new Date(d+'T12:00Z').toLocaleDateString('en-GB',{day:'numeric',month:'short',year:'numeric',timeZone:'UTC'}):'Choose date'
// One stamp per centre, computed from the same records as the coverage figures.
function cityBook59(u,all,draw){
 const box=$('book59')
 box.hidden=!u.city||!all.length
 if(box.hidden){box.replaceChildren();return}
 const list=[...all].sort((a,b)=>(b.t?.date||'').localeCompare(a.t?.date||''))
 const count=list.filter(x=>x.t).length
 const name=x=>x.centre||x.o.ngo
 const short=x=>name(x).replace(/^.+?\s+[-–]\s+/,'').replace(/\s+(centre|center)$/i,'')||name(x)
 const ink=x=>{
  const d=x.t?.date
  const date=d?pretty58(d).split(' '):[]
  return '<span class="seal59" aria-hidden="true">'+(d?
    '<i>VISITED</i><b>'+esc(date.slice(0,2).join(' '))+'</b><i>'+esc(date[2])+'</i>':
    icon('<path d="M20 10c0 5-8 12-8 12S4 15 4 10a8 8 0 1 1 16 0M15 10a3 3 0 1 0-6 0 3 3 0 0 0 6 0"/>'))+'</span>'
 }
 box.innerHTML='<button id="post61" aria-label="Create city postcard"><canvas width="600" height="260"></canvas><span>Postcard ↗</span></button><div class="top59"><strong>'+esc(u.city)+' <small>· '+count+' of '+list.length+' stamped</small></strong><button aria-expanded="'+!!u.full59+'" aria-controls="strip59">'+(u.full59?'One row':'Show all')+'</button></div>'+
 '<div id="strip59" class="'+(u.full59?'grid59':'')+'">'+list.map(x=>{
  const label=name(x)+' · '+(x.t?pretty58(x.t.date):'To visit')
  return '<button class="'+(x.t?'ink59':'blank59')+'" aria-label="'+esc(label)+'" title="'+esc(label)+'">'+ink(x)+'<span>'+esc(short(x))+'</span></button>'
 }).join('')+'</div>'
 const pic=$('post61').querySelector('canvas')
 const ctx=pic.getContext('2d')
 const width=Math.max(880,Math.round(($('post61').clientWidth||330)*260/84))
 pic.width=width
 ctx.save();ctx.translate((width-600)/2,0);skyline61(ctx,u.city);ctx.restore()
 pic.style.filter='saturate('+(0.52+0.48*count/list.length)+')'
 $('post61').onclick=()=>postcard61(u,all)
 const strip=$('strip59')
 box.querySelector('.top59 button').onclick=e=>{
  u.full59=!u.full59
  strip.classList.toggle('grid59',u.full59)
  e.currentTarget.textContent=u.full59?'One row':'Show all'
  e.currentTarget.setAttribute('aria-expanded',String(u.full59))
 }
 strip.querySelectorAll('button').forEach((b,j)=>{
  const x=list[j]
  b.dataset.centre=x.key
  b.onclick=()=>{
   pop(name(x),'<div class="details59"><p>'+esc([x.centre&&x.o.ngo,x.city,x.pms.join(', ')].filter(Boolean).join(' · '))+'</p>'+
    (x.records.map(t=>'<button class="report59">'+esc(pretty58(t.date)+' · '+t.by)+'<small>'+(pending56(t)?'Report pending':'View report')+' ›</small></button>').join('')||'<p>No visits recorded yet.</p>')+
    '<button class="rose" id="select59">'+(u.picks.has(x.key)?'Back to selection':x.t?'Log another visit':'Mark visit')+'</button></div>')
   modal.querySelectorAll('.report59').forEach((el,k)=>el.onclick=()=>visitForm(x.i,x.o.id,x.records[k].id))
   $('select59').onclick=()=>{
    modal.close()
    u.tab='all';u.full59=false
    u.picks.add(x.key)
    draw()
    $('date58').focus({preventScroll:true})
    $('dateBox58').scrollIntoView({block:'center'})
   }
  }
 })
}

function visits58(){
 $('bar').innerHTML='';$('foot').innerHTML=''
 const today=istToday()
 const key=[viewer,...journalScope()].join('/')
 if(trip58?.key!==key)trip58={key,pm:admin?'':viewer,city:'',state:'',q:'',tab:'left',by:viewer,date:today,picks:new Set()}
 const u=trip58
 const {places,history}=geo61()
 const pms=unique([...journalScope().flatMap(i=>teams[i]),...places.flatMap(x=>x.pms)])
 const select=(k,label,list)=>'<select aria-label="'+label+'" id="f58'+k+'"><option value="">'+label+'</option>'+options(list,u[k])+'</select>'
 const portfolio=x=>!u.pm||x.pms.includes(u.pm)
 const eligible=places.filter(portfolio)
 const towns=unique(eligible.filter(x=>!u.state||x.state===u.state).map(x=>x.city))
 if(!towns.includes(u.city))u.city=''
 const menu='<label>PM'+select('pm','All PMs',pms)+'</label><label>State'+select('state','All states',unique(eligible.map(x=>x.state)))+'</label><div class="city62 editCity67"><button id="cities67">Edit cities</button><label>City'+select('city','All cities',towns).replace('</select>','<option value="__missing" '+(u.missing61?'selected':'')+'>City missing</option></select>')+'</label></div>'
 $('page').innerHTML=`<section class="vis58"><header><h2>Visit log</h2><div><button id="map58">Map</button><button id="export58">Excel / CSV</button></div></header>
 <nav class="nav65"><button id="logged65" aria-pressed="${!u.planning}">Visits</button><button id="plan65" aria-pressed="${!!u.planning}">Planner</button></nav><div class="filters58">${menu}</div><div id="progress58"></div><div id="stats58"></div><section id="book59" aria-label="City stamps" hidden></section>
 <div class="search58"><input type="search" id="find58" value="${esc(u.q)}" placeholder="Search NGO, centre or city" aria-label="Search NGO, centre or city"><button id="all58">All places</button></div>
 <div id="help68"></div><button id="missing61" hidden></button><div id="dateBox58"><label>Visit date<input type="date" id="date58" required max="${today}" value="${esc(u.date)}"></label>
 ${admin?'<label>Visited by<select id="by58">'+options(['Combined',...journalScope().flatMap(i=>teams[i])],u.by)+'</select></label>':''}</div>
 <section id="plans65" hidden></section><div class="hint58" id="hint58"></div><div id="rows58"></div><div id="save58" hidden><button id="clear58">Clear</button><button id="commit58" class="rose"></button></div></section>`
 $('cities67').onclick=()=>editCities67(u,eligible.filter(x=>!u.state||x.state===u.state),unique(places.map(x=>x.city)))
 $('map58').onclick=livingMap
 $('logged65').onclick=()=>{u.planning=false;visits58()}
 $('plan65').onclick=()=>{
  if(u.picks.size&&!confirm('Clear selected visits and open Planner?'))return
  u.picks.clear();u.planning=true;u.open65='';u.monthly=false;visits58()
 }
 $('export58').onclick=exportVisits58
 for(const f of ['pm','city','state'])$('f58'+f).onchange=e=>{
  u.open65=u.day65=u.last65='';u.undo65=null;u.missing61=u.unknown61=false;u[f]=e.target.value
  if(f==='city'&&u.city==='__missing'){u.city='';u.missing61=true}
  if(f==='pm')u.state=''
  if(f!=='city')u.city=''
  if(admin&&f==='pm')u.by=u.pm||'Combined'
  u.q='';visits58()
 }
 const missing=$('missing61')
 missing.hidden=!u.missing61&&!u.unknown61
 missing.textContent=(u.missing61?'City missing':'State missing')+' ×'
 missing.onclick=()=>{u.missing61=u.unknown61=false;visits58()}
 const day=$('date58')
 function footer(){
  $('save58').hidden=!u.picks.size
  const duplicate=places.some(x=>u.picks.has(x.key)&&x.records.some(t=>t.date===u.date&&t.by===u.by))
  $('commit58').disabled=!iso58(u.date)||!!failure||duplicate
  $('commit58').textContent=duplicate?'Already visited · Change date':'Mark '+u.picks.size+' visited · '+pretty58(u.date)
 }
 function draw(){
  const fields=x=>[x.centre,x.o.ngo,x.city,x.state,...x.pms].join(' ')
  const scoped=x=>(!u.missing61||!x.city)&&(!u.unknown61||!x.state)&&portfolio(x)&&(!u.state||u.state===x.state)&&(!u.city||u.city===x.city)
  const fits=x=>scoped(x)&&matches68(u.q,fields(x))
  const help=$('help68')
  help.replaceChildren()
  if(u.q.trim()&&!places.some(fits)){
   offer68(help,$('find58'),places.filter(scoped).map(fields))
   if(places.some(x=>portfolio(x)&&matches68(u.q,fields(x)))){
    const clear=document.createElement('button')
    clear.textContent='Show matches across cities'
    clear.onclick=()=>{Object.assign(u,{city:'',state:'',missing61:false,unknown61:false,tab:'all',monthly:false});visits58()}
    help.append(clear)
   }
  }
  const all=places.filter(fits).sort((a,b)=>a.o.ngo.localeCompare(b.o.ngo)||a.centre.localeCompare(b.centre))
  const records=history.filter(fits).sort((a,b)=>b.t.date.localeCompare(a.t.date))
  const lists={left:[],due:[],complete:[],all,history:records}
  for(const x of all){
   if(!x.t){lists.left.push(x);continue}
   const missingReports=x.records.filter(pending56)
   if(missingReports.length)lists.due.push({...x,t:missingReports[0],dueCount:missingReports.length})
   else lists.complete.push(x)
  }
  for(const a of [lists.due,lists.complete])a.sort((x,y)=>y.t.date.localeCompare(x.t.date))
  const covered=all.length-lists.left.length
  coverage64=all;export58=[...records,...lists.left]
  if(u.planning){
   for(const id of ['progress58','stats58','book59','dateBox58','hint58','rows58','save58','all58'])$(id).hidden=true
   $('plans65').hidden=false
   planner65(u,all,draw);return
  }
  cityBook59(u,all,draw)
  coverage64=all
  export58=[...records,...lists.left]
  const mode=k=>{u.fromLeft68=false;u.tab=k;draw()}
  $('stats58').innerHTML=['Yet to visit','Report pending','Report completed'].map((name,j)=>{
    const k=['left','due','complete'][j]
    return '<button data-mode="'+k+'" aria-pressed="'+(u.tab===k)+'"><strong>'+lists[k].length+'</strong>'+name+'</button>'
  }).join('')
  const count=(n,word)=>n+' '+word+(n===1?'':'s')
  const link=(k,label,id)=>'<button id="'+id+'" data-mode="'+k+'" aria-pressed="'+(u.tab===k)+'">'+esc(label)+' ›</button>'
  $('progress58').innerHTML='<div class="log62"><b>'+covered+' of '+all.length+' centres visited</b>'+link('history','History','history58')+'</div><progress aria-label="Centre coverage" max="'+(all.length||1)+'" value="'+covered+'"></progress>'
  document.querySelectorAll('.vis58 [data-mode]').forEach(b=>b.onclick=()=>mode(b.dataset.mode))
  $('all58').onclick=()=>mode('all')
  const report=['due','complete','history' ].includes(u.tab)
  $('dateBox58').hidden=report&&!u.picks.size
  $('hint58').textContent=({left:'Tap centres to mark them visited.',complete:'Tap a centre to read its latest report.',all:'All places · Select centres for the same date.',due:'Tap a visited centre to write its pending report.',history:'Visit history includes repeat visits. Tap a date for its report.'})[u.tab]
  visitRows58=lists[u.tab]
  $('rows58').innerHTML=visitRows58.map((x,j)=>{
   const t=x.t,duplicate=x.records?.some(a=>a.date===u.date&&a.by===u.by)
   const info=[x.centre&&x.o.ngo,x.city||x.state,x.pms.join(', ')].filter(Boolean).join(' · ')
   const extra=x.dueCount>1?' · '+x.dueCount+' reports pending':!report&&x.records?.length>1?' · '+count(x.records.length,'visit'):''
   const meta=t?'<small>'+esc(pretty58(t.date)+' · '+t.by+extra+(x.dueCount>1?'':pending56(t)?' · Report pending':' · Report completed'))+'</small>':''
   return `<div class="entry58"><button class="place58" aria-pressed="${u.picks.has(x.key)}" ${!report&&duplicate?'disabled':''}><b>${report?'›':duplicate||u.picks.has(x.key)?'✓':'○'}</b><span>${esc(x.centre||x.o.ngo)}<small>${esc(info)}</small>${meta}</span></button>${!report&&t?'<button class="open58">Report</button>':report&&['due','complete'].includes(u.tab)?'<button class="open58 repeat63">Visit again</button>':''}</div>`
  }).join('')||'<p class="soft">No matching '+(u.tab==='due'?'reports due':u.tab==='left'?'places left to visit':'records')+'.</p>'
  $('rows58').querySelectorAll('.entry58').forEach((el,j)=>{
   const x=visitRows58[j]
   const open=()=>x.records?.length>1&&u.tab!=='history'?dates69(x.i,x.o,x.records):visitForm(x.i,x.o.id,x.t.id)
   if(report){
    el.firstElementChild.onclick=open
    if(el.querySelector('.repeat63'))el.lastElementChild.onclick=()=>{
     u.tab='all';u.picks.add(x.key);draw()
     day.focus({preventScroll:true});$('dateBox58').scrollIntoView({block:'center'})
    }
   }
   else {
    if(x.t)el.lastElementChild.onclick=open
    el.firstElementChild.onclick=e=>{
     if(!iso58(u.date)){day.reportValidity();return}
     if(u.picks.has(x.key))u.picks.delete(x.key);else u.picks.add(x.key)
     e.currentTarget.setAttribute('aria-pressed',String(u.picks.has(x.key)))
     e.currentTarget.firstElementChild.textContent=u.picks.has(x.key)?'✓':'○'
     footer()
    }
   }
  })
  footer()
 }
 day.oninput=()=>{u.date=day.value;draw()}
 if(admin)$('by58').onchange=e=>{u.by=e.target.value;draw()}
 $('find58').oninput=e=>{
  const next=e.target.value
  if(!u.q.trim()&&next.trim()&&u.tab==='left'){u.fromLeft68=true;u.tab='all'}
  if(!next.trim()&&u.fromLeft68){if(u.tab==='all')u.tab='left';u.fromLeft68=false}
  u.q=next;draw()
 }
 $('clear58').onclick=()=>{u.picks.clear();draw()}
 $('commit58').onclick=()=>{
  const batch=places.filter(x=>u.picks.has(x.key))
  if(!iso58(day.value)||day.value!==u.date||!batch.length||failure)return day.reportValidity()
  if(batch.length!==u.picks.size||batch.some(x=>x.records.some(t=>t.date===u.date&&t.by===u.by)))return alert('A selected visit is already recorded or the directory changed. Clear and reselect the places.')
  const d=u.date,by=u.by
  pop('Confirm visits','<h3>'+esc(pretty58(d)+' · '+by)+'</h3><div class="review58">'+batch.map(x=>'<p>'+esc(x.centre||x.o.ngo)+'<small>'+esc([x.centre&&x.o.ngo,x.city||x.state].filter(Boolean).join(' · '))+'</small></p>').join('')+'</div><button id="confirm58" class="rose">Save '+batch.length+(batch.length===1?' visit':' visits')+'</button>')
  $('confirm58').onclick=()=>{
   if(failure)return alert(failure)
   for(const x of batch)if(datePlan65(x)===d)putPlan65(x,'')
   for(const x of batch)(x.o.visits??=[]).unshift({id:uid(),centre:x.centre,centreId:x.c?.id||'',date:d,state:x.state,by,note:'',status:'None',acted:'',closedBy:'',outcome:''})
   u.undo65=null;u.picks.clear();u.tab='due';u.q='';u.full59=false
   modal.close();render()
   const panel=$('book59')
   pending.then(()=>{
    if(!panel?.isConnected||failure||still())return
    const stamps=[...panel.querySelectorAll('.ink59')].filter(el=>batch.some(x=>x.key===el.dataset.centre))
    if(stamps.length){
     const strip=panel.querySelector('#strip59')
     strip.scrollLeft+=stamps[0].getBoundingClientRect().left-strip.getBoundingClientRect().left-8
     stamps.forEach(el=>el.classList.add('fresh59'))
     navigator.vibrate?.(14)
    }
   })
   feedback58(batch.length+(batch.length===1?' visit':' visits')+' saved · '+pretty58(d))
  }
 }
 draw()
 if(!refresh55)refresh55=fetch('/api/locations').then(r=>r.ok?r.json():{}).then(index=>{Object.assign(cityIndex55,index);if(v===12&&!modal.open&&!$('find58')?.matches(':focus')&&!u.picks.size)visits58()}).catch(()=>{})
}
function exportVisits58(){
 const base=x=>[regions[x.i],x.pms.join(', '),x.state,x.city,x.o.ngo,x.centre]
 const keys=['Region','PM','State','City','NGO','Centre']
 const fields=['Visit date','Visitor','Report','Notes','Follow-up','Outcome','Action date','Visit ID','Edited report','Observations','Meal feedback','Drive folder',...questions69.map(x=>x[1])]
 const details=x=>[x.t?.date,x.t?.by,x.t?(pending56(x.t)?'Pending':'Completed'):'',x.t?.note,x.t?.status,x.t?.outcome,x.t?.acted,x.t?.id,x.t?.polished65,x.t?.observation69??x.t?.note,x.t?.meal69,x.t?.drive69,...questions69.map(([k])=>k==='person'?x.o.founder?.name:x.o.profile69?.[k])]
 const history=[keys.concat(fields),...export58.filter(x=>x.t).map(x=>base(x).concat(details(x)))]
 const coverage=[keys.concat(['Status','Last visit','Visits','Reports pending','Planned date']),...coverage64.map(x=>{
  const n=x.records.filter(pending56).length
  return base(x).concat([!x.t?'Yet to visit':n?'Report pending':'Report completed',x.t?.date,x.records.length,n,datePlan65(x)])
 })]
 pop('Export visits','<form id="visPass"><p>Current filters · '+(coverage.length-1)+' places · '+(history.length-1)+' visits</p>'+pick('format','Format',['Excel (.xlsx)','CSV'],'Excel (.xlsx)')+field('pass','Combined password','','password')+'<button class="rose">Download</button></form>')
 $('visPass').onsubmit=async e=>{
  e.preventDefault()
  const form=e.target,excel=form.elements.format.selectedIndex===0
  try{
   await pending;if(failure)throw Error(failure)
   await api('checkExport',{pass:form.elements.pass.value})
   if(!form.isConnected)return
   let blob
   if(excel)blob=workbook64([coverage,history])
   else{
    const rows=[keys.concat('Coverage',fields),...export58.map(x=>base(x).concat(x.t?'Visited':'To visit',details(x)))]
    const csv=rows.map(row=>row.map(v=>'"'+String(v??'').replace(/^(\s*[=+@-])/,"'$1").replaceAll('"','""')+'"').join(',')).join('\r\n')
    blob=new Blob(['\uFEFF'+csv],{type:'text/csv'})
   }
   const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download='DFP-visits-'+istToday()+(excel?'.xlsx':'.csv')
   a.click();setTimeout(()=>URL.revokeObjectURL(a.href),30000);modal.close()
  }catch(e){alert(e.message)}
 }
}
// OOXML workbook, zipped locally. Never interpret user text as a formula.
function workbook64(tables){
 const ns='http://schemas.openxmlformats.org/spreadsheetml/2006/main',rel='http://schemas.openxmlformats.org/officeDocument/2006/relationships'
 const xml=s=>esc(String(s??'').replace(/[\x00-\x08\x0b\x0c\x0e-\x1f\ufffe\uffff]/g,'').replace(/_x([0-9a-f]{4})_/gi,'_x005F_x$1_'))
 const links=items=>'<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'+items.map(([type,path],j)=>'<Relationship Id="rId'+(j+1)+'" Type="'+rel+'/'+type+'" Target="'+path+'"/>').join('')+'</Relationships>'
 const files={
 '_rels/.rels':links([['officeDocument','xl/workbook.xml']]),
 'xl/_rels/workbook.xml.rels':links([['worksheet','worksheets/sheet1.xml'],['worksheet','worksheets/sheet2.xml'],['styles','styles.xml']]),
 'xl/workbook.xml':'<workbook xmlns="'+ns+'" xmlns:r="'+rel+'"><sheets><sheet name="Coverage" sheetId="1" r:id="rId1"/><sheet name="Visit history" sheetId="2" r:id="rId2"/></sheets></workbook>',
 '[Content_Types].xml':'<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>'+['workbook','styles','worksheets/sheet1','worksheets/sheet2'].map((p,i)=>'<Override PartName="/xl/'+p+'.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.'+(['sheet.main','styles'][i]||'worksheet')+'+xml"/>').join('')+'</Types>',
 'xl/styles.xml':`<styleSheet xmlns="${ns}"><numFmts count="1"><numFmt numFmtId="164" formatCode="dd mmm yyyy"/></numFmts><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font></fonts><fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF155C57"/><bgColor indexed="64"/></patternFill></fill></fills><borders count="1"><border/></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="3"><xf xfId="0" numFmtId="0" fontId="0" fillId="0" borderId="0" applyAlignment="1"><alignment vertical="center" wrapText="1"/></xf><xf xfId="0" numFmtId="0" fontId="1" fillId="2" borderId="0" applyFill="1" applyFont="1"/><xf xfId="0" numFmtId="164" fontId="0" fillId="0" borderId="0" applyNumberFormat="1"/></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`
 }
 tables.forEach((rows,i)=>{
  const ref=(j,r)=>String.fromCharCode(65+j)+(r+1)
  const widths=[14,21,23,23,42,42,...(i?[19,18,18,64,20,52,19,40,64,48,48,45,...questions69.map(()=>40)]:[26,19,13,23,19])]
  const cols=widths.map((w,j)=>'<col min="'+(j+1)+'" max="'+(j+1)+'" width="'+w+'" customWidth="1"/>').join('')
  const body=rows.map((row,r)=>'<row r="'+(r+1)+'" '+(r?'':'ht="24" customHeight="1"')+'>'+row.map((v,j)=>{
   const cell='<c r="'+ref(j,r)+'"'
   if(v==null||v==='')return ''
   if(r&&['Visit date','Last visit','Action date','Planned date'].includes(rows[0][j])&&(iso58(v)||(rows[0][j]==='Planned date'&&Number.isFinite(Date.parse(v)))))return cell+' s="2"><v>'+(Date.parse(v)/86400000+25569)+'</v></c>'
   if(typeof v==='number')return cell+'><v>'+v+'</v></c>'
   if(String(v).length>32767)throw Error('A note exceeds the Excel cell limit. Select CSV to keep its full text.')
   return cell+' s="'+(r?0:1)+'" t="inlineStr"><is><t xml:space="preserve">'+xml(v)+'</t></is></c>'
  }).join('')+'</row>').join('')
  files['xl/worksheets/sheet'+(i+1)+'.xml']=`<worksheet xmlns="${ns}"><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><cols>${cols}</cols><sheetData>${body}</sheetData><autoFilter ref="A1:${ref(widths.length-1,rows.length-1)}"/></worksheet>`
 })
 return new Blob([bundle(files)],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'})
}
function feedback58(msg){
 const el=$('sync58')
 if(!el)return
 el.textContent='Saving…'
 pending.then(()=>{if(el.isConnected&&!failure)el.textContent=msg})
}
function visitForm(i, id, vid, selected, edit65=false) {
  remember52(i, id);
  const o = db[i].orgs.find((o) => o.id === id),
    t = o.visits?.find((a) => a.id === vid);
  if(t&&!pending56(t)&&!edit65)return read65(i,o,t)
  const centres = unique([
    ...db[i].centres
      .filter((c) => norm(c.ngo) === norm(o.ngo))
      .map((c) => c.name),
  ]);
  const original=t?.observation69??t?.note??''
  const draftKey='report69/'+[viewer,i,id,vid||'new'].join('/')
  const who = t?.by || selected?.by || viewer;
  form(
    t ? "Visit report" : "New visit",
    '<h3 class="visitName">' +
      esc(t?.centre||o.ngo) +
      "</h3><div class='meta69'>" +
      field("date", "Visit date", t?.date || selected?.date || istToday(), "date") +
      (admin
        ? pick("by", "Visited by", unique(["Combined", ...teams[i], who]), who)
        : "") +
      '</div><details class="where69"><summary>'+esc([o.ngo,t?.state||selected?.state].filter(Boolean).join(' · '))+'</summary>'+
      (centres.length
        ? pick("centre", "Centre", centres, t?.centre || selected?.centre || (centres.length===1?centres[0]:"")).replace('<select name="centre">','<select name="centre" required><option value="" disabled '+((centres.length>1||t?.centre||t?.centreId)&&!centres.includes(t?.centre||selected?.centre)?'selected':'')+'>Choose a centre</option>')
        : "") +
      field("state", "State", visitState(i, o, t || selected || {}), "text", false).replace(
        "<input ",
        '<input list="mapStates" ',
      ) +
      '<datalist id="mapStates">' +
      options(
        unique([
          ...stateNames(),
          "Andhra Pradesh",
          "Karnataka",
          "Tamil Nadu",
          "Kerala",
          "Telangana",
          "Goa",
          "Gujarat",
          "Madhya Pradesh",
          "Maharashtra",
          "Rajasthan",
          "Puducherry",
          "Lakshadweep",
          "Andaman and Nicobar Islands",
          "Daman and Diu",
        ]),
      ) +
      "</datalist>" +
      '</details><div id="draft69"></div>'+about69(o,true)+
      field('note','Observations during the visit',original,'area',false)+
      field('meal69','Nutrition & meal feedback',t?.meal69||'','area',false)+
      field('drive69','Photographs · Google Drive folder',t?.drive69||'','url',false)+
      (t?.photo?photo52(t):''),
    (z) => {
      if(failure){alert(failure);return false}
      if(z.drive69&&!drive69(z.drive69)){alert('Paste a Google Drive folder link.');return false}
      if(centres.length&&!centres.includes(z.centre))return false
      if(z.centre){
       const c=db[i].centres.find(c=>c.name===z.centre&&norm(c.ngo)===norm(o.ngo))
       const states=unique(links54(c,o).map(m=>m.state||o.state))
       if(states.length===1)z.state=states[0]
       else if(states.length>1&&!states.includes(z.state)){alert('Select the centre state from '+states.join(', '));return false}
      }
      if (z.date > istToday() || !z.date) return false;
      const first =
        !t && !lastVisit(o);
      const changed=original.trim()!==z.note||(t?.meal69||'')!==z.meal69
      if(o.visits?.some(a=>a!==t&&a.by===(z.by||who)&&a.date===z.date&&norm(a.centre||"")===norm(z.centre||"")&&(!a.state||!z.state||norm(a.state)===norm(z.state)))){
        alert("Already marked for this date. Open the existing visit in History.")
        return false
      }
      const next = {
        centreId:db[i].centres.find(c=>c.name===z.centre&&norm(c.ngo)===norm(o.ngo))?.id||"",
        date: z.date,
        by: z.by || who,
        centre: z.centre || "",
        state: z.state,
        note: t&&!changed?t.note:[z.note,z.meal69?'Nutrition & meal feedback\n'+z.meal69:''].filter(Boolean).join('\n\n'),
        ...(changed||!t?{observation69:z.note,meal69:z.meal69}:{}),
        drive69:z.drive69,
        skipTopics: routes.skip(),
        status:t?.status||'None',outcome:t?.outcome||'',acted:t?.acted||'',closedBy:t?.closedBy||''
      };
      if((o.founder?.name||'')!==z.p_person)o.founder={text:'',phone:'',...o.founder,name:z.p_person}
      const profile=Object.fromEntries(questions69.slice(1).map(([k])=>[k,z['p_'+k]]))
      if(questions69.slice(1).some(([k])=>(o.profile69?.[k]||'')!==profile[k]))o.profile69=profile
      if(t&&t.note!==next.note)delete t.polished65
      if (t) Object.assign(t, next);
      else (o.visits ??= []).unshift({ id: uid(), ...next });
      for(const place of geo61().places)if(place.o===o&&place.centre===next.centre&&(!next.state||place.state===next.state)&&datePlan65(place)===next.date)putPlan65(place,'')
      if(!t||changed||t.note)routeWork(db[i], o, t || o.visits[0]);
      if(selected?.back) setTimeout(()=>{if(!modal.open)chooseVisit(selected.back)},50)
      if (!t) queueMicrotask(() => visitFlash52(visitState(i, o, next)));
      requestAnimationFrame(() => reveal(document.querySelector(".passport")));
      queueMicrotask(()=>{
        pending.then(()=>{if(!failure)try{sessionStorage.removeItem(draftKey)}catch{}})
        if(v===12)feedback58("Saved · "+pretty58(z.date))
      })
    }
  );
  const f=$('edit'), controls=f.elements
  f.classList.add('editor69')
  const actions=f.querySelector('.actions')
  actions.querySelector('.voiceBtn')?.remove()
  actions.querySelector('.rose').textContent=t?'Save report':'Save visit'
  if(t){
   const del=document.createElement('button')
   del.type='button';del.className='delete69';del.textContent='Delete visit'
   del.onclick=()=>erase69(i,o,t)
   actions.before(del)
  }
  controls.date.max=istToday()
  const readable=document.createElement('small')
  controls.date.after(readable)
  controls.date.oninput=()=>{readable.textContent=pretty58(controls.date.value)}
  controls.date.oninput()
  controls.drive69.placeholder='https://drive.google.com/drive/folders/…'
  if(controls.centre){
   if(!controls.centre.value)f.querySelector('.where69').open=true
   controls.centre.onchange=()=>{controls.state.value=visitState(i,o,{centre:controls.centre.value})}
  }
  const routes=routePreview(controls.note,t)
  contact69(i,o)
  const named=()=>Object.fromEntries(new FormData(f))
  const initial=named()
  const saved=$('draft69')
  try{
   const draft=JSON.parse(sessionStorage.getItem(draftKey)||'null')
   if(draft&&draft.base===JSON.stringify(initial)){
    saved.innerHTML='<button type="button">Restore draft from this tab</button>'
    saved.firstChild.onclick=()=>{
     for(const [k,value] of Object.entries(draft.values))if(Object.hasOwn(initial,k))controls[k].value=value
     controls.date.oninput();f.querySelector('.about69').open=true
     f.querySelectorAll('textarea').forEach(el=>el.dispatchEvent(new Event('input')))
     saved.textContent='Draft restored'
    }
   }
  }catch{}
  f.addEventListener('input',e=>{
   if(!e.target.name)return
   try{sessionStorage.setItem(draftKey,JSON.stringify({base:JSON.stringify(initial),values:named()}));saved.textContent='Draft kept in this tab'}
   catch{saved.textContent='Save before closing'}
  })
  document.activeElement?.blur()
  modal.scrollTop=0
}
function visitCell(o) {
  const d = lastVisit(o),
    open = hasFollow(o);
  const text = d
    ? "<b>" +
      esc(visitLabel(d)) +
      "</b><small>" +
      esc(elapsed(d)) +
      "</small>" +
      ""
    : "Log visit";
  return btn(
    text,
    d
      ? "visitHistory(" + r + ",'" + o.id + "')"
      : "visitForm(" + r + ",'" + o.id + "')",
    "visitCell" + (d ? "" : " fresh"),
  );
}
function journalRow(i, o, t) {
  return (
    '<div class="journalRow">' +
    btn(
      '<span class="dateStamp"><b>' +
        Number(t.date.slice(-2)) +
        "</b>" +
        shortDay(t.date).split(" ").slice(1).join(" ") +
        "</span><span><strong>" +
        esc(o.ngo) +
        "</strong><small>" +
        esc([visitLabel(t.date), t.by, t.centre].filter(Boolean).join(" · ")) +
        "</small>" +
        (pending56(t)?'<span class="needs">Report due</span>':t.note ? '<span class="heard">' + esc(t.note) + "</span>" : "") +
        photo52(t) +
        "</span>",
      "visitForm(" + i + ",'" + o.id + "','" + t.id + "')",
      "journalEdit",
    ) +
    "</div>"
  );
}
function visitHistory(i, id) {
  const o = db[i].orgs.find((o) => o.id === id);
  pop(
    o.ngo,
    '<div class="line"><h3>Visits</h3>' +
      btn("Log visit", "visitForm(" + i + ",'" + id + "')", "rose") +
      "</div>" +
      visitList(o)
        .map((t) => journalRow(i, o, t))
        .join(""),
  );
  modal.scrollTop = 0;
}
function journal() {
  const all = partners(),
    { count, total, open } = fieldStats();
  const records = all
    .flatMap(({ i, o }) => visitList(o).map((t) => ({ i, o, t })))
    .sort((a, b) => b.t.date.localeCompare(a.t.date));
  const visited = all
    .filter(({ o }) => !!lastVisit(o))
    .sort((a, b) => lastVisit(b.o).localeCompare(lastVisit(a.o)));
  const closed = records.filter(({ t }) => !!t.acted).length;
  pop(
    "Team visits",
    '<div class="journalHeader"><small>' +
      esc(
        journalScope()
          .map((i) => regions[i])
          .join(" & "),
      ) +
      " · All time" +
      "</small><h2>" +
      count +
      " of " +
      total +
      ' NGOs visited</h2><div class="stampBook">' +
      visited
        .map(({ o, i }, j) =>
          btn(
            "<span>" +
              esc(
                o.ngo
                  .split(/\s+/)
                  .slice(0, 2)
                  .map((t) => t[0])
                  .join("")
                  .toUpperCase(),
              ) +
              "</span><small>" +
              esc(visitLabel(lastVisit(o))) +
              "</small>",
            "visitHistory(" + i + ",'" + o.id + "')",
            "seal hue" + (j % 4),
          ).replace(
            "<button ",
            '<button title="' +
              esc(o.ngo) +
              '" aria-label="' +
              esc(o.ngo) +
              '" ',
          ),
        )
        .join("") +
      '</div></div><div class="journalControls"><select id="visitView" aria-label="Filter visits"><option>All visits</option><option>No visit recorded</option></select>' +
      btn("Log visit", "chooseVisit()", "rose") +
      '</div><div id="journalRows"></div>',
  );
  const draw = () => {
    const idx = $("visitView").selectedIndex;
    $("journalRows").innerHTML =
      (idx === 1
        ? all
            .filter(({ o }) => !lastVisit(o))
            .sort((a, b) => lastVisit(a.o).localeCompare(lastVisit(b.o)))
            .map(({ i, o }) =>
              btn(
                esc(o.ngo) +
                  "<small>" +
                  esc(
                    lastVisit(o)
                      ? visitLabel(lastVisit(o))
                      : "No visit recorded",
                  ) +
                  "</small>",
                "visitForm(" + i + ",'" + o.id + "')",
                "chooseOrg",
              ),
            )
        : records
            .filter(
              ({ t }) => !idx || t.status === (idx === 1 ? "Open" : "Acted"),
            )
            .map(({ i, o, t }) => journalRow(i, o, t))
      ).join("") || '<p class="soft">No matching visits.</p>';
  };
  $("visitView").onchange = draw;
  draw();
  modal.scrollTop = 0;
}

function match54(m, o) {
  return (
    (!vendorFilter || norm(m.vendor) === norm(vendorFilter)) &&
    (!modelFilter || m.model === modelFilter) &&
    (!locationFilter ||
      (m.state || o.state || "Unassigned") === locationFilter) &&
    (!pmFilter || (m.pm || "Unassigned") === pmFilter)
  );
}
function sheet() {
  if (v === 4) return operations();
  if (v === 5) return schoolView();
  const ops = false;
  const orgs = D()
    .orgs.filter((o) => {
      const kids = childrenOf(o),
        maps = group54(o);
      const vals = {
        Vendor: values54(maps, "vendor").join(" "),
        Model: values54(maps, "model").join(" "),
        PM: values54(maps, "pm").join(" "),
        State: orgStates(o).join(" "),
        NGO: o.ngo,
        Head: o.founder?.name,
        "Last visited": lastVisit(o),
        "Visit history": visitList(o).map(visitText).join(" "),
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
        maps.some((m) => match54(m, o)) &&
        (!condition ||
          (condition === "Is empty"
            ? !val
            : condition === "Is filled"
              ? !!val
              : norm(val).includes(norm(phrase)))) &&
        matches68(filter,
          [
            ...Object.values(vals),
            ...Object.values(o.profile69||{}),
            ...(kids.length?kids:[null]).map(c=>city68(c,o)),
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
        )
      );
    })
    .filter((o) =>
      visitFilter === "Follow up"
        ? hasFollow(o)
        : visitFilter === "No visit recorded"
          ? !lastVisit(o)
          : visitFilter === "This quarter"
            ? lastVisit(o) >= quarterStart()
            : visitFilter === "Not this quarter"
              ? lastVisit(o) < quarterStart()
              : true,
    )
    .sort(
      (a, b) =>
        (visitFilter === "Oldest first"
          ? lastVisit(a).localeCompare(lastVisit(b))
          : visitFilter === "Latest first"
            ? lastVisit(b).localeCompare(lastVisit(a))
            : 0) || a.ngo.localeCompare(b.ngo),
    );
  const pm = choice(
    "All PMs",
    unique(
      D().orgs.flatMap((o) => group54(o).map((m) => m.pm || "Unassigned")),
    ),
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
    choice(
      "All visits",
      [
        "No visit recorded",
        "This quarter",
        "Not this quarter",
        "Oldest first",
        "Latest first",
      ],
      visitFilter,
      "visitFilter=this.value;sheet()",
    ) +
    (ops ? "" : btn("Filter", "filterDialog()", "light")) +
    (condition
      ? btn(esc(column) + " ×", "condition=phrase='';sheet()", "chip selected")
      : "");

  const actions = tools33(true) + btn("Add", "addMenu()", "rose");
  let rows = "";
  for (const o of orgs) {
    const id = o.id,
      kids = childrenOf(o).filter((c) =>
        links54(c, o).some((m) => match54(m, o)),
      ),
      maps = group54(o).filter((m) => match54(m, o)),
      vendors = values54(maps, "vendor"),
      meals = values54(maps, "model"),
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
      '<tr data-org52="' +
      id +
      '"><td>' +
      cellButton("Edit PM", edit, values54(maps, "pm").join(", ")) +
      '</td><td><div class="orgName">' +
      cellButton(o.ngo, "story52('" + id + "')", o.ngo, "dark") +
      btn(
        '<span aria-label="Write note" title="Write note">' +
          icon('<path d="M4 4h16v12l-4 4H4zM8 9h8M8 13h5M16 20v-4h4"/>') +
          "</span>",
        "historyOf('" + id + "')",
        "noteFast",
      ) +
      btn(
        '<span aria-label="Edit NGO" title="Edit NGO">' +
          icon('<path d="m4 16 12-12 4 4-12 12H4zM14 6l4 4"/>') +
          "</span>",
        edit,
        "pencil",
      ) +
      "</div>" +
      (vendors.length || meals.length
        ? btn(esc([...vendors, ...meals].join(" · ")), edit, "tagline")
        : "") +
      (kids.length > 1
        ? btn(
            (open ? "▾ " : "▸ ") + kids.length + " centres",
            nameAction,
            "branch",
          )
        : single &&
            (norm(kids[0].name) !== norm(o.ngo) || kids[0].mappings?.length > 1)
          ? btn(esc(kids[0].name), nameAction, "branch")
          : "") +
      "</td><td>" +
      cellButton(
        "State",
        edit,
        unique(maps.map((m) => m.state || o.state)).join(", "),
      ) +
      "</td><td>" +
      cellButton("Edit head", edit, o.founder?.name) +
      `<button class="secret" aria-label="Head contact" onclick="editVisibleContact('${id}')">` +
      (revealed
        ? esc(revealed.values.get(id) || "Edit contact")
        : o.hasContact
          ? "••••••"
          : "") +
      "</button></td><td>" +
      cellButton(
        "Context",
        "historyOf('" + id + "','Context')",
        contextText(o) || "Write context",
        contextText(o) ? "" : "empty53",
      ) +
      "</td><td>" +
      cellButton(
        "Notes",
        "historyOf('" + id + "')",
        notes[0]?.text || "Write a note",
        notes[0]?.text ? "" : "empty53",
      ) +
      '</td><td class="lastCell">' +
      visitCell(o) +
      "</td></tr>";
    if (open && kids.length > 1)
      for (const c of kids) {
        const fn = "historyOf('" + c.id + "')";
        rows +=
          '<tr class="kid"><td></td><td colspan="2">' +
          cellButton(c.name, fn, c.name) +
          summary54(c, o, true) +
          '</td><td colspan="4">' +
          cellButton("Centre notes", fn, c.history[0]?.text) +
          "</td></tr>";
      }
  }
  $("page").innerHTML =
    "" +
    strip52(orgs) +
    '<div class="toolbar"><div class="directoryFilters">' +
    (matchMedia("(max-width:760px)").matches
      ? "<details><summary>Filters" +
        ([
          pmFilter,
          locationFilter,
          vendorFilter,
          modelFilter,
          condition,
          visitFilter,
        ].some(Boolean)
          ? " · On"
          : "") +
        "</summary><div>" +
        tools +
        "</div></details>"
      : tools) +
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
        "Last visited",
      ],
      rows,
      [9, 22, 11, 14, 15, 15, 14],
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
  remember52(r, id);
  if (expanded.has(id)) expanded.delete(id);
  else expanded.add(id);
  sheet();
  if (expanded.has(id))
    document.querySelectorAll(".kid").forEach((el) => reveal(el));
}
function contextHints53(input) {
  const initial = input.value.trim();
  return routePreview(input, null, () => input.value.trim() !== initial);
}
function saveContext53(o, text, routes) {
  if (text === contextText(o).trim()) return;
  const old = entries(o, "Context")[0];
  if (old?.autoContext) {
    routeWork(D(), o, old, true);
    old.autoContext = false;
  }
  const h = {
    id: uid(),
    kind: "Context",
    d: Date.now(),
    text,
    by: viewer,
    autoContext: true,
    skipTopics: routes.skip(),
  };
  o.history.unshift(h);
  routeWork(D(), o, h);
}
function saveNote53(c, text, kind, routes, photo = "") {
  const h = {
    id: uid(),
    kind,
    text,
    by: viewer,
    d: Date.now(),
    skipTopics: routes.skip(),
  };
  if (photo) h.photo = photo;
  c.history.unshift(h);
  routeWork(D(), c, h);
}
function attach53(f, input, initial = "") {
  const host = document.createElement("div");
  host.className = "attach53";
  input.closest("label").after(host);
  host.innerHTML =
    '<button type="button" class="photoBtn53">Attach photo</button><div id="photo52"></div>';
  const pic = photoInput52(
    host.lastElementChild,
    f.querySelector(".rose"),
    initial,
  );
  host.firstChild.onclick = () => host.querySelector("input").click();
  return pic;
}
function historyOf(id, kind = "Note") {
  const c = recordById(id);
  const child = D().centres.includes(c);
  remember52(
    r,
    child ? D().orgs.find((o) => norm(o.ngo) === norm(c.ngo))?.id : id,
  );
  const old = D().tasks.filter((t) => t.link === id && !t.done);
  pop(
    c.ngo + (child ? " · " + c.name : ""),
    '<form id="record">' +
      (!child
        ? field("context", "Context", contextText(c), "area", false)
        : "") +
      (child
        ? '<input type="hidden" name="kind" value="Note">'
        : '<div class="noteKind53"><strong>New note</strong><select aria-label="Note type" name="kind">' +
          sections
            .map(
              (k) =>
                "<option " +
                (k === kind ? "selected " : "") +
                'value="' +
                k +
                '">' +
                (k === "Note" ? "General" : heading(k)) +
                "</option>",
            )
            .join("") +
          "</select></div>") +
      '<label class="write53">' +
      (child ? "Centre notes" : "") +
      '<textarea name="note" aria-label="New note" placeholder="What happened?" rows="2"></textarea></label>' +
      '<div class="bar53">' +
      voiceBtn("record") +
      '<button class="rose">Save</button></div></form>' +
      '<div class="line sub">' +
      (child
        ? btn("Edit centre", "centre('" + id + "')")
        : btn("Edit NGO", "profile('" + id + "')") +
          btn("New centre", "centre(null,'" + id + "')")) +
      "</div>" +
      (c.founder?.text &&
      entries(c, "Context").length &&
      c.founder.text !== contextText(c)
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
            esc(
              [heading(h.kind || "Note"), h.interaction, h.feedback]
                .filter(Boolean)
                .join(" · "),
            ) +
            " · " +
            date(h.d) +
            "</small>" +
            btn("Edit", "editEntry('" + id + "'," + i + ")", "sub") +
            '</div><p class="body">' +
            esc(h.text) +
            "</p>" +
            photo52(h.quickId ? D().notes.find((n) => n.id === h.quickId) : h) +
            "</div>",
        )
        .join(""),
  );
  const f = $("record"),
    note = f.elements.note,
    context = f.elements.context;
  const pic = attach53(f, note),
    routes = routePreview(note),
    ctx = context && contextHints53(context);
  for (const area of f.querySelectorAll("textarea")) {
    const fit = () => {
      area.style.height = "auto";
      area.style.height = Math.min(area.scrollHeight + 4, 180) + "px";
    };
    area.addEventListener("input", fit);
    fit();
  }
  if (context)
    context.placeholder = "Background, who they serve, what stands out…";
  (kind === "Context" && context ? context : note).focus();
  modal.scrollTop = 0;
  f.onsubmit = (e) => {
    e.preventDefault();
    if (pic.busy()) return;
    const text = note.value.trim();
    if (
      !text &&
      (pic.get() || !context || context.value.trim() === contextText(c).trim())
    ) {
      note.focus();
      note.setCustomValidity("Write a note before saving.");
      note.reportValidity();
      note.setCustomValidity("");
      return;
    }
    if (context) saveContext53(c, context.value.trim(), ctx);
    if (text) saveNote53(c, text, f.elements.kind.value, routes, pic.get());
    save();
    sheet();
    modal.close();
  };
}
function editEntry(id, i) {
  const c = recordById(id),
    h = c.history[i];
  if (h.quickId && D().notes.some((n) => n.id === h.quickId))
    return editQuick52(r, h.quickId);
  form(
    "Edit " + heading(h.kind || "Note"),
    field("text", "Entry", h.text, "area"),
    (o) => {
      if (!o.text) return false;
      if (pic?.busy()) return false;
      if (pic) h.photo = pic.get();
      h.text = o.text;
      h.skipTopics = routes.skip();
      routeWork(D(), c, h);
    },
    () => {
      routeWork(D(), c, h, true);
      c.history.splice(i, 1);
    },
  );
  const routes = routePreview($("edit").elements.text, h);
  const pic =
    h.kind === "Context"
      ? null
      : attach53($("edit"), $("edit").elements.text, h.photo);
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
            "Last visited",
            "Open visit follow-ups",
            "Visit history",
          ],
          ...out.rows.flatMap((x) => {
            const o = x.org;
            return (x.kids.length ? x.kids : [null]).flatMap((c) =>
              links54(c, o).map((m) => [
                m.pm,
                o.ngo,
                m.vendor,
                m.model,
                (o.nextCost || "").slice(0, 7),
                o.state || "",
                m.state,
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
                visitList(o).find(t =>
                  (!t.state || !m.state || norm(t.state)===norm(m.state)) &&
                  (t.centreId ? t.centreId===c?.id : t.centre ? norm(t.centre)===norm(c?.name||'') :
                    db[r].centres.filter(k=>norm(k.ngo)===norm(o.ngo)).length<=1)
                )?.date||"",
                visitList(o).filter((has) => has.status === "Open").length,
                visitList(o).map(visitText).join("\n"),
              ]),
            );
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
      field("name", "Centre", c?.name) + field("city","City (optional)",c?.city||"","text",false) +
      '<div id="mappings54"></div><datalist id="vendorList54">' +
      options(vendorNames()) +
      '</datalist><button type="button" class="light" id="another54">Another assignment</button>' +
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
      const previous = b.orgs.find((t) => norm(t.ngo) === norm(c.ngo || ""));
      c.ngo = o.ngo;
      c.name = o.name;
      c.city = o.city;
      set54(
        c,
        readMappings().map((x) => ({ ...x, state: canonicalState(x.state) })),
      );
      if (o.note)
        c.history.unshift({
          text: o.note,
          d: Date.now(),
          skipTopics: routes.skip(),
        });
      filter = "";
      syncOrgs();
      update54(previous);
      update54(b.orgs.find((t) => norm(t.ngo) === norm(c.ngo)));
      if (o.note) routeWork(b, c, c.history[0]);
      collapsed.clear();
      expanded.add(D().orgs.find((x) => norm(x.ngo) === norm(o.ngo)).id);
    },
  );
  const readMappings = mappingEditor54($("edit"), c, parent);
  const routes = routePreview($("edit").elements.note);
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
    new Blob(
      ["Centre name,NGO name,PM name,State,Vendor,Meal model,Last visited\r\n"],
      {
        type: "text/csv",
      },
    ),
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
const mapKeys54 = ["pm", "state", "vendor", "model"];
function links54(c, o) {
  return c?.mappings?.length
    ? c.mappings
    : [
        {
          pm: o?.pm || "",
          state: c?.state || o?.state || "",
          vendor: o?.vendor || "",
          model: o?.model || "",
        },
      ];
}
function group54(o, b = D()) {
  const kids = b.centres.filter((c) => norm(c.ngo) === norm(o.ngo));
  return (kids.length ? kids : [null]).flatMap((c) =>
    links54(c, o).map((m) => ({
      ...m,
      centre: c?.name || "",
      cid: c?.id || "",
    })),
  );
}
const values54 = (a, k) => unique(a.map((m) => m[k]));
const joined54 = (o, k, b = D()) => values54(group54(o, b), k).join(", ");
const mapID54 = (m) => JSON.stringify(mapKeys54.map((k) => norm(m[k] || "")));
function set54(c, rows) {
  c.mappings = [...new Map(rows.map((m) => [mapID54(m), m])).values()];
  const states = values54(c.mappings, "state");
  c.state = states.length === 1 ? states[0] : "";
}
function update54(o, b = D()) {
  if (!o) return;
  const rows = group54(o, b);
  if (!rows.some((m) => m.cid)) return;
  for (const c of b.centres)
    if (norm(c.ngo) === norm(o.ngo) && !c.mappings) set54(c, links54(c, o));
  for (const k of ["pm", "vendor", "model"])
    o[k] = rows.every((m) => norm(m[k]) === norm(rows[0][k])) ? rows[0][k] : "";
}
function desc54(m) {
  return [m.pm, m.state, m.vendor, m.model].filter(Boolean).join(" · ");
}
function summary54(c, o, filter = false) {
  return links54(c, o)
    .filter((m) => !filter || match54(m, o))
    .map((m) => '<small class="mapLine54">' + esc(desc54(m)) + "</small>")
    .join("");
}
function feedbackVendor54(o, b, centre, text) {
  const vendors = vendorList54(
    group54(o, b)
      .filter((m) => !centre || m.centre === centre)
      .map((m) => m.vendor),
  );
  if (vendors.length === 1) return vendors[0];
  const named = vendors.filter((v) => tokens52(text).includes(tokens52(v)));
  return named.length === 1 ? named[0] : "Unassigned";
}
function suppliers54(o, b) {
  const groups = new Map();
  for (const m of group54(o, b)) {
    if (!m.vendor) continue;
    const key = identity(m.vendor, m.model);
    if (!groups.has(key))
      groups.set(key, {
        id: o.id + "_v" + groups.size,
        link: o.id,
        origin: "mapping",
        ngo: o.ngo,
        vendor: m.vendor,
        model: m.model,
        centres: [],
        pms: [],
        key,
      });
    const x = groups.get(key);
    x.centres = unique([...x.centres, m.centre]);
    x.pms = unique([...x.pms, m.pm]);
  }
  return [...groups.values()]
    .filter((x) => !o.hiddenPairs?.includes(x.key))
    .map((x) => ({ ...x, centre: x.centres.join(", "), pm: x.pms.join(", ") }));
}
function setSupplier54(b, o, old, z) {
  for (const c of b.centres.filter((c) => norm(c.ngo) === norm(o.ngo)))
    set54(
      c,
      links54(c, o).map((m) =>
        identity(m.vendor, m.model) === old.key
          ? { ...m, vendor: z.vendor, model: z.model }
          : m,
      ),
    );
  if (identity(o.vendor || "", o.model || "") === old.key)
    Object.assign(o, { vendor: z.vendor, model: z.model });
  o.hiddenPairs = (o.hiddenPairs || []).filter(
    (k) => k !== identity(z.vendor, z.model),
  );
  update54(o, b);
}
function mappingEditor54(f, c, parent) {
  const org = () =>
    D().orgs.find((o) => norm(o.ngo) === norm(f.elements.ngo.value));
  const host = $("mappings54");
  function add(m) {
    const row = document.createElement("fieldset");
    row.className = "map54";
    row.innerHTML =
      field("owner54", "PM", m.pm, "text", false) +
      field("state54", "State", m.state, "text", false) +
      field("vendor54", "Vendor", m.vendor, "text", false).replace(
        "<input ",
        '<input list="vendorList54" ',
      ) +
      pick("model54", "Meal model", ["", ...models], m.model) +
      '<button type="button" class="sub">Remove assignment</button>';
    row.querySelector("button").onclick = () => {
      if (host.children.length > 1) row.remove();
      refresh();
    };
    host.append(row);
    refresh();
  }
  function refresh() {
    for (const row of host.children)
      row.querySelector("button").hidden = host.children.length === 1;
  }
  for (const m of links54(c, org())) add(m);
  $("another54").onclick = () => {
    const last = read().at(-1);
    add({ ...last, vendor: "" });
    host.lastChild.querySelector("[name=vendor54]").focus();
  };
  if (!c)
    f.elements.ngo.addEventListener("change", () => {
      if (host.children.length === 1) {
        const m = links54(null, org())[0];
        host.firstChild.querySelectorAll("input,select").forEach((el, i) => {
          if (!el.value) el.value = m[mapKeys54[i]];
        });
      }
    });
  function read() {
    return [...host.children].map((row) =>
      Object.fromEntries(
        mapKeys54.map((k, i) => [
          k,
          row.querySelectorAll("input,select")[i].value.trim(),
        ]),
      ),
    );
  }
  return read;
}
function uploadCSV() {
  pop(
    "Import NGOs and centres into " + regions[r],
    '<p class="quiet">One row per centre assignment. Repeat the centre for another vendor, PM, state or meal model. Blank fields keep existing details.</p>' +
      btn("Download CSV template", "templateCSV()", "sub light") +
      '<input id="file" type="file" accept=".csv,text/csv"><div id="preview"></div><div class="actions">' +
      btn("Cancel", "modal.close()") +
      '<button class="rose" id="importBtn" disabled>Import</button></div>',
  );
  const f = $("file"),
    p = $("preview"),
    button = $("importBtn"),
    b = D();
  let version = 0,
    plan;
  f.onchange = async () => {
    const n = ++version;
    button.disabled = true;
    p.textContent = "";
    plan = null;
    if (!f.files[0]) return;
    try {
      const data = readCSV(await f.files[0].text());
      if (n !== version) return;
      if (!data.length) throw Error("Empty CSV");
      const headers = data[0].map((x) => norm(x).replace(/[^a-z]/g, "")),
        pos = (...keys) => headers.findIndex((x) => keys.includes(x));
      let cols = [
        pos("centre", "centrename", "center", "centername"),
        pos("ngo", "ngoname", "organisation", "organization"),
        pos("pm", "pmname", "portfoliomanager"),
        pos("state", "stateut", "centrestate"),
        pos("vendor", "vendormapped"),
        pos("mealmodel", "model"),
        pos("lastvisited", "visitdate"),
      ];
      const named = cols[0] >= 0 && cols[1] >= 0;
      if (named) data.shift();
      else if (
        cols.some((x) => x >= 0) ||
        headers.length < 2 ||
        headers.length > 7
      )
        throw Error("Use Centre name and NGO name as headers.");
      else cols = cols.map((_, i) => i);
      if (!data.length) throw Error("No rows found.");
      const copy = structuredClone(b),
        orgs = new Map(copy.orgs.map((o) => [norm(o.ngo), o])),
        centres = new Map(copy.centres.map((c) => [norm(c.name), c])),
        groups = new Map(),
        touched = new Set(),
        affected = new Set();
      const dated64=[];
      let repeats = 0,
        total = 0,
        existing = 0;
      for (const [j, row] of data.entries()) {
        const [name, ngo, pm, state, vendor, model, date] = cols.map(
            (i) => row[i] || "",
          ),
          line = "Row " + (j + (named ? 2 : 1)) + " · ";
        if (!ngo || row.length !== headers.length)
          throw Error(line + "Check NGO name and column count.");
        const key = norm(ngo),
          ck = norm(name);
        if (!orgs.has(key)) {
          const o = { id: uid(), ngo, history: [] };
          orgs.set(key, o);
          copy.orgs.push(o);
        }
        const o = orgs.get(key);
        touched.add(o);
        if (date) {
          if (
            !/^\d{4}-\d\d-\d\d$/.test(date) ||
            !Number.isFinite(Date.parse(date)) ||
            addDays(date, 0) !== date ||
            date > istToday()
          )
            throw Error(line + "Use YYYY-MM-DD, today or earlier.");
          dated64.push({o,date,name,state,line})
        }
        const meal = model ? models.find((x) => norm(x) === norm(model)) : "";
        if (model && !meal)
          throw Error(line + "Choose Raw material, Cooked meal or Subgrant.");
        const m = {
          pm,
          state: state ? canonicalState(state) : "",
          vendor,
          model: meal,
        };
        if (!name) {
          for (const k of mapKeys54)
            if (m[k]) {
              o[k] = m[k];
              if (k !== "state")
                for (const c of copy.centres.filter(
                  (c) => norm(c.ngo) === key && c.mappings,
                ))
                  set54(
                    c,
                    c.mappings.map((row) => ({ ...row, [k]: m[k] })),
                  );
            }
          continue;
        }
        let c = centres.get(ck);
        if (c && norm(c.ngo) !== key)
          throw Error(line + "Centre already belongs to another NGO: " + name);
        if (!c) {
          c = { id: uid(), ngo: o.ngo, name, history: [] };
          copy.centres.push(c);
          centres.set(ck, c);
        } else if (!groups.has(c)) existing++;
        if (!groups.has(c)) groups.set(c, { o, rows: [] });
        groups.get(c).rows.push(m);
        affected.add(o);
      }
      for (const [c, { o, rows }] of groups) {
        const before = links54(c, o),
          out = [];
        if (rows.every((m) => mapKeys54.every((k) => !m[k]))) {
          total += before.length;
          repeats += rows.length - 1;
          continue;
        }
        for (const m of rows) {
          const matches = before.filter((a) =>
            mapKeys54.every((k) => !m[k] || norm(m[k]) === norm(a[k])),
          );
          const bases = matches.length
            ? matches
            : before.length === 1
              ? before
              : [{}];
          for (const base of bases)
            out.push(
              Object.fromEntries(
                mapKeys54.map((k) => [k, m[k] || base[k] || ""]),
              ),
            );
        }
        if (before.length > 1 && rows.length === 1) out.push(...before);
        set54(c, out);
        repeats += Math.max(0, rows.length - c.mappings.length);
        total += c.mappings.length;
      }
      for (const o of affected) update54(o, copy);
      for(const {o,date,name,state,line} of dated64){
       const kids=copy.centres.filter(c=>norm(c.ngo)===norm(o.ngo))
       const c=name?centres.get(norm(name)):kids.length===1?kids[0]:null
       if(!c&&kids.length)throw Error(line+'Choose a centre for this visit date.')
       const states=c?unique(links54(c,o).map(m=>m.state||o.state)):[]
       const location=states.length===1?states[0]:state?canonicalState(state):o.state||''
       if(states.length>1&&!states.includes(location))throw Error(line+'Choose a state for this visit.')
       if(o.visits?.some(t=>t.date===date&&(!t.state||!location||norm(t.state)===norm(location))&&(t.centreId?t.centreId===c?.id:norm(t.centre||'')===norm(c?.name||'')||(!t.centre&&kids.length===1))))continue
       ;(o.visits??=[]).push({id:uid(),date,by:'Imported',centre:c?.name||'',centreId:c?.id||'',state:location,note:'',status:'None',acted:'',closedBy:'',outcome:''})
      }
      plan = copy;
      p.innerHTML =
        "<p>" +
        touched.size +
        " NGOs · " +
        groups.size +
        " centres · " +
        total +
        " assignments</p><small>" +
        existing +
        " existing centres · " +
        repeats +
        " repeated rows · 0 invalid</small>" +
        (existing
          ? "<p>Existing centres will use the supplied assignments. Notes and visits stay in place.</p>"
          : "") +
        [...groups.keys()]
          .slice(0, 3)
          .map(
            (c) =>
              '<div class="quiet">' +
              esc(c.name) +
              " — " +
              esc(c.ngo) +
              "</div>",
          )
          .join("");
      button.disabled = false;
    } catch (err) {
      p.textContent = err.message;
    }
  };
  button.onclick = () => {
    if (!plan || D() !== b) return;
    button.disabled = true;
    Object.assign(b, plan);
    modal.close();
    go(r, 1);
    notify("Directory imported");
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
    all = db.flatMap((b, i) => i===2?[]:[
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
              [c.ngo,c.name,city68(c,b.orgs.find(o=>o.ngo===c.ngo))].filter(Boolean).join(" · "),
              [
                ...Object.values(c.profile69||{}),
                c.founder?.name,
                c.founder?.text,
                ...(c.mappings || []).map(desc54),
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
  $("term").oninput = () =>
    animatedFilter52(() => {
      $("results").innerHTML =
        all
          .filter(([i, id, s, t]) =>
            matches68($("term").value,[regions[i],s,t].join(" ")),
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
    });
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
              : match.due
                ? "Due " +
                  match.due +
                  (match.dueTime
                    ? " · " + priorityTime(match.dueTime) + " IST"
                    : "")
                : "Open",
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
    $("ask").classList.add("busy");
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

function quickLog(orgId = "") {
  pop(
    "General notes",
    '<form id="chatNote">' +
      (scopeAll
        ? pick("region", "Region", regions.slice(0, 2), regions[r])
        : "<small>" + regions[r] + "</small>") +
      '<div id="chatLines"></div><div class="compose52"><div id="photo52"></div><div id="chips52"></div><div class="composer46"><button type="button" id="camera52" aria-label="Attach photo">📷</button><textarea rows="1" required name="text" aria-label="General note" placeholder="What happened?"></textarea>' +
      voiceBtn("chatNote") +
      '<button class="rose" aria-label="Save note">' +
      icon('<path d="M12 21V4M5 11l7-7 7 7"/>') +
      '</button></div><small role="status" id="noteStatus"></small></div></form>',
  );
  const f = $("chatNote"),
    input = f.elements.text,
    idx = () => (scopeAll ? regions.indexOf(f.elements.region.value) : r);
  const ctl = quickControls(
    $("chips52"),
    input,
    idx,
    orgId ? { org: orgId, text: "" } : null,
  );
  const pic = photoInput52($("photo52"), f.querySelector(".rose"));
  $("camera52").innerHTML = icon(
    '<path d="M3 7h4l2-3h6l2 3h4v13H3Z"/><circle cx="12" cy="13" r="4"/>',
  );
  $("camera52").onclick = pic.open;
  function show() {
    const entries = db[idx()].notes
      .filter((n) => n.p === -1)
      .slice(0, 12)
      .reverse();
    $("chatLines").innerHTML =
      entries
        .map(
          (n) =>
            '<div class="bubble46"><small>' +
            esc([n.by, date(n.d), clock(n.d)].filter(Boolean).join(" · ")) +
            "</small><p>" +
            esc(n.text) +
            "</p>" +
            noteExtras52(db[idx()], n) +
            btn("Edit", "editQuick52(" + idx() + ",'" + n.id + "')", "edit52") +
            "</div>",
        )
        .join("") || '<p class="soft">No notes yet.</p>';
    $("chatLines").scrollTop = $("chatLines").scrollHeight;
  }
  if (scopeAll)
    f.elements.region.onchange = () => {
      ctl.reset();
      show();
    };
  const voice = f.querySelector(".voiceBtn");
  voice.innerHTML = mic;
  voice.setAttribute("aria-label", "Voice note");
  input.oninput = () => {
    input.style.height = "auto";
    input.style.height = Math.min(140, input.scrollHeight + 4) + "px";
  };
  f.onsubmit = async (e) => {
    e.preventDefault();
    const text = input.value.trim();
    if (!text || failure) {
      if (failure) $("noteStatus").textContent = failure;
      return;
    }
    if (pic.busy()) return;
    const b = db[idx()];
    const n = {
      id: uid(),
      d: Date.now(),
      by: viewer,
      title: "",
      p: -1,
      text,
      photo: pic.get(),
    };
    b.notes.unshift(n);
    linkQuick(b, n, ctl.get());
    input.value = "";
    pic.reset();
    ctl.reset();
    modal.dataset.changed = "";
    input.oninput();
    show();
    reveal($("chatLines").lastElementChild);
    render();
    input.focus();
    const label = $("noteStatus");
    label.textContent = "Saving…";
    await pending;
    label.textContent = failure || "✓ Saved";
  };
  input.onkeydown = (e) => {
    if (
      e.key === "Enter" &&
      !e.shiftKey &&
      !e.isComposing &&
      innerWidth > 760
    ) {
      e.preventDefault();
      f.requestSubmit();
    }
  };
  show();
  input.focus();
}
async function usage46() {
  pop("Workspace storage", '<div id="used46">Checking saved records…</div>');
  const target = $("used46");
  try {
    await pending;
    const { usage } = await api("storage", { scope: "shared" });
    target.innerHTML =
      "<p><strong>Supabase PostgreSQL</strong></p>" +
      usage
        .map(
          ({ name, used, history }) =>
            '<div class="storage46"><strong>' +
            esc(name) +
            "</strong><p>" +
            (used / 1e6).toFixed(3) +
            " MB of saved records</p><small>" +
            Math.ceil(history / 1000) +
            " kB of retained edit history</small></div>",
        )
        .join("") +
      "<p>Audio stays on your device. Only inserted transcripts are saved.</p>" +
      "<small>These are approximate text sizes, not database disk usage. Check the Supabase dashboard for the actual plan quota and database size.</small>";
  } catch (e) {
    target.textContent = e.message;
  }
}
const prompts46 = [
  "Who is the founder, and what prompted them to start?",
  "When did the NGO start?",
  "Who does it serve?",
  "What did you notice that you liked?",
  "What would you copy if you started your own NGO?",
  "What’s one thing that makes this NGO special?",
];
function fieldGuide() {
  return (
    '<div class="record46">' +
    btn(
      mic +
        "<span>Record field notes<small>Up to 10 min per clip · Text only</small></span>",
      "openVoice(\'edit\')",
      "speak46",
    ) +
    '</div><details class="prompts46"><summary>Questions for the visit</summary>' +
    prompts46.map((s, i) => btn(esc(s), "usePrompt(" + i + ")")).join("") +
    "</details>"
  );
}
function usePrompt(j) {
  const input = $("edit").elements.note;
  input.value += (input.value.trim() ? "\n\n" : "") + prompts46[j] + "\n";
  input.dispatchEvent(new Event("input"));
  input.focus();
  input.scrollTop = input.scrollHeight;
  document.querySelector(".prompts46").open = false;
}
function visitState(i, o, t) {
  if (t.state) return t.state;
  const centres = db[i].centres.filter((c) => norm(c.ngo) === norm(o.ngo));
  const states = unique([o.state, ...values54(group54(o, db[i]), "state")]);
  return (
    centres.find((c) => c.name === t.centre)?.state ||
    (states.length === 1 ? states[0] : "")
  );
}
async function archive61() {
  const rows = partners()
    .flatMap(({ i, o }) =>
      visitList(o).map((t) => ({
        i,
        o,
        t,
        state: visitState(i, o, t) || "State missing",
      })),
    )
    .sort((a, b) => b.t.date.localeCompare(a.t.date));
  pop(
    "Field visits",
    '<div class="atlas46"><div class="line"><select aria-label="Period" id="period46"><option>All visits</option><option>This quarter</option><option>This month</option></select>' +
      btn("Field visit", "chooseVisit()", "rose") +
      '</div><div id="count46"></div><div id="india46"></div><select aria-label="Visit state" id="state46"></select><div id="list46"></div><small>Programme map · MapSVG via @svg-maps/india · <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>. State shading shows recorded visits.</small></div>',
  );
  const host = $("india46"),
    period = $("period46"),
    state = $("state46"),
    list = $("list46");
  const key = (s) =>
    norm(s).replace("pondicherry", "puducherry").replace(" & ", " and ");
  function paint() {
    const from = ["", quarterStart(), istToday().slice(0, 7) + "-01"][
        period.selectedIndex
      ],
      a = rows.filter((x) => x.t.date >= from),
      names = unique(a.map((x) => x.state));
    const prior = state.value;
    state.innerHTML = options(
      ["All states", ...names],
      names.includes(prior) ? prior : "All states",
    );
    const nOrgs = new Set(a.map((x) => x.o.id)).size;
    $("count46").textContent =
      a.length +
      (a.length === 1 ? " visit" : " visits") +
      " · " +
      nOrgs +
      (nOrgs === 1 ? " NGO" : " NGOs");
    for (const path of host.querySelectorAll("path")) {
      const name = path.querySelector("title").textContent,
        match = names.find((n) => key(n) === key(name));
      const n = match ? a.filter((x) => x.state === match).length : 0;
      path.style.fill = !n
        ? "#e0e5ea"
        : match === state.value
          ? "#80213c"
          : n > 4
            ? "#cc2348"
            : n > 1
              ? "#e95570"
              : "#fa97a6";
      path.style.cursor = match ? "pointer" : "default";
      path.onclick = () => {
        state.value = match || "All states";
        paint();
        reveal(list);
      };
    }
    const filtered = a.filter(
      (x) => !state.selectedIndex || x.state === state.value,
    );
    list.innerHTML =
      filtered.map(({ i, o, t }) => journalRow(i, o, t)).join("") ||
      '<p class="soft">No visits recorded in this period.</p>';
  }
  period.onchange = state.onchange = paint;
  paint();
  try {
    const xml = await (await fetch("./india.svg")).text();
    if (!host.isConnected) return;
    const svg = new DOMParser().parseFromString(
      xml,
      "image/svg+xml",
    ).documentElement;
    svg.querySelectorAll("circle").forEach((x) => x.remove());
    host.append(document.importNode(svg, true));
    paint();
    pulseState52(host, flashState52);
  } catch {
    host.textContent = "Map unavailable. Select a state below.";
  }
}
function drawDock() {
  let d = $("quickDock");
  if (!d) {
    d = document.createElement("div");
    d.id = "quickDock";
    $("workspace").append(d);
  }
  d.hidden = personal() || v === 2;
  d.innerHTML = [
    ["Today", "go(r,0)", "M3 10l9-7 9 7v11H3zM9 21v-8h6v8", 0],
    [
      "Visit log",
      "chooseVisit()",
      "M20 10c0 5-8 12-8 12S4 15 4 10a8 8 0 1 1 16 0M15 10a3 3 0 1 0-6 0 3 3 0 0 0 6 0",12,
    ],
    ["Notes", "quickLog()", "M4 20l1-5L17 3l4 4L9 19zM14 6l4 4"],
    [
      "NGOs",
      "go(r,1)",
      "M2 21h20M5 21V5h10v16M15 10h5v11M9 9h2M9 13h2M9 17h2",
      1,
    ],
    ["Ops", "go(r,4)", "M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z", 4],
  ]
    .map(([name, fn, path, num]) =>
      btn(
        icon('<path d="' + path + '"/>') + name,
        fn,
        v === num ? "current" : "",
      ),
    )
    .join("");
}
const still = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
function reveal(node) {
  if (node && !still())
    node.animate(
      [
        { opacity: 0.45, transform: "translateY(5px)" },
        { opacity: 1, transform: "translateY(0)" },
      ],
      { duration: 200, easing: "ease-out" },
    );
}
document.addEventListener(
  "click",
  (ev) => {
    if (still()) return;
    const el = ev.target.closest(
      "button,summary,select,input:not([type=hidden]),textarea,label",
    );
    if (!el || el.disabled) return;
    const rect = el.getBoundingClientRect(),
      x = ev.detail ? ev.clientX : rect.left + rect.width / 2,
      y = ev.detail ? ev.clientY : rect.top + rect.height / 2;
    const tab = el.closest("#tabs,.segments,.modes,.viewPick"),
      before = tab
        ?.querySelector(".active,.on,.chosen")
        ?.getBoundingClientRect();
    const target = el.closest("dialog") || document.body;
    const pulse = document.createElement("span");
    pulse.className = "tapWave";
    pulse.setAttribute("aria-hidden", "true");
    pulse.style.left = x + "px";
    pulse.style.top = y + "px";
    target.append(pulse);
    pulse.animate(
      [
        { opacity: 0.35, transform: "translate(-50%,-50%) scale(.3)" },
        { opacity: 0, transform: "translate(-50%,-50%) scale(1.3)" },
      ],
      { duration: 255, easing: "ease-out" },
    ).onfinish = () => pulse.remove();
    if (el.matches("button,summary"))
      el.animate(
        [{ scale: ".975" }, { scale: "1.012", offset: 0.7 }, { scale: "1" }],
        { duration: 175 },
      );
    const selector = tab?.matches("#tabs")
      ? "#tabs .active"
      : tab?.matches(".segments")
        ? ".segments .on"
        : tab?.matches(".modes")
          ? ".modes .on"
          : ".viewPick .chosen";
    requestAnimationFrame(() => {
      if (tab || el.closest("#quickDock") || el.closest("#side"))
        reveal($("page"));
      const next = tab && document.querySelector(selector);
      if (before && next) {
        const after = next.getBoundingClientRect();
        if (after.left !== before.left || before.top !== after.top) {
          const line = document.createElement("span");
          line.className = "tabGlide";
          document.body.append(line);
          line.animate(
            [before, after].map((b, i) => ({
              left: b.left + "px",
              top: b.bottom - 3 + "px",
              width: b.width + "px",
              opacity: i ? 0.25 : 0.9,
            })),
            { duration: 210, easing: "ease-out" },
          ).onfinish = () => line.remove();
        }
      }
    });
  },
  true,
);
// Derive one linked row per topic and source. Never send a note to a provider for classification.
const routeTitles = {
  cost: "Purchase orders",
  feedback: "Vendor feedback",
  bid: "Rebidding",
  compliance: "Compliance",
};
function supplier53(t) {
  return (
    /\b(want|wants|requested|request|need|needs|asked for|change|replace|switch|chahiye)\b/.test(
      t,
    ) &&
    /\b(rice|ration|dal|supplier|vendor|atta|material|grain|menu|vegetables|milk|delivery|meals?)\b/.test(
      t,
    ) &&
    !/\b(no change|no need|doesn t want|don t want|not required)\b/.test(t)
  );
}
function detectTopics(text) {
  const hits = {};
  for (const clause of text.split(
    /(?:[;!?।\n]|\.(?:\s+|$)|,\s+|\s+(?:and|but|also|aur)\s+(?=(?:the )?(?:vendor|supplier|cost|po\b|mou|addend|rebid|purchase|compliance)))/i,
  )) {
    const raw = clause.trim(),
      s = norm(raw).replace(/[’']/g, "").replace(/[-_]/g, " ");
    if (
      !s ||
      /\b(no (?:issues?|problems?|concerns?) (?:with|on)|nothing pending|no pending|no action needed)\b/.test(
        s,
      )
    )
      continue;
    const hasCost = /\bcost\s*(?:id|ids|i d)\b/.test(s);
    const po = /\b(?:p\s*o|purchase orders?)\b/.test(s);
    const vendor =
      /\b(vendors?|suppliers?|supply|delivery|deliveries|ration|raw material|caterer)\b/.test(
        s,
      );
    const issue =
      /\b(issue|issues|late|wrong|poor|delayed|delays?|short|damaged|bad|problem|quality|complaint|shortage|missing|pending|mismatch|pricing|price|rate|expensive|blocked|stuck|failed|didnt|wasnt|not|nahi|nhi|kharab|feedback|resolved|fixed)\b/.test(
        s,
      );
    const add = (key) => {
      (hits[key] ??= []).push(raw);
    };
    if (hasCost || po) add("cost");
    if (
      (vendor || po) &&
      issue &&
      !/\bno (issues?|problems?|complaints?)\b/.test(s)
    )
      add("feedback");
    if (
      /\b(?:re\s*bid(?:ding|s)?|fresh (?:bid|tender)|re\s*tender(?:ing)?)\b/.test(
        s,
      ) &&
      !/\b(no|not|dont|doesnt) (?:need |want |require )?(?:a )?re\s*bid|not required|no need/.test(
        s,
      )
    )
      add("bid");
    if (
      /\b(addend(?:um|ums|a)|m\s*o\s*u(?:s)?|compliance|agreement|fuc|utili[sz]ation certificate|audit documents?|legal paperwork)\b/.test(
        s,
      )
    )
      add("compliance");
  }
  if (!hits.feedback && supplier53(tokens52(text)))
    hits.feedback = [text.trim()];
  return Object.fromEntries(
    Object.entries(hits).map(([k, parts]) => [k, parts.join(" · ")]),
  );
}
function routePreview(input, link, enabled = () => true) {
  const el = document.createElement("div");
  el.className = "routePreview";
  input.closest("label").after(el);
  const skip = new Set(Array.isArray(link?.skipTopics) ? link.skipTopics : []);
  function paint() {
    const topics = enabled() ? Object.keys(detectTopics(input.value)) : [];
    el.hidden = !topics.length;
    el.innerHTML = topics.length
      ? "<small>Also in Operations · Tap to change</small>" +
        topics
          .map(
            (k) =>
              '<button type="button" aria-pressed="' +
              !skip.has(k) +
              '" data-route="' +
              k +
              '">' +
              (skip.has(k) ? "" : "✓ ") +
              (k === "feedback" && supplier53(tokens52(input.value))
                ? "Supplier request"
                : routeTitles[k]) +
              "</button>",
          )
          .join("")
      : "";
  }
  el.onclick = (e) => {
    const k = e.target.dataset.route;
    if (k) {
      if (skip.has(k)) skip.delete(k);
      else skip.add(k);
      paint();
    }
  };
  input.addEventListener("input", paint);
  paint();
  return { paint, skip: () => [...skip] };
}
function routeWork(b, c, h, remove = false) {
  const o =
    b.orgs.find((x) => x.id === c.id) ||
    b.orgs.find((x) => norm(x.ngo) === norm(c.ngo));
  if (!o) return;
  const source = c.id + "_" + (h.id || h.d),
    hits = remove
      ? {}
      : h.quickId && Array.isArray(h.routes)
        ? Object.fromEntries(
            h.routes
              .filter((k) => Object.hasOwn(routeTitles, k))
              .map((k) => [k, h.text]),
          )
        : detectTopics(h.text || h.note || "");
  for (const k of Array.isArray(h.skipTopics) ? h.skipTopics : [])
    delete hits[k];
  const date = h.date || new Date(h.d + 19800000).toISOString().slice(0, 10);
  const centre = c === o ? h.centre || "" : c.name;
  const labels = [];
  for (const k of ["compliance", "bid", "feedback"]) {
    const field = k === "feedback" ? "vendors" : "logs",
      rows = b[field] || [];
    const index = rows.findIndex(
      (x) => x.noteSource === source && (field === "vendors" || x.kind === k),
    );
    const old = rows[index];
    if (!hits[k]) {
      if (old && !old.managed) rows.splice(index, 1);
      continue;
    }
    if (old?.managed) continue;
    const text = (centre ? centre + " · " : "") + hits[k];
    const base = {
      id: old?.id || uid(),
      ngo: o.ngo,
      noteSource: source,
      link: o.id,
    };
    const row =
      k === "feedback"
        ? {
            ...base,
            vendor: feedbackVendor54(o, b, centre, text),
            feedback: text,
            date,
            status:
              /\b(resolved|fixed|sorted)\b/i.test(text) &&
              !/\b(not|never|yet|isn.t|hasn.t)\b/i.test(text)
                ? "Resolved"
                : "Open",
            category: "",
            centre,
            state: o.state || "",
          }
        : k === "bid"
          ? {
              ...base,
              kind: k,
              reason: text,
              submitted: "",
              out: "No",
              done: "No",
            }
          : { ...base, kind: k, follow: text, date };
    if (old) Object.assign(old, row);
    else (b[field] ??= []).push(row);
    labels.push(routeTitles[k]);
  }
  const reports = o.costReports || [];
  const other = reports.filter((x) => x.source !== source);
  if (hits.cost) {
    other.unshift({
      source,
      date,
      text: (centre ? centre + " · " : "") + hits.cost,
    });
    if (o.hideCost) o.hideCost = false;
    labels.push(routeTitles.cost);
  }
  if (reports.length || other.length) o.costReports = other;
  if (labels.length && !h.quickId) notify("Linked to " + labels.join(" · "));
}

// Store-only ZIP for the phone. No third-party upload or server-side file.
function bundle(files) {
  const encoder = new TextEncoder(),
    parts = [],
    central = [];
  let pos = 0;
  const header = (...fields) => {
    const bytes = new Uint8Array(
        fields.reduce((n, x) => n + (Array.isArray(x) ? 4 : 2), 0),
      ),
      view = new DataView(bytes.buffer);
    let at = 0;
    for (const x of fields)
      if (Array.isArray(x)) {
        view.setUint32(at, x[0], true);
        at += 4;
      } else {
        view.setUint16(at, x, true);
        at += 2;
      }
    return bytes;
  };
  const crcTable = Array.from({ length: 256 }, (_, c) => {
    for (let i = 0; i < 8; i++) c = (c >>> 1) ^ (c & 1 ? 0xedb88320 : 0);
    return c;
  });
  for (const [path, content] of Object.entries(files)) {
    const name = encoder.encode(path),
      data = encoder.encode(content);
    let c = -1;
    for (const b of data) c = (c >>> 8) ^ crcTable[(c ^ b) & 255];
    const common = [
      20,
      2048,
      0,
      0,
      33,
      [~c],
      [data.length],
      [data.length],
      name.length,
      0,
    ];
    const local = header([0x04034b50], ...common);
    parts.push(local, name, data);
    central.push(
      header([0x02014b50], 20, ...common, 0, 0, 0, [0], [pos]),
      name,
    );
    pos += local.length + name.length + data.length;
  }
  const count = central.length / 2;
  return new Blob(
    [
      ...parts,
      ...central,
      header(
        [0x06054b50],
        0,
        0,
        count,
        count,
        [central.reduce((n, x) => n + x.length, 0)],
        [pos],
        0,
      ),
    ],
    { type: "application/zip" },
  );
}
function analysisFiles(snap) {
  const files = { "workspace.json": JSON.stringify(snap, null, 2) },
    tables = {};
  const row = (table, obj) => (tables[table] ??= []).push(obj);
  const cell = (x) => {
    const s =
      typeof x === "object" && x !== null ? JSON.stringify(x) : String(x ?? "");
    return (
      '"' +
      (/^(?:[\t\r\n]|\s*[=+@-])/.test(s) ? "'" : "") +
      s.replaceAll('"', '""') +
      '"'
    );
  };
  snap.regions.forEach((b, i) => {
    const region = regions[i];
    if (b.goal || b.purpose)
      row("goals", {
        region,
        goal: b.goal,
        purpose: b.purpose,
      });
    for (const group of ["orgs", "centres"]) {
      for (const rec of b[group]) {
        const { visits, history, costReports, founder, ...rest } = rec;
        row(group === "orgs" ? "ngos" : "centres", {
          region,
          ...rest,
          mappings: undefined,
          head: founder?.name,
          context: founder?.text,
        });
        const base = {
          region,
          parentID: rec.id,
          ngo: rec.ngo,
          centreName: rec.name,
        };
        if (group === "centres")
          for (const m of links54(
            rec,
            b.orgs.find((o) => norm(o.ngo) === norm(rec.ngo)),
          ))
            row("centre_assignments", { ...base, ...m });
        for (const entry of history)
          row("directory_notes", {
            ...base,
            ...entry,
            photo: undefined,
            hasPhoto: entry.photo ? "Yes" : "",
            recorded: new Date(entry.d).toISOString(),
          });
        for (const entry of visits || [])
          row("visits", {
            ...base,
            ...entry,
            photo: undefined,
            hasPhoto: entry.photo ? "Yes" : "",
          });
        for (const entry of costReports || [])
          row("purchase_order_notes", { ...base, ...entry });
      }
    }
    for (const key of ["priorities", "notes", "tasks", "schools"])
      for (const x of b[key] || []) {
        const { photo, ...values } = x;
        row(key, { region, ...values, ...(photo ? { hasPhoto: "Yes" } : {}) });
      }
    for (const k of groups.flat())
      for (const x of asRows(k, b)) row(k, { region, ...x });
  });
  for (const [name, rows] of Object.entries(tables)) {
    const keys = [...new Set(rows.flatMap(Object.keys))];
    files[name + ".csv"] =
      "\ufeff" +
      [
        keys.map(cell).join(","),
        ...rows.map((x) => keys.map((k) => cell(x[k])).join(",")),
      ].join("\r\n");
  }
  return files;
}
function allData() {
  if (!admin) return;
  pop(
    "Download all data",
    '<form id="allExport"><p>Both regions, including unmasked contacts, notes, operations, visits, schools and retained edit history. Keep this ZIP private.</p><label class="privateChoice"><input type="checkbox" name="privateData">Include People and Personal in the JSON</label>' +
      field("pass", "Combined password", "", "password") +
      '<p role="alert"></p><button class="rose">Download ZIP</button></form>',
  );
  const f = $("allExport");
  f.onsubmit = async (e) => {
    e.preventDefault();
    const action = f.querySelector("button");
    action.disabled = true;
    action.textContent = "Preparing…";
    try {
      await pending;
      if (failure) throw Error(failure);
      const snap = await api("snapshot", { pass: f.elements.pass.value });
      f.elements.pass.value = "";
      snap.exported = new Date().toISOString();
      snap.regionOrder = regions.slice(0, 2);
      snap.edits = (await api("history", { scope: "shared" })).events;
      if (f.elements.privateData.checked) {
        snap.private = (await api("read", { scope: "private" })).data;
        snap.privateEdits = (await api("history", { scope: "private" })).events;
      }
      if (!modal.open || !f.isConnected) return;
      const a = document.createElement("a");
      a.download = "DFP-data-" + istToday() + ".zip";
      a.href = URL.createObjectURL(bundle(analysisFiles(snap)));
      document.body.append(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 60000);
      modal.close();
    } catch (err) {
      f.querySelector("[role=alert]").textContent = err.message;
      action.disabled = false;
      action.textContent = "Download ZIP";
    }
  };
}

// Shared regional quick notes. Matching never transmits a draft to an AI service.
const tokens52 = (s) =>
  " " +
  String(s || "")
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[^\p{L}\p{M}\p{N}]+/gu, " ")
    .trim() +
  " ";
function suggest52(b, text) {
  const t = tokens52(text),
    orgs = b.orgs,
    names = new Map();
  for (const o of orgs) names.set(o.id, [o.ngo]);
  for (const c of b.centres) {
    const o = orgs.find((x) => norm(x.ngo) === norm(c.ngo));
    if (o) names.get(o.id).push(c.name);
  }
  const hits = [];
  for (const [id, labels] of names)
    for (const label of labels) {
      const name = tokens52(label);
      if (
        name.trim().length < 3 ||
        /^(school|centre|center|hostel|ngo|foundation|trust|home|residential|primary school)$/i.test(
          name.trim(),
        )
      )
        continue;
      const pos = t.indexOf(name);
      if (pos >= 0) hits.push({ id, pos, end: pos + name.length });
    }
  const ids = [
    ...new Set(
      hits
        .filter(
          (h) =>
            !hits.some(
              (a) =>
                a.pos <= h.pos &&
                a.end >= h.end &&
                (a.pos < h.pos || a.end > h.end),
            ),
        )
        .map((h) => h.id),
    ),
  ];
  const request = supplier53(t);
  const topics = Object.keys(detectTopics(text));
  if (request && !topics.includes("feedback")) topics.push("feedback");
  const interaction = /\bfounder\b/.test(t)
    ? "Founder conversation"
    : /\b(principal|headmaster|headmistress)\b/.test(t)
      ? "School head"
      : /\b(call|called|phone)\b/.test(t)
        ? "Phone call"
        : /\b(met|meeting)\b/.test(t)
          ? "Meeting"
          : "";
  const feedback =
    /\b(ration|rice|food|meal|meals)\b/.test(t) &&
    /\b(quality|good|bad|happy|poor|excellent)\b/.test(t)
      ? /\b(ration|rice)\b/.test(t)
        ? "Ration quality"
        : "Meal quality"
      : /\bfeedback\b/.test(t)
        ? "Feedback"
        : "";
  return {
    org: ids.length === 1 ? ids[0] : "",
    ambiguous: ids.length > 1,
    interaction,
    feedback,
    request,
    topics,
  };
}
function quickControls(host, input, idx, prior) {
  let manual = {},
    switches = {},
    lastRegion = idx();
  if (prior) {
    manual = {
      org: prior.org || "",
      interaction: prior.interaction || "",
      feedback: prior.feedback || "",
    };
    const old = suggest52(db[idx()], prior.text);
    for (const k of new Set([...old.topics, ...(prior.routes || [])]))
      if (old.topics.includes(k) !== (prior.routes || []).includes(k))
        switches[k] = (prior.routes || []).includes(k);
  }
  function get() {
    const b = db[idx()],
      guess = suggest52(b, input.value);
    const org = manual.org ?? guess.org,
      enabled = !!b.orgs.find((o) => o.id === org);
    return {
      org: enabled ? org : "",
      interaction: manual.interaction ?? guess.interaction,
      feedback: manual.feedback ?? guess.feedback,
      routes: enabled
        ? Object.keys(routeTitles).filter(
            (k) => switches[k] ?? guess.topics.includes(k),
          )
        : [],
      guess,
    };
  }
  function chip(key, list, current, empty) {
    return (
      '<label class="chip52 ' +
      (current ? "filled52" : "") +
      '"><span>' +
      esc(list.find(([k]) => k === current)?.[1] || empty) +
      ' ▾</span><select aria-label="' +
      esc(empty) +
      '" data-sel="' +
      key +
      '"><option value="">' +
      esc(empty) +
      "</option>" +
      list
        .map(
          ([k, t]) =>
            '<option value="' +
            esc(k) +
            '" ' +
            (k === current ? "selected" : "") +
            ">" +
            esc(t) +
            "</option>",
        )
        .join("") +
      "</select></label>"
    );
  }
  function paint() {
    const b = db[idx()],
      a = get(),
      g = a.guess;
    const labels = (list) => list.map((x) => [x, x]);
    const orgs = b.orgs
      .slice()
      .sort((a, b) => a.ngo.localeCompare(b.ngo))
      .map((o) => [o.id, o.ngo]);
    host.innerHTML =
      chip(
        "org",
        orgs,
        a.org,
        g.ambiguous ? "Choose one NGO" : "General only",
      ) +
      (a.org
        ? chip(
            "interaction",
            labels([
              "Founder conversation",
              "School head",
              "Phone call",
              "Meeting",
              "Field visit",
            ]),
            a.interaction,
            "Interaction",
          ) +
          chip(
            "feedback",
            labels([
              "Ration quality",
              "Meal quality",
              "Delivery",
              "Feedback",
              "Best practices",
            ]),
            a.feedback,
            "Feedback type",
          ) +
          Object.entries(routeTitles)
            .filter(([k]) => g.topics.includes(k) || switches[k] !== undefined)
            .map(
              ([k, title]) =>
                '<button type="button" class="chip52" aria-pressed="' +
                a.routes.includes(k) +
                '" data-link="' +
                k +
                '">' +
                (a.routes.includes(k) ? "✓ " : "") +
                (k === "feedback" && g.request ? "Supplier request" : title) +
                "</button>",
            )
            .join("") +
          chip(
            "more",
            Object.entries(routeTitles).filter(([k]) => !a.routes.includes(k)),
            "",
            "Operations",
          )
        : "");
  }
  host.onchange = (e) => {
    const k = e.target.dataset.sel;
    if (!k) return;
    if (k === "more") {
      if (e.target.value) switches[e.target.value] = true;
    } else manual[k] = e.target.value;
    paint();
  };
  host.onclick = (e) => {
    const k = e.target.dataset.link;
    if (k) {
      switches[k] = !get().routes.includes(k);
      paint();
    }
  };
  input.addEventListener("input", paint);
  function reset() {
    manual = {};
    switches = {};
    lastRegion = idx();
    paint();
  }
  paint();
  return { get, reset, paint };
}
function linkQuick(b, n, a) {
  const prev = b.orgs.find((o) => o.id === n.org);
  if (prev) {
    const h = prev.history.find((h) => h.quickId === n.id);
    if (h && a?.org !== prev.id) routeWork(b, prev, h, true);
    prev.history = prev.history.filter((h) => h.quickId !== n.id);
  }
  if (!a) return;
  const o = b.orgs.find((o) => o.id === a.org);
  Object.assign(n, {
    org: o?.id || "",
    interaction: o ? a.interaction : "",
    feedback: o ? a.feedback : "",
    routes: o ? a.routes : [],
    quick: true,
  });
  if (!o) return;
  const h = {
    id: n.id,
    quickId: n.id,
    text: n.text,
    d: n.d,
    by: n.by || viewer,
    kind:
      n.feedback === "Best practices"
        ? "Best practices"
        : n.feedback
          ? "Feedback"
          : n.interaction
            ? "Leadership interaction"
            : "Note",
    interaction: n.interaction,
    feedback: n.feedback,
    routes: n.routes,
  };
  o.history.unshift(h);
  routeWork(b, o, h);
  remember52(db.indexOf(b), o.id);
}
function photo52(n) {
  return typeof n?.photo === "string" &&
    /^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(n.photo)
    ? '<img class="snap52" loading="lazy" alt="Photo attached to note" src="' +
        n.photo +
        '">'
    : "";
}
function noteExtras52(b, n) {
  return (
    '<small class="meta52">' +
    esc(
      [
        b.orgs.find((o) => o.id === n.org)?.ngo,
        n.interaction,
        n.feedback,
        ...(Array.isArray(n.routes) ? n.routes : []).map((k) => routeTitles[k]),
      ]
        .filter(Boolean)
        .join(" · "),
    ) +
    "</small>" +
    photo52(n)
  );
}
function photoInput52(host, send, initial = "") {
  let data = initial,
    busy = false;
  host.innerHTML = '<input type="file" accept="image/*" hidden><div></div>';
  const file = host.querySelector("input"),
    display = host.lastElementChild;
  function draw() {
    display.innerHTML = data
      ? photo52({ photo: data }) + '<button type="button">Remove photo</button>'
      : "";
    if (data)
      display.querySelector("button").onclick = () => {
        data = "";
        draw();
      };
  }
  draw();
  file.onchange = async () => {
    const f = file.files[0];
    if (!f) return;
    file.value = "";
    if (
      !confirm(
        "Photos are shared with anyone who can open this region. Only add a photo you have permission to share, without identifiable children or personal details.",
      )
    )
      return;
    busy = send.disabled = true;
    let bitmap;
    try {
      bitmap = await createImageBitmap(f);
      const c = document.createElement("canvas");
      for (let edge = 900; edge >= 200; edge = Math.floor(edge * 0.77)) {
        const scale = Math.min(1, edge / Math.max(bitmap.width, bitmap.height));
        c.width = Math.max(1, Math.round(bitmap.width * scale));
        c.height = Math.max(1, Math.round(bitmap.height * scale));
        c.getContext("2d").drawImage(bitmap, 0, 0, c.width, c.height);
        const jpg = c.toDataURL("image/jpeg", 0.72);
        if (jpg.length <= 65000 && jpg.startsWith("data:image/jpeg;base64,")) {
          data = jpg;
          draw();
          return;
        }
      }
      throw Error();
    } catch {
      alert("Couldn’t prepare that photo. Try a smaller JPEG or PNG.");
    } finally {
      bitmap?.close();
      busy = send.disabled = false;
    }
  };
  return {
    open: () => file.click(),
    get: () => data,
    busy: () => busy,
    reset: () => {
      data = "";
      draw();
    },
  };
}
function editQuick52(i, id) {
  const b = db[i],
    n = b.notes.find((n) => n.id === id);
  if (!n) return;
  form(
    "Edit note",
    field("title", "Title", n.title, "text", false) +
      field("text", "Note", n.text, "area") +
      '<div id="chips52"></div><div id="photo52"></div>' +
      btn(
        "Attach photo",
        "document.querySelector('#photo52 input').click()",
        "light",
      ),
    (z) => {
      if (!z.text || pic.busy()) return false;
      Object.assign(n, { title: z.title, text: z.text, photo: pic.get() });
      linkQuick(b, n, ctl.get());
    },
    () => {
      linkQuick(b, n, null);
      b.notes = b.notes.filter((x) => x.id !== id);
    },
  );
  const ctl = quickControls($("chips52"), $("edit").elements.text, () => i, n),
    pic = photoInput52($("photo52"), $("edit").querySelector(".rose"), n.photo);
}
function recent52(i) {
  try {
    return JSON.parse(
      localStorage.getItem("dfp-recent-" + viewer + "-" + i) || "[]",
    )
      .map((id) => db[i].orgs.find((o) => o.id === id))
      .filter(Boolean)
      .slice(0, 3);
  } catch {
    return [];
  }
}
function remember52(i, id) {
  if (!db[i]?.orgs.some((o) => o.id === id)) return;
  try {
    localStorage.setItem(
      "dfp-recent-" + viewer + "-" + i,
      JSON.stringify(
        [
          id,
          ...recent52(i)
            .map((o) => o.id)
            .filter((x) => x !== id),
        ].slice(0, 3),
      ),
    );
  } catch {}
}
function strip52(orgs) {
  const a = recent52(r).filter((o) => orgs.includes(o));
  return a.length && !filter
    ? '<div class="recent52"><small>Recent</small>' +
        a.map((o) => btn(esc(o.ngo), "story52('" + o.id + "')")).join("") +
        "</div>"
    : "";
}
function story52(id) {
  const b = D(),
    o = b.orgs.find((o) => o.id === id);
  if (!o) return;
  remember52(r, id);
  const items = [],
    add = (date, title, text, pic = "", sort = 0) => {
      if (date && text) items.push({ date, title, text, pic, sort });
    };
  for (const c of [o, ...childrenOf(o)])
    for (const h of c.history) {
      const n = h.quickId && b.notes.find((n) => n.id === h.quickId);
      add(
        new Date(h.d + 19800000).toISOString().slice(0, 10),
        [c !== o ? c.name : "", h.interaction, h.feedback || h.kind || "Note"]
          .filter(Boolean)
          .join(" · "),
        h.text,
        photo52(n || h),
        h.d,
      );
    }
  for (const t of o.visits || []) {
    add(
      t.date,
      ["Field visit", t.by, t.centre].filter(Boolean).join(" · "),
      t.note || "Visit recorded",
      photo52(t),
    );
    if (t.acted) add(t.acted, "Follow-up", t.outcome || "Marked as acted on");
  }
  for (const x of b.events || [])
    if (x.org === id)
      add(x.date, x.title || "Event", x.context || x.text || x.title);
  for (const x of b.vendors || [])
    if ((x.link === id || (!x.link && x.ngo === o.ngo)) && !x.noteSource)
      add(x.date, "Vendor feedback · " + x.vendor, x.feedback);
  for (const x of b.logs || [])
    if (x.link === id && !x.noteSource)
      add(
        x.date || x.submitted,
        kinds[x.kind]?.[0] || "Operations",
        x.follow || x.reason || x.title || x.text || x.notes,
      );
  items.sort((a, b) => b.date.localeCompare(a.date) || b.sort - a.sort);
  const kids = childrenOf(o);
  pop(
    o.ngo,
    '<div class="story52"><small>' +
      esc(
        [
          joined54(o, "pm"),
          orgStates(o).join(", "),
          joined54(o, "vendor"),
          joined54(o, "model"),
        ]
          .filter(Boolean)
          .join(" · "),
      ) +
      '</small><div class="storyActions">' +
      btn("Context & notes", "historyOf('" + id + "')", "rose") +
      btn("Visit", "visitForm(" + r + ",'" + id + "')", "light") +
      btn("Edit", "profile('" + id + "')", "light") +
      "</div>" +
      (kids.length
        ? "<details open><summary>" +
          kids.length +
          " centre" +
          (kids.length > 1 ? "s" : "") +
          "</summary>" +
          kids
            .map((c) =>
              btn(
                esc(c.name) + summary54(c, o),
                "historyOf('" + c.id + "')",
                "branch",
              ),
            )
            .join("") +
          "</details>"
        : "") +
      "<h3>Partnership history</h3>" +
      (items
        .map(
          (x) =>
            "<article><small>" +
            esc(x.date + " · " + x.title) +
            '</small><p class="body">' +
            esc(x.text) +
            "</p>" +
            x.pic +
            "</article>",
        )
        .join("") ||
        '<p class="soft">Your first note or visit will appear here.</p>') +
      "</div>",
  );
  modal.scrollTop = 0;
}
function shortcuts52(f) {
  const panel = f.due.closest(".priorityDeadlineFields"),
    bar = document.createElement("div");
  bar.className = "short52";
  panel.before(bar);
  const today = istToday(),
    friday = addDays(today, (5 - new Date(today).getUTCDay() + 7) % 7 || 7);
  for (const [label, date, time] of [
    ["Today, 5 pm", today, "17:00"],
    ["Tomorrow", addDays(today, 1), ""],
    ["Friday", friday, ""],
    ["Custom"],
  ]) {
    const b = document.createElement("button");
    b.type = "button";
    b.textContent = label;
    if (time && clockIST(Date.now()).slice(11) >= "17:00") {
      b.textContent = "Today";
      timeFallback();
    }
    function timeFallback() {
      b.dataset.untimed = "1";
    }
    b.onclick = () => {
      if (!date) {
        f.due.focus();
        try {
          f.due.showPicker();
        } catch {}
        return;
      }
      f.due.value = date;
      f.due.dispatchEvent(new Event("change"));
      f.dueTime.value = b.dataset.untimed ? "" : time;
      f.dueTime.dispatchEvent(new Event("change"));
      for (const btn of bar.children)
        btn.classList.toggle("selected52", btn === b);
    };
    bar.append(b);
  }
  panel.addEventListener("input", () =>
    bar.querySelector(".selected52")?.classList.remove("selected52"),
  );
}
let origin52,
  anchor52,
  flashState52 = "";
document.addEventListener(
  "click",
  (e) => {
    const b = e.target.closest("button,input,select,summary");
    if (b) {
      origin52 = { rect: b.getBoundingClientRect(), at: Date.now() };
      const row = b.closest("[data-org52],[data-pid],tr,.entry");
      if (row) anchor52 = row.dataset.org52 || row.dataset.pid || row.id || "";
    }
  },
  true,
);
function morph52(el) {
  if (still() || !el) return;
  const a = origin52?.rect,
    b = el.getBoundingClientRect(),
    from = a && Date.now() - origin52.at < 500 && a.width && a.height;
  el.animate(
    [
      {
        opacity: 0.4,
        transform: from
          ? "translate(" +
            (a.left + a.width / 2 - (b.left + b.width / 2)) +
            "px," +
            (a.top + a.height / 2 - (b.top + b.height / 2)) +
            "px) scale(.38,.25)"
          : "translateY(28px) scale(.97)",
      },
      { opacity: 1, transform: "none" },
    ],
    {
      duration: el === modal ? 350 : 200,
      easing: "cubic-bezier(.21,.88,.25,1)",
    },
  );
}
function tick52() {
  const node =
    anchor52 &&
    [...document.querySelectorAll("[data-org52],[data-pid],.entry")].find((n) =>
      [n.dataset.org52, n.dataset.pid, n.id].includes(anchor52),
    );
  const rect = node?.getBoundingClientRect?.() || origin52?.rect;
  if (!rect || modal.open || document.hidden) return;
  const t = document.createElement("span");
  t.className = "tick52";
  t.textContent = "✓";
  t.setAttribute("aria-label", "Saved");
  t.setAttribute("role", "status");
  t.style.left =
    Math.max(12, Math.min(innerWidth - 42, rect.right - 30)) + "px";
  t.style.top = Math.max(12, Math.min(innerHeight - 90, rect.top + 6)) + "px";
  document.body.append(t);
  setTimeout(() => t.remove(), 1150);
}
function count52() {
  const node =
    $("todayCount")?.querySelector(".fraction") ||
    document.querySelector(".passport strong");
  if (!node) return;
  const key = viewer + ":" + r + ":" + v + ":" + person;
  const text = node.textContent,
    old = count52[key];
  count52[key] = text;
  if (!still() && old && old !== text) {
    const a = old.match(/\d+/g),
      b = text.match(/\d+/g);
    if (!a || !b || a.length !== b.length) return;
    const start = performance.now();
    function frame(time) {
      if (!node.isConnected) return;
      const p = Math.min(1, (time - start) / 220);
      let i = 0;
      node.innerText = text.replace(/\d+/g, () => {
        let j = i++;
        return Math.round(+a[j] + (b[j] - a[j]) * p);
      });
      if (p < 1) requestAnimationFrame(frame);
    }
    requestAnimationFrame(frame);
  }
}
function animatedFilter52(update) {
  if (still()) return update();
  const targets = () =>
    [
      ...document.querySelectorAll("#page tbody tr:not(.kid),#results .result"),
    ].filter((n) => {
      const b = n.getBoundingClientRect();
      return b.bottom > 0 && b.top < innerHeight;
    });
  const key = (n) =>
    n.dataset.org52 || n.getAttribute("onclick") || n.innerText;
  const old = new Map(
    targets().map((n) => [key(n), { n, b: n.getBoundingClientRect() }]),
  );
  update();
  for (const n of targets()) {
    const prev = old.get(key(n));
    old.delete(key(n));
    if (!prev) {
      reveal(n);
      continue;
    }
    const dy = prev.b.top - n.getBoundingClientRect().top;
    if (dy)
      n.animate(
        [
          {
            transform:
              "translateY(" + Math.max(-100, Math.min(100, dy)) + "px)",
          },
          { transform: "translateY(0)" },
        ],
        { duration: 200, easing: "ease-out" },
      );
  }
  for (const { n, b } of [...old.values()].slice(0, 8)) {
    if (n.isConnected || (n.querySelector(".secret") && revealed)) continue;
    const ghost = n.cloneNode(true);
    ghost.inert = true;
    ghost.setAttribute("aria-hidden", "true");
    ghost.style.cssText =
      "position:fixed;pointer-events:none;z-index:8;overflow:hidden;left:" +
      b.left +
      "px;top:" +
      b.top +
      "px;width:" +
      b.width +
      "px;height:" +
      b.height +
      "px";
    (modal.open ? modal : document.body).append(ghost);
    ghost.animate(
      [{ opacity: 0.35 }, { opacity: 0, transform: "translateY(-5px)" }],
      { duration: 110 },
    ).onfinish = () => ghost.remove();
  }
}
function mobile52() {
  const small = () => matchMedia("(max-width:760px)").matches;
  let drag,
    pull,
    busy = false;
  modal.addEventListener("pointerdown", (e) => {
    if (
      !small() ||
      !e.target.closest("#modal > .line:first-child") ||
      e.target.closest("button")
    )
      return;
    drag = { y: e.clientY, id: e.pointerId };
    modal.setPointerCapture(e.pointerId);
  });
  modal.addEventListener("pointermove", (e) => {
    if (drag && drag.id === e.pointerId) {
      const d = Math.max(0, e.clientY - drag.y);
      modal.style.translate = "0 " + d + "px";
    }
  });
  function end(e) {
    if (!drag) return;
    const y = e.clientY - drag.y;
    drag = null;
    modal.style.translate = "";
    if (e.type === "pointerup" && y > 90) {
      if (
        modal.dataset.changed === "1" &&
        !confirm("Discard these unsaved changes?")
      )
        return;
      modal.close();
    }
  }
  modal.addEventListener("pointerup", end);
  modal.addEventListener("pointercancel", end);
  modal.addEventListener("input", () => (modal.dataset.changed = "1"));
  modal.addEventListener("close", () => {
    modal.style.translate = "";
    drag = null;
    fit();
  });
  const vv = window.visualViewport;
  function fit() {
    const keyboard =
      small() && vv && innerHeight - vv.height > 120 && vv.scale < 1.1;
    document.body.classList.toggle("keyboard52", !!keyboard);
    if (!small() || !vv) return;
    document.documentElement.style.setProperty(
      "--lift52",
      Math.max(0, innerHeight - vv.height - vv.offsetTop) + "px",
    );
    document.documentElement.style.setProperty("--vh52", vv.height + "px");
    if (keyboard && document.activeElement?.closest("#capture"))
      $("capture").scrollIntoView({ block: "nearest" });
  }
  vv?.addEventListener("resize", fit);
  vv?.addEventListener("scroll", fit);
  fit();
  const banner = document.createElement("div");
  banner.id = "pull52";
  banner.innerHTML = '<img alt="Refresh" src="./india.svg">';
  document.body.append(banner);
  document.addEventListener(
    "touchstart",
    (e) => {
      pull = null;
      if (
        !small() ||
        busy ||
        !db ||
        modal.open ||
        scrollY > 0 ||
        e.touches.length !== 1 ||
        e.target.closest("textarea,input,select,dialog,.gridWrap")
      )
        return;
      pull = { y: e.touches[0].clientY, x: e.touches[0].clientX, d: 0 };
    },
    { passive: true },
  );
  document.addEventListener(
    "touchmove",
    (e) => {
      if (!pull) return;
      const t = e.touches[0],
        dy = t.clientY - pull.y;
      if (
        e.touches.length !== 1 ||
        scrollY > 0 ||
        Math.abs(t.clientX - pull.x) > Math.abs(dy) ||
        dy < 0
      ) {
        pull = null;
        banner.style.translate = "";
        return;
      }
      if (dy > 8 && e.cancelable) e.preventDefault();
      pull.d = dy;
      banner.style.translate = "0 " + Math.min(90, dy * 0.75) + "px";
      banner.classList.toggle("ready52", dy >= 100);
    },
    { passive: false },
  );
  async function finish(e) {
    if (!pull) return;
    const start = pull.d >= 100 && e.type === "touchend";
    pull = null;
    try {
      if (start) {
        busy = true;
        banner.classList.add("busy52");
        await refreshData();
      }
    } finally {
      busy = false;
      banner.style.translate = "";
      banner.className = "";
    }
  }
  document.addEventListener("touchend", finish);
  document.addEventListener("touchcancel", finish);
}
function pulseState52(svg, state) {
  const normState = (s) =>
    norm(s || "")
      .replace("pondicherry", "puducherry")
      .replace(" & ", " and ");
  for (const p of svg.querySelectorAll("path"))
    if (
      normState(p.querySelector("title")?.textContent) === normState(state) &&
      state
    ) {
      if (!still())
        p.animate(
          [{ fill: "#ffb6c3" }, { fill: "#a10f34" }, { fill: "#ffb6c3" }],
          { iterations: 2, duration: 670 },
        );
    }
}
async function visitFlash52(state) {
  if (!state) return;
  flashState52 = state;
  await pending;
  if (failure) return;
  try {
    const xml = await (await fetch("./india.svg")).text(),
      svg = new DOMParser().parseFromString(
        xml,
        "image/svg+xml",
      ).documentElement;
    const spot = document.createElement("button");
    spot.className = "flash52";
    spot.title = "Open visit map";
    spot.setAttribute(
      "aria-label",
      "Visit recorded in " + state + ". Open map",
    );
    spot.onclick = () => {
      spot.remove();
      livingMap();
    };
    spot.append(document.importNode(svg, true));
    document.body.append(spot);
    pulseState52(spot, state);
    setTimeout(() => spot.remove(), 2400);
  } catch {}
}
mobile52();

boot();

function geo61(){
 const places=[],history=[]
 for(const {i,o} of partners()){
  const kids=db[i].centres.filter(c=>norm(c.ngo)===norm(o.ngo))
  const group=[]
  for(const c of kids.length?kids:[null]){
   const links=links54(c,o),states=unique(links.map(a=>a.state||o.state))
   for(const state of states.length?states:['']){
    const centre=c?.name||'',pms=unique(links.filter(a=>(a.state||o.state||'')===state).map(a=>a.pm))
    const x={i,o,c,centre,state,pms,city:(c||o).city||city55(centre,state),key:JSON.stringify([i,o.id,c?.id,state]),records:[]}
    places.push(x);group.push(x)
   }
  }
  for(const t of visitList(o)){
   const candidates=group.filter(x=>(t.centreId?t.centreId===x.c?.id:(!t.centre&&group.length===1)||norm(t.centre||'')===norm(x.centre))&&(!t.state||!x.state||norm(t.state)===norm(x.state)))
   const x=candidates.length===1?candidates[0]:null
   if(x)x.records.push(t)
   history.push({...x,i,o,t,centre:x?.centre||t.centre||'',state:x?.state||t.state||'',city:x?.city||'',pms:x?.pms||unique(group.flatMap(y=>y.pms))})
  }
 }
 for(const x of places)x.t=x.records[0]
 return {places,history}
}
// The passport and downloadable card use the same locally drawn scenery.
function skyline61(c,city){
 const key=norm(city), kind=({mumbai:1,bombay:1,chennai:2,bangalore:3,bengaluru:3,hyderabad:4,jaipur:5})[key]||0
 const [sky,sun,wall,shade,ink]=[
 ['#fad494','#ff8052','#ee9055','#aa493b','#155355'],
 ['#ffc696','#ff6349','#ffc67f','#af543d','#153f4d'],
 ['#aaddda','#ffac54','#fcf2ce','#cc4840','#17455a'],
 ['#addbce','#fff1a0','#ffe2a4','#bd774e','#195451'],
 ['#e6c4bc','#ff8253','#ffe2ac','#b35745','#413552'],
 ['#ffe199','#ff9657','#ff9370','#ae3943','#682b41']
 ][kind]
 const rect=(x,y,w,h,f)=>{c.fillStyle=f;c.fillRect(x,y,w,h)}
 const ball=(x,y,r,f)=>{c.fillStyle=f;c.beginPath();c.arc(x,y,r,0,Math.PI*2);c.fill()}
 const arch=(x,y,r,h,f)=>{ball(x,y,r,f);rect(x-r,y,r*2,h,f)}
 const line=(d,f)=>{c.fillStyle=f;c.fill(new Path2D(d))}
 c.save()
 const over=c.canvas.id==='print61'?0:(c.canvas.width-600)/2
 c.beginPath();c.rect(-over,0,600+over*2,260);c.clip()
 rect(-over,0,600+over*2,260,sky);ball(432,92,69,sun)
 for(const [x,y,w] of [[70,68,100],[286,44,72],[478,105,94],[104,85,42]]){
  rect(x,y,w,3,'#fff1cd');rect(x+12,y+7,w*.45,2,'#fff1cd')
 }
 for(const [x,y] of [[320,80],[345,69],[360,84]]){
  c.save();c.translate(x,y);line('M0 0 Q7 -2 11 3 Q16 -3 23 -1 Q16 0 11 7 Q6 1 0 0',ink);c.restore()
 }
 c.globalAlpha=.32
 for(let i=-Math.ceil(over/19);i<34+over/19;i++){const h=22+Math.abs(i*47)%51;rect(i*19,209-h,17,h,shade)}
 c.globalAlpha=1
 const tower=(x,y,w,h)=>{
  rect(x-w/2,y,w,h,wall);rect(x+w/6,y,w/3,h,shade)
  for(const k of [0,16,h*.54])rect(x-w*.62,y+k,w*1.24,4,ink)
  ball(x,y-9,w*.46,shade);rect(x-w*.51,y-9,w*1.02,9,wall)
  rect(x-1,y-w*.6-13,2,13,ink);arch(x,y+8,w*.13,7,ink)
 }
 if(kind===1||kind===4){
  const tall=kind===4
  rect(162,117,276,91,shade);rect(169,124,262,84,wall)
  for(const x of [198,402])arch(x,174,13,35,ink)
  rect(235,91,130,118,shade);rect(242,98,116,111,wall)
  for(let j=0;j<11;j++)rect(240+j*11,84,5,10,shade)
  arch(300,164,40,45,shade);arch(300,169,35,40,ink)
  line('M266 162 Q269 146 300 123 Q331 146 334 162Z',ink)
  for(let j=0;j<9;j++)arch(252+j*12,109,3,8,shade)
  for(const x of [156,234,366,444]){
   const y=tall?(x===156||x===444?38:59):(x===156||x===444?106:83)
   tower(x,y,tall?26:22,208-y)
  }
 }else if(kind===2){
  line('M245 209 L266 59 H303 L324 209Z',wall)
  for(let i=0;i<3;i++)rect(263-i*7,77+i*46,43+i*14,22,shade)
  rect(250,58,69,8,ink);rect(261,32,47,26,ink);rect(273,36,23,19,'#fff4b2')
  line('M251 32 L285 13 L317 32Z',shade)
  for(const x of [202,324]){rect(x,171,50,40,wall);rect(x-4,167,58,8,shade)}
 }else if(kind===3){
  for(const [x,r,y] of [[145,21,117],[455,21,117],[300,41,83]]){
   ball(x,y,r,shade);rect(x-r,y,2*r,120-y+23,wall);rect(x-1,y-r-15,2,17,ink)
   rect(x-r-5,y,2*r+10,6,ink)
  }
  rect(115,138,370,70,wall);rect(207,111,186,97,shade);rect(217,122,166,86,wall)
  for(let x=126;x<480;x+=16)arch(x,157,5,50,ink)
  for(let i=0;i<5;i++)rect(235-i*7,180+i*6,130+i*14,5,shade)
 }else if(kind===5){
  for(let i=0;i<11;i++){
   const y=47+Math.abs(i-5)*15,x=130+i*34
   ball(x,y,16,shade);rect(x-17,y,34,208-y,wall)
   for(let j=y+13;j<202;j+=29){arch(x,j,8,10,shade);arch(x,j+2,4,8,ink);rect(x-15,j+10,30,3,'#ffe3ac')}
  }
 }else{
  line('M0 197 Q88 143 160 157 Q262 70 323 144 Q386 96 600 173 V216 H0Z',shade)
  for(const x of [171,267,363]){
   rect(x,157,86,52,wall);line('M'+(x-9)+' 157l52 -33 52 33Z',ink);rect(x+33,177,20,32,shade)
  }
 }
 for(const [x,y] of [[78,117],[526,132],[559,153]]){
  c.save();c.translate(x,y);c.scale(.76,.76);line('M-15 143 Q3 44 0 0 Q12 47 -4 143Z',ink)
  for(let i=-3;i<=3;i++){c.save();c.rotate(i*.68);line('M0 0 Q-36 -31 -66 8 Q-34 -6 0 4Z',ink);c.restore()}
  c.restore()
 }
 rect(-over,207,600+over*2,53,ink)
 for(let i=1;i<52+over/6;i++)rect((i*137)%(580+over*2)-over,210+i*17%48,7+i%25,1.4,i%3?sky:sun)
 c.restore()
}
function postcard61(u,all){
 if(failure||saving)return alert('Wait for your changes to save before creating a postcard.')
 const visits=all.flatMap(x=>x.records), dates=unique(visits.map(t=>t.date.slice(0,7))).sort().reverse()
 const months=dates.map(d=>new Date(d+'-01T12:00Z').toLocaleString('en-GB',{month:'long',year:'numeric',timeZone:'UTC'}))
 pop('City postcard','<div class="card61"><select id="month61" aria-label="Postcard period">'+options(['All time',...months],'All time')+'</select><canvas width="1200" height="1000" id="print61"></canvas><input id="caption61" aria-label="Postcard caption" maxlength="76" placeholder="Write a caption"><div class="line"><button id="ai61">Suggest caption</button><button id="download61" class="rose">Save PNG</button><button id="share61" hidden>Share</button></div><small id="status61" role="status"></small></div>')
 const el=$('print61'),c=el.getContext('2d'),period=$('month61'),caption=$('caption61'),status=$('status61'),ai=$('ai61'),share=$('share61')
 let file,stats,version=0
 c.scale(2,2)
 function paint(){
  const seq=++version
  file=null;share.disabled=true
  const d=dates[period.selectedIndex-1],matches=t=>!d||t.date.startsWith(d)
  const a=visits.filter(matches)
  stats=[all.filter(x=>x.records.some(matches)).length,a.length,a.filter(t=>!pending56(t)).length,a.filter(t=>t.status==='Acted').length]
  c.fillStyle='#fff8e9';c.fillRect(0,0,600,500)
  c.save();c.translate(14,14);c.scale(572/600,1);skyline61(c,u.city);c.restore()
  const text=(s,x,y,font,col,max)=>{c.fillStyle=col;c.font=font;c.fillText(s,x,y,max)}
  const ink='#193f46',red='#ae3648'
  text('DFP    /    WEST & SOUTH                                  FIELD POST',31,44,'bold 13px monospace',ink,535)
  text(u.city,26,328,'bold 49px Georgia,serif',ink,343)
  text(period.value,386,321,'bold 19px sans-serif',red,187)
  text([u.state,u.pm&&'Selected portfolio',u.q&&'Search results'].filter(Boolean).join('  /  ')||'All portfolios',29,353,'15px sans-serif',ink,536)
  c.fillStyle='#e4d4be';c.fillRect(28,365,544,1)
  stats.forEach((n,i)=>{
   text(n,29+137*i,405,'bold 32px sans-serif',red,116)
   text(['Centres visited','Visits','Reports filed','Follow-ups done'][i],29+137*i,428,'15px sans-serif',ink,129)
  })
  text(caption.value,28,473,'italic 22px Georgia,serif',ink,545)
  el.setAttribute('aria-label',[u.city,period.value,stats[0]+' centres',stats[1]+' visits',stats[2]+' reports',stats[3]+' follow-ups done',caption.value].join(', '))
  el.toBlob(blob=>{
   if(!blob||seq!==version)return
   file=new File([blob],'DFP-'+u.city.replace(/[^a-z0-9-]/gi,'_')+'-'+(d||'all')+'.png',{type:'image/png'})
   share.hidden=!navigator.canShare?.({files:[file]});share.disabled=false
  })
 }
 period.onchange=()=>{caption.value='';status.textContent='';paint()}
 caption.oninput=paint
 ai.onclick=async()=>{
  const start=version
  ai.disabled=true;status.textContent='Writing…'
  try{
   const device=localStorage.getItem('dfp-device')||crypto.randomUUID()
   localStorage.setItem('dfp-device',device)
   const res=await api('ask',{postcard:stats,mode:'Quick',region:'All regions',question:'Field postcard',device})
   if(version===start){caption.value=res.answer.slice(0,76);paint()}
   status.textContent='Review your caption before sharing.'
  }catch{status.textContent='Suggestion unavailable. You can still write your own.'}
  finally{ai.disabled=false}
 }
 $('download61').onclick=()=>{
  const a=document.createElement('a');a.href=el.toDataURL();a.download=file?.name||'DFP-postcard.png';a.click()
 }
 share.onclick=async()=>{try{if(file)await navigator.share({files:[file]})}catch(e){if(e.name!=='AbortError')status.textContent='Save the PNG to share it manually.'}}
 paint()
}
async function livingMap(){
 const u=v===12?trip58:null
 const places=geo61().places.filter(x=>!u?.pm||x.pms.includes(u.pm))
 const key=s=>norm(s).replace('pondicherry','puducherry').replace(' & ',' and ')
 const states=unique(places.map(x=>x.state||'State missing')).sort()
 let focus=u?.state||''
 pop('Visit map','<div class="atlas46"><div class="line"><strong>'+esc(u?.pm||'Team coverage')+'</strong><button id="archive61">Visit archive ›</button></div><div id="india46"></div><select aria-label="Choose state" id="state61">'+options(['All states',...states],focus||'All states')+'</select><div id="total61"></div><div id="cities61"></div><small>All time · Darker states have greater coverage. MapSVG via @svg-maps/india · <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a></small></div>')
 const host=$('india46'),state=$('state61'),cities=$('cities61')
 $('archive61').onclick=archive61
 function paint(){
  const rows=places.filter(x=>!focus||(x.state||'State missing')===focus)
  const n=rows.filter(x=>x.t).length
  $('total61').textContent=n+' of '+rows.length+' visited · '+(rows.length-n)+' to visit'
  const svg=host.querySelector('svg')
  if(svg)svg.setAttribute('viewBox',svg.dataset.original)
  for(const path of host.querySelectorAll('path')){
   const label=path.querySelector('title')?.textContent||''
   const s=states.find(z=>key(z)===key(label))
   const a=s?places.filter(x=>x.state===s):[],done=a.filter(x=>x.t).length
   path.style.fill=!a.length?'#e5e9ea':!done?'#ffe0c4':['#fa9e8a','#ef6c67','#ce4057','#952644'][Math.ceil(4*done/a.length)-1]
   path.style.opacity=focus&&focus!==s?'.42':'1'
   if(!s)continue
   if(focus===s){
    const b=path.getBBox(),pad=Math.max(12,Math.max(b.width,b.height)*.14)
    svg.setAttribute('viewBox',[b.x-pad,b.y-pad,b.width+2*pad,b.height+2*pad].join(' '))
   }
   path.style.cursor='pointer'
   path.onclick=()=>{focus=focus===s?'':s;state.value=focus||'All states';paint();reveal(cities)}
   path.setAttribute('aria-label',s+' '+done+' of '+a.length)
  }
  const groups=new Map()
  for(const x of rows){
   const city=x.city||'',k=JSON.stringify([city,x.state])
   if(!groups.has(k))groups.set(k,{city,state:x.state,n:0,d:0})
   const g=groups.get(k);g.n++;if(x.t)g.d++
  }
  const list=[...groups.values()].sort((a,b)=>b.n-a.n||a.city.localeCompare(b.city))
  cities.innerHTML=list.map(g=>'<button><span>'+esc(g.city||'City missing')+'<small>'+esc(g.state||'State missing')+'</small></span><progress max="'+g.n+'" value="'+g.d+'"></progress><b>'+g.d+' / '+g.n+' ›</b></button>').join('')
  cities.querySelectorAll('button').forEach((el,j)=>el.onclick=()=>{
   const g=list[j]
   modal.close()
   if(v!==12)go(r,12)
   Object.assign(trip58,{city:g.city,state:g.state,q:'',tab:'all',full59:false,missing61:!g.city,unknown61:!g.state})
   visits58()
   $('page').scrollIntoView({block:'start'})
  })
 }
 state.onchange=()=>{focus=state.selectedIndex?state.value:'';paint()}
 paint()
 try{
  const xml=await(await fetch('./india.svg')).text()
  if(!host.isConnected)return
  const svg=new DOMParser().parseFromString(xml,'image/svg+xml').documentElement
  svg.querySelectorAll('circle').forEach(n=>n.remove())
  svg.dataset.original=svg.getAttribute('viewBox')
  host.append(document.importNode(svg,true));paint()
 }catch{host.textContent='Select a state below.'}
}

// One upcoming plan per directory place. Dates stay in Indian calendar days.
function datePlan65(x){
 return (x.c||x.o).plans65?.find(p=>p.state===x.state)?.date||''
}
function putPlan65(x,date){
 const row=x.c||x.o
 const next=(row.plans65||[]).filter(p=>p.state!==x.state)
 if(date)next.push({state:x.state,date})
 if(next.length)row.plans65=next
 else delete row.plans65
}
const label65=(d,long=false)=>new Date(d+'T12:00Z').toLocaleDateString('en-GB',long?{month:'long',year:'numeric'}:{day:'numeric',month:'short'})
function planner65(u,all,draw){
 const host=$('plans65'),now=istToday()
 const name=x=>x.centre||x.o.ngo
 const planned=all.filter(datePlan65).sort((a,b)=>datePlan65(a).localeCompare(datePlan65(b)))
 const counts=new Map()
 for(const x of planned){const d=datePlan65(x);counts.set(d,(counts.get(d)||0)+1)}
 const quick=u.last65>=now?u.last65:''
 const rows=u.monthly?planned.filter(x=>!u.day65||datePlan65(x)===u.day65):all
 function cal(x){
  const chosen=x?datePlan65(x):u.day65
  const month=u.month65||now.slice(0,7)+'-01'
  const start=addDays(month,-((new Date(month).getUTCDay()+6)%7))
  let grid=''
  for(let j=0;j<42;j++){
   const d=addDays(start,j)
   if(j>=28&&j%7===0&&d.slice(0,7)>month.slice(0,7))break
   if(d.slice(0,7)!==month.slice(0,7)){grid+='<span></span>';continue}
   const n=counts.get(d)
   grid+='<button data-day="'+d+'" '+(x?d<now?'disabled':'':!n?'disabled':'')+' aria-label="'+prettyPlan65(d)+(n?', '+n+' planned':'')+'" aria-pressed="'+(d===chosen)+'" class="'+(d===now?'today65 ':'')+(n?'dot65':'')+'">'+Number(d.slice(-2))+'</button>'
  }
  return '<section class="cal65"><div class="calhead65"><button data-shift="-1" aria-label="Previous month" '+(x&&month<=now.slice(0,7)+'-01'?'disabled':'')+'>‹</button><b>'+label65(month,true)+'</b><button data-shift="1" aria-label="Next month">›</button></div><div class="days65">'+[...'MTWTFSS'].map(a=>'<span>'+a+'</span>').join('')+grid+'</div>'+
  (x&&chosen?'<button id="remove65">Remove plan</button>':'')+'</section>'
 }
 const current=rows.find(x=>x.key===u.open65)
 host.innerHTML='<div class="calhead65"><strong>'+planned.length+' planned</strong><button id="overview65">'+(u.monthly?'Centres':'View calendar')+'</button></div>'+
 (u.monthly&&!current?cal(null)+'<button id="reset65">'+(u.day65?prettyPlan65(u.day65)+' · Show all':'All planned dates')+'</button>':'')+
 '<div id="planList65">'+rows.map((x,j)=>{
  const d=datePlan65(x)
  const info=[x.centre&&x.o.ngo,x.city||x.state,x.t?'Visited '+label65(x.t.date):''].filter(Boolean).join(' · ')
  const alt=d&&d.slice(0,4)!==now.slice(0,4)?prettyPlan65(d):d?label65(d):''
  return '<article data-index="'+j+'"><div class="row65"><button class="centre65" aria-expanded="'+(x===current)+'"><b>'+esc(name(x))+'</b><small>'+esc(info)+'</small></button>'+
   (d?'<button class="date65 '+(d<now?'past65':'')+'">'+alt+'</button>':quick?'<button class="same65" aria-label="Plan '+esc(name(x))+' on '+prettyPlan65(quick)+'">'+label65(quick)+'</button>':'')+
   (!d?'<button class="pick65" aria-label="Choose date for '+esc(name(x))+'">'+icon('<path d="M4 5h16v16H4zM4 10h16M8 3v4M16 3v4"/>')+'</button>':'')+'</div>'+
   (d&&d<=now?'<button class="mark65">Mark visited ›</button>':'')+(x===current?cal(x):'')+'</article>'
 }).join('')+'</div>'+(!rows.length?'<p class="soft">'+(u.monthly?'No visits planned here.':'No matching centres.')+'</p>':'')
 function set(x,d){
  if(failure){statusLine();return}
  if(d&&d<istToday())return alert('Choose today or a later date.')
  if(d&&x.records.some(t=>t.date===d))return alert('This visit has already been recorded.')
  const previous=datePlan65(x)
  if(d!==previous){
   putPlan65(x,d)
   u.undo65={key:x.key,previous,d}
   if(d)u.last65=d
   save()
  }
  u.open65='';u.day65=''
  if(d)u.month65=d.slice(0,7)+'-01'
  draw()
 }
 const undo=u.undo65, prior=undo&&all.find(x=>x.key===undo.key&&datePlan65(x)===undo.d)
 if(prior){
  const undoEl=document.createElement('button')
  undoEl.id='undo65'
  undoEl.textContent=(undo.d?'Planned '+prettyPlan65(undo.d):'Plan removed')+' · Undo'
  undoEl.title=name(prior)
  undoEl.onclick=()=>{if(failure)return;putPlan65(prior,undo.previous);u.undo65=null;u.day65='';save();draw()}
  host.querySelector('.calhead65').replaceChild(undoEl,host.querySelector('strong'))
 }
 $('overview65').onclick=()=>{
  u.open65='';u.monthly=!u.monthly;u.day65=''
  u.month65=(quick||datePlan65Safe()||now).slice(0,7)+'-01';draw()
 }
 function datePlan65Safe(){return planned.length?datePlan65(planned.find(x=>datePlan65(x)>=now)||planned[0]):''}
 if($('reset65'))$('reset65').onclick=()=>{u.day65='';u.open65='';draw()}
 host.querySelectorAll('article').forEach((article,j)=>{
  const x=rows[j]
  const toggle=()=>{
   u.open65=x===current?'':x.key
   const d=datePlan65(x)||quick||now
   u.month65=(d<now?now:d).slice(0,7)+'-01'
   draw()
   const panel=host.querySelector('article .cal65')
   if(panel&&panel.getBoundingClientRect().bottom>innerHeight-90)panel.scrollIntoView({block:'center',behavior:still()?'instant':'smooth'})
  }
  article.querySelectorAll('.centre65,.pick65,.date65').forEach(el=>el.onclick=toggle)
  const same=article.querySelector('.same65'),mark=article.querySelector('.mark65')
  if(same)same.onclick=()=>set(x,quick)
  if(mark)mark.onclick=()=>{
   if(x.records.some(t=>t.date===datePlan65(x)))return alert('Already recorded for this day. Remove the plan or reschedule.')
   u.planning=false;u.undo65=null;u.tab='all';u.date=datePlan65(x);u.picks=new Set([x.key]);u.open65=''
   visits58();$('commit58').click()
  }
 })
 host.querySelectorAll('.cal65').forEach(panel=>{
  const x=panel.closest('article')?current:null
  const move=n=>{
   const m=u.month65||now.slice(0,7)+'-01'
   const next=addDays(m,n<0?-1:32).slice(0,7)+'-01'
   if(x&&next<now.slice(0,7)+'-01')return
   u.month65=next;if(!x){u.open65='';u.day65=''}draw()
  }
  let sx,sy
  panel.ontouchstart=e=>{sx=e.touches[0].clientX;sy=e.touches[0].clientY}
  panel.ontouchend=e=>{const dx=e.changedTouches[0].clientX-sx;if(Math.abs(dx)>65&&Math.abs(dx)>Math.abs(e.changedTouches[0].clientY-sy)*2)move(dx<0?1:-1)}
  panel.querySelectorAll('[data-shift]').forEach(b=>b.onclick=()=>move(+b.dataset.shift))
  panel.querySelectorAll('[data-day]').forEach(b=>b.onclick=()=>{
   if(x)set(x,b.dataset.day)
   else{u.day65=b.dataset.day;u.open65='';draw()}
  })
 })
 if($('remove65'))$('remove65').onclick=()=>set(current,'')
}
function prettyPlan65(d){return label65(d)+' '+d.slice(0,4)}
function read65(i,o,t){
 const note=t.note||''
 const city=geo61().history.find(x=>x.t===t)?.city
 const text=s=>esc(s||'').split(/\n+/).filter(Boolean).map(v=>'<p>'+v+'</p>').join('')
 pop('Visit report',`<article class="paper65"><header>${city?'<span class="ink69">'+esc(city)+'<br>'+esc(pretty58(t.date).slice(0,-5))+'</span>':''}<small>${esc(pretty58(t.date))} · ${esc(t.by)}</small><h2>${esc(t.centre||o.ngo)}</h2><div>${esc([t.centre&&o.ngo,t.state].filter(Boolean).join(' · '))}</div></header>
 ${about69(o,false)}
 ${photo52(t)}
 <div id="story65">${t.polished65?text(t.polished65):((t.observation69??note)?'<h3>Observations during the visit</h3>'+text(t.observation69??note):'')+(t.meal69?'<h3>Nutrition &amp; meal feedback</h3>'+text(t.meal69):'')}</div>
 ${drive69(t.drive69)?'<a class="folder69" target="_blank" rel="noopener noreferrer" href="'+esc(drive69(t.drive69))+'">Open visit photographs ↗</a>':''}
 ${t.polished65?'<details><summary>Original notes</summary>'+text(note)+'</details>':''}
 ${t.status==='Open'||t.outcome?'<aside><b>'+(t.status==='Open'?'Follow-up needed':'What changed')+'</b>'+text(t.outcome)+'</aside>':''}
 <section id="draft65" role="status"></section>
 <footer><button id="edit65">Edit report & date</button>${note.trim()?'<button id="polish65">✦ Polish with Claude</button>':''}</footer></article>`)
 $('edit65').onclick=()=>visitForm(i,o.id,t.id,undefined,true)
 $('edit65').closest('article').insertAdjacentHTML('beforeend','<button id="del69" class="delete69">Delete visit</button>')
 $('del69').onclick=()=>erase69(i,o,t)
 const ai=$('polish65'),draft=$('draft65')
 if(!ai)return
 ai.onclick=async()=>{
  ai.disabled=true;draft.textContent='Preparing a draft…'
  try{
   await pending
   if(failure)throw Error('Save your changes first.')
   const device=localStorage.getItem('dfp-device')||crypto.randomUUID()
   localStorage.setItem('dfp-device',device)
   const result=await api('ask',{report65:t.id,mode:'Quick',region:regions[i],question:'Polish report',device})
   if(!draft.isConnected||!modal.open)return
   draft.innerHTML='<label>Claude draft · Check the details<textarea rows="8" maxlength="12000"></textarea></label><button id="keep65">Use draft</button><button id="drop65">Discard</button>'
   const field=draft.querySelector('textarea')
   field.value=result.answer
   $('drop65').onclick=()=>{draft.replaceChildren();ai.disabled=false}
   $('keep65').onclick=()=>{
    if(!field.value.trim()||failure)return
    if(t.note!==note||!db[i].orgs.some(x=>x.visits?.includes(t)))return alert('Report changed. Reopen it to try again.')
    t.polished65=field.value.trim();save();read65(i,o,t)
   }
   draft.scrollIntoView({block:'nearest'})
  }catch(e){draft.textContent=e.message;ai.disabled=false}
 }
}

// City is shared by the centre's vendor assignments. Never change its identity.
function editCities67(u, places, cities) {
 const items=[...new Map(places.map(x=>[x.c||x.o,x])).values()]
 const title=x=>x.centre||x.o.ngo
 const rank=x=>u.city&&x.city===u.city?0:!x.city?1:2
 items.sort((a,b)=>rank(a)-rank(b)||title(a).localeCompare(title(b)))
 const selected=new Set()
 pop('Edit cities',`<section id="assign67">
 <label>Assign to city<input id="target67" list="names67" maxlength="80" autocomplete="off" placeholder="Choose or type a new city" value="${esc(u.city)}"></label>
 <datalist id="names67">${options(cities)}</datalist>
 <input type="search" id="query67" aria-label="Find centres" placeholder="Search centre, NGO or current city" value="${esc(u.q)}">
 <div class="opts67"><button id="only67" aria-pressed="${!!u.missing61}">Missing city</button><button id="pick67"></button></div>
 <div id="list67"></div>
 <div class="opts67"><button id="reset67">Clear</button><button class="rose" id="apply67" disabled>Assign city</button></div></section>`)
 const dest=$('target67'), query=$('query67'), only=$('only67'), apply=$('apply67'), list=$('list67'), pick=$('pick67')
 const city=()=>cities.find(c=>norm(c)===norm(dest.value))||dest.value.trim().replace(/\s+/g,' ')
 let shown=[]
 function sync(){
  const name=city(), n=selected.size
  apply.disabled=!name||!n||[...selected].every(x=>x.city===name)||['city missing','all cities','__missing'].includes(norm(name))
  apply.textContent=n?'Assign '+n+(n===1?' centre':' centres'):'Assign city'
  $('reset67').disabled=!n
  pick.disabled=!shown.length
  pick.textContent=shown.length&&shown.every(x=>selected.has(x))?'Deselect shown':'Select all ('+shown.length+')'
 }
 function render(){
  const field=x=>[x.centre,x.o.ngo,x.city,x.state,...x.pms].join(' ')
  shown=items.filter(x=>(only.ariaPressed!=='true'||!x.city)&&matches68(query.value,field(x)))
  list.innerHTML=shown.map((x,i)=>`<label><input type="checkbox" value="${i}" ${selected.has(x)?'checked':''}><span>${esc(title(x))}<small>${esc([x.city||'No city',x.state,x.centre&&x.o.ngo].filter(Boolean).join(' · '))}</small></span></label>`).join('')||'<p>No matching centres</p>'
  if(!shown.length)offer68(list,query,items.filter(x=>only.ariaPressed!=='true'||!x.city).map(field))
  sync()
 }
 list.onchange=e=>{const x=shown[e.target.value];if(e.target.checked)selected.add(x);else selected.delete(x);sync()}
 dest.oninput=sync
 query.oninput=render
 only.onclick=()=>{only.ariaPressed=String(only.ariaPressed!=='true');render()}
 pick.onclick=()=>{const remove=shown.every(x=>selected.has(x));for(const x of shown)remove?selected.delete(x):selected.add(x);render()}
 $('reset67').onclick=()=>{selected.clear();render()}
 apply.onclick=()=>{
  const name=city()
  if(apply.disabled)return
  const moves=[...selected].filter(x=>x.city&&x.city!==name)
  if(moves.length&&selected.size>1&&!confirm('Assign '+selected.size+' centres to '+name+'? This changes the existing city for '+moves.length+'.'))return
  for(const x of selected)(x.c||x.o).city=name
  save()
  Object.assign(u,{city:name,missing61:false,unknown61:false,q:'',tab:'all',day65:'',open65:'',monthly:false})
  modal.close()
  visits58()
 }
 render()
 if(u.city)query.focus()
}

// Keep search normalization separate from stored IDs, names and import matching.
function tokens68(s){
 return String(s??'').normalize('NFKC').toLowerCase().replace(/[’']/g,'')
  .replace(/&/g,' and ').replace(/[^\p{L}\p{N}\p{M}]+/gu,' ').trim()
  .replace(/\b(bangalore|bombay|madras|mysore|gurgaon|poona|center|centers)\b/g,w=>({
   bangalore:'bengaluru',bombay:'mumbai',madras:'chennai',mysore:'mysuru',gurgaon:'gurugram',poona:'pune',center:'centre',centers:'centres'
  })[w])
}
function matches68(q, text){
 if(!q.trim())return true
 const words=tokens68(q), data=tokens68(text)
 if(!words)return false
 const joined=data.replaceAll(' ','')
 return words.split(' ').every(w=>data.includes(w)||(w.length>=4&&joined.includes(w)))
}
function city68(c,o){
 return (c||o).city||unique(links54(c,o).map(m=>city55(c?.name||'',m.state||o?.state||''))).join(' ')
}
// Offer a spelling correction, never silently select an approximate match.
function suggest68(q,rows){
 const terms=tokens68(q).split(' ')
 for(const [j,w] of terms.entries()){
  if(!/^[a-z]{5,}$/.test(w))continue
  const other=terms.filter((_,i)=>i!==j).join(' ')
  for(const row of rows){
   if(!matches68(other,row))continue
   for(const word of tokens68(row).split(' ')){
    if(Math.abs(w.length-word.length)>1||word===w||! /^[a-z]{4,}$/.test(word))continue
    let i=0
    while(w[i]===word[i])i++
    if(w.length===word.length?(w.slice(i+1)===word.slice(i+1)||w[i]===word[i+1]&&w[i+1]===word[i]&&w.slice(i+2)===word.slice(i+2)):
       w.length>word.length?w.slice(i+1)===word.slice(i):w.slice(i)===word.slice(i+1)){
      terms[j]=word
      return terms.join(' ')
    }
   }
  }
 }
}
function offer68(box,input,rows){
 const q=suggest68(input.value,rows)
 if(!q)return
 const btn=document.createElement('button')
 btn.className='light'
 btn.textContent='Search for “'+q+'”'
 btn.onclick=()=>{input.value=q;input.dispatchEvent(new Event('input'))}
 box.prepend(btn)
}

const questions69=[
 ['person','Head of organisation'],
 ['origin','Origin and vision','When and why was the NGO established? What is its vision?'],
 ['cohort','Children served','What backgrounds do the children come from? Examples include first-generation learners and children of migrant workers.'],
 ['selection','Identification and selection','How are children identified? What are the eligibility criteria and admission process?'],
 ['facilities','Infrastructure and facilities','What spaces and facilities are available to children?'],
 ['awards','Awards and recognition','What achievements, awards or external recognition has the NGO received?'],
 ['alumni','Alumni and long-term outcomes','How are alumni tracked? What are they doing now? What support continues after school?'],
 ['practices','Practices worth replicating','If you started a school, what would you adopt? Consider teaching methods, mentorship or how the school runs.']
]
function drive69(value){
 try{
  const u=new URL(value)
  return u.origin==='https://drive.google.com'&&!u.username&&!u.password&&(/^\/drive\/(?:u\/\d+\/)?folders\/[\w-]+\/?$/.test(u.pathname)||u.pathname==='/open'&&!!u.searchParams.get('id'))?u.href:''
 }catch{return ''}
}
function about69(o,write){
 const fields=questions69.map(([k,label,hint])=>{
  const val=(k==='person'?o.founder?.name:o.profile69?.[k])||''
  if(!write)return val?'<h3>'+label+'</h3><p>'+esc(val)+'</p>':''
  const contact=k!=='person'?'':'<div id="secure69"><b>Head’s contact</b>'+(admin?'<button type="button" id="unlock69">Unlock to edit</button>':'<small>Private · Combined only</small>')+'</div>'
  return '<label>'+label+(hint?'<small>'+hint+'</small><textarea rows="2" maxlength="6000" name="p_'+k+'">'+esc(val)+'</textarea>':'<input maxlength="180" name="p_person" value="'+esc(val)+'">')+'</label>'+contact
 }).join('')
 return !fields?'':'<details class="about69"><summary>Head &amp; organisation</summary>'+(write?'<small>Use the NGO head or administrator, not the centre contact. Shared across all centres of '+esc(o.ngo)+'</small>':'')+fields+'</details>'
}
function contact69(i,o){
 const box=$('secure69')
 if(!admin||!box)return
 let timer
 function lock(){
  clearTimeout(timer)
  box.innerHTML='<b>Head’s contact</b><button type="button" id="unlock69">Unlock to edit</button>'
  $('unlock69').onclick=()=>{
   box.innerHTML='<label>Combined password<input type="password" autocomplete="off"></label><button type="button">Unlock contact</button><small role="alert"></small>'
   const button=box.querySelector('button'),pass=box.querySelector('input')
   pass.focus()
   timer=setTimeout(lock,120000)
   pass.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();button.click()}}
   button.onclick=async()=>{
    const args={region:i,id:o.id,scope:'shared',pass:pass.value}
    pass.value='';button.disabled=true
    try{
     await pending
     const response=await api('contact',args)
     if(!button.isConnected)return
     box.innerHTML='<label>Head’s phone or email<input autocomplete="off" maxlength="250"></label><button type="button">Save contact</button><button type="button">Lock</button><small role="alert"></small>'
     const input=box.querySelector('input'),commit=box.querySelector('button')
     input.value=response.value
     box.querySelectorAll('button')[1].onclick=lock
     input.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();commit.click()}}
     commit.onclick=async()=>{
      if(response.version!==state.shared.version||saving||failure)return box.querySelector('small').textContent='Lock and unlock again to refresh.'
      commit.disabled=true
      const submit=$('edit').querySelector('.rose')
      submit.disabled=true
      const base=state.shared
      try{
       const out=await api('updateContact',{...args,value:input.value.trim(),version:response.version})
       if(state.shared===base&&base.version===response.version){
        const snapshot=JSON.parse(base.base)
        const row=snapshot[i].orgs.find(a=>a.id===o.id)
        if(row)row.hasContact=o.hasContact=!!input.value.trim()
        base.base=JSON.stringify(snapshot)
        base.queued=JSON.stringify(db)
        base.version=out.version
       }
       if(commit.isConnected){lock();box.insertAdjacentHTML('beforeend','<small>Contact saved</small>')}
      }catch(e){if(commit.isConnected)box.querySelector('small').textContent=e.message}
      finally{submit.disabled=false;commit.disabled=false}
     }
    }catch(e){if(button.isConnected)box.querySelector('small').textContent=e.message}
    finally{button.disabled=false}
   }
  }
 }
 lock()
 const hide=()=>{if(!box.isConnected)document.removeEventListener('visibilitychange',hide);else if(document.hidden)lock()}
 document.addEventListener('visibilitychange',hide)
 modal.addEventListener('close',()=>{clearTimeout(timer);document.removeEventListener('visibilitychange',hide)},{once:true})
}
function erase69(i,o,t){
 if(!confirm('Delete the visit on '+pretty58(t.date)+' at '+(t.centre||o.ngo)+' and its report?'))return
 routeWork(db[i],o,t,true)
 o.visits=o.visits.filter(a=>a.id!==t.id)
 modal.close();render()
}
function dates69(i,o,records){
 pop('Visit history','<h3>'+esc(records[0].centre||o.ngo)+'</h3>'+records.map(t=>'<section class="date69"><b>'+esc(pretty58(t.date))+'</b> · '+esc(t.by)+'<button>'+(pending56(t)?'Write report':'Read report')+' ›</button><div><button>Edit date</button><button>Delete visit</button></div></section>').join(''))
 modal.querySelectorAll('.date69').forEach((row,j)=>{
  const t=records[j],[read,date,del]=row.querySelectorAll('button')
  read.onclick=()=>visitForm(i,o.id,t.id)
  date.onclick=()=>{visitForm(i,o.id,t.id,null,true);$('edit').elements.date.focus()}
  del.onclick=()=>erase69(i,o,t)
 })
}
