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
  labels = ["General notes", "NGOs", "People", "Reminders"],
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
  orgFilter = "",
  draft = {};
let owner = false,
  access = "",
  elevated = "",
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
      authorization: "Bearer " + (body.scope === "private" ? elevated : access),
    },
    body: JSON.stringify({ op, ...body }),
  });
  const x = await res.json();
  if (!res.ok) throw Error(x.error || "Please sign in again.");
  return x;
}
async function boot() {
  const msg = $("message");
  try {
    const config = await (
      await fetch("/api/workspace", { cache: "no-store" })
    ).json();
    if (!config.client)
      throw Error(config.error || "Check Vercel configuration.");
    const script = document.createElement("script");
    script.src = "https://accounts.google.com/gsi/client";
    script.onerror = () =>
      (msg.textContent = "Allow Google sign-in and reload.");
    script.onload = () => {
      google.accounts.id.initialize({
        client_id: config.client,
        callback: async ({ credential }) => {
          if (db) return;
          try {
            msg.textContent = "Opening workspace…";
            const user = await api("login", { credential });
            access = user.access;
            owner = user.owner;
            expires = user.exp * 1000;
            await loadScope("shared");
            $("account").textContent = user.email;
            $("login").hidden = true;
            $("workspace").hidden = false;
            render();
          } catch (e) {
            msg.textContent = e.message;
          }
        },
      });
      google.accounts.id.renderButton($("google"), {
        type: "standard",
        size: "large",
        theme: "outline",
      });
    };
    document.head.append(script);
  } catch (e) {
    msg.textContent = e.message;
  }
}
async function loadScope(scope, seq = session) {
  const x = await api("read", { scope });
  if (scope === "private" && seq !== session) return;
  state[scope] = { snapshot: JSON.stringify(x.data), version: x.version };
  if (scope === "private") vault = x.data;
  else db = x.data;
}
function statusLine() {
  $("status").textContent = failure
    ? "Unsaved · " + failure
    : saving
      ? "Saving…"
      : "Saved online";
  $("status").classList.toggle("late", !!failure);
}
function enqueue(scope, data) {
  const s = state[scope],
    snapshot = JSON.stringify(data);
  if (!s || s.snapshot === snapshot || failure) return;
  s.snapshot = snapshot;
  saving++;
  statusLine();
  pending = pending
    .then(async () => {
      if (failure) return;
      s.version = (
        await api("save", {
          scope,
          data: JSON.parse(snapshot),
          version: s.version,
        })
      ).version;
    })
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
  enqueue("shared", db);
  statusLine();
}
function keepPeople() {
  enqueue("private", vault);
}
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
            esc(e.email) +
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
    if (confirm("Discard unsaved changes and sign out?")) {
      failure = "";
      location.reload();
    }
    return;
  }
  session++;
  vault = null;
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
  $("foot").textContent = "Only the workspace owner can unlock these sections.";
  $("page").innerHTML =
    '<form id="unlock"><h2>Private notes</h2><input type="password" placeholder="Owner password" aria-label="Owner password" autocomplete="off" required><button class="rose">Unlock</button><p id="warning" role="alert"></p></form>';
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
  orgFilter = "";
  limit = 2;
  render();
}
function changeRegion(a) {
  go(a, a === 2 ? 3 : personal() ? 0 : v);
}
function render() {
  document.querySelector("main").classList.toggle("wide", v === 1);
  if (v === 1) syncOrgs();
  save();
  if (vault) keepPeople();
  $("lock").hidden = !vault;
  let b = D(),
    count = b?.tasks.filter((t) => !t.done).length;
  $("side").innerHTML =
    '<div class="box"><strong>Regions</strong>' +
    regions
      .slice(0, owner ? 3 : 2)
      .map(
        (s, i) =>
          (i === 2 ? '</div><div class="box">' : "") +
          btn(s, "changeRegion(" + i + ")", i === r ? "selected" : ""),
      )
      .join("") +
    "</div>";
  $("tabs").innerHTML = (personal() ? [3, 0] : owner ? [0, 1, 2, 3] : [0, 1, 3])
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
    ? personal()
      ? "Add a personal task…"
      : "Add a reminder for " + regions[r] + "…"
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
        '" oninput="filter=this.value;sheet()">'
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
  if (!personal() && v === 0 && suggest(text))
    notify("Review the suggested reminder below it.");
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
          action = btn(
            personal() ? "+ To-do" : "+ Reminder",
            "fromNote('" + n.id + "')",
          );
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
        let hint =
          v === 0 &&
          !D().tasks.some((t) => t.link === n.id) &&
          suggest(n.text, n.d);
        return (
          '<div class="entry" id="item' +
          n.id +
          '"><div class="line"><h2>' +
          day(n.d) +
          '</h2><div class="actions">' +
          (v === 2 ? "<small>" + clock(n.d) + "</small>" : "") +
          edit +
          (v === 0 && !hint ? action : "") +
          "</div></div>" +
          (n.title ? "<h3>" + esc(n.title) + "</h3>" : "") +
          '<p class="body">' +
          esc(n.text) +
          "</p>" +
          (hint
            ? '<div class="remind">' +
              btn(
                bell + "Review suggested reminder",
                "fromNote('" + n.id + "')",
                "rose",
              ) +
              "</div>"
            : "") +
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
function row(t, inline = false) {
  let b = D(),
    source =
      b.notes.find((n) => n.id === t.link) ||
      b.centres.concat(b.orgs).find((n) => n.id === t.link);
  return (
    '<div class="row" id="item' +
    t.id +
    '"><input type="checkbox" aria-label="Complete task" ' +
    (t.done ? "checked" : "") +
    " onchange=\"toggle('" +
    t.id +
    "')\">" +
    btn(
      esc(t.text),
      "editTask('" + t.id + "')",
      "grow " + (t.done ? "done" : ""),
    ) +
    (!inline && source
      ? btn(
          esc(
            source.ngo
              ? source.name || source.ngo
              : source.p >= 0
                ? b.people[source.p]
                : source.title || "View note",
          ),
          "jump('" + t.link + "')",
          "sub",
        )
      : "") +
    '<small class="' +
    (!t.done && t.d < Date.now() ? "late" : "") +
    '">' +
    (inline ? bell : "") +
    date(t.d) +
    " · " +
    clock(t.d) +
    "</small></div>"
  );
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
  if (personal()) {
    personalTasks();
    return;
  }
  let list = [...D().tasks].sort((a, b) => a.d - b.d),
    end = when(1, 0);
  $("page").innerHTML =
    ["Overdue", "Today", "Upcoming", "Completed"]
      .map((s, i) => {
        let rows = list
          .filter(
            (t) =>
              (t.done ? 3 : t.d < when(0, 0) ? 0 : t.d < end ? 1 : 2) === i,
          )
          .map((t) => row(t))
          .join("");
        return !rows
          ? ""
          : i === 3
            ? '<details class="block"><summary>Completed</summary>' +
              rows +
              "</details>"
            : '<div class="block"><h2>' + s + "</h2>" + rows + "</div>";
      })
      .join("") || empty("No tasks yet.");
  $("foot").innerHTML =
    "<span>" +
    D().tasks.filter((t) => !t.done).length +
    " open</span>" +
    btn(
      bell + (alerts ? "Alerts on · tab open" : "Enable tab alerts"),
      "enableAlerts()",
    );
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
  db.concat(vault ? [vault[2]] : []).forEach((b, i) =>
    b.tasks.forEach((t) => {
      if (
        t.d &&
        !t.done &&
        !delivered.has(t.id + ":" + t.d) &&
        t.d <= Date.now() &&
        Date.now() - t.d < 60000
      ) {
        try {
          new Notification(regions[i], {
            body: i === 2 ? "A personal task is due." : t.text,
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
function founderBox(c) {
  let f = c.founder || {},
    tel = (f.phone || "").replace(/[^+0-9]/g, "");
  return (
    '<section class="founder"><div class="line"><b>Founder</b>' +
    btn(
      f.name || f.phone || f.text ? "Edit details" : "+ Add details",
      "founderEdit('" + c.id + "')",
      "sub light",
    ) +
    "</div>" +
    esc(f.name) +
    (tel ? ' &nbsp; <a href="tel:' + tel + '">' + esc(f.phone) + "</a>" : "") +
    '<div class="body">' +
    esc(f.text) +
    "</div></section>"
  );
}
function founderEdit(id) {
  let c = D().orgs.find((x) => x.id === id),
    f = c.founder || {};
  pop(
    "Founder · " + c.ngo,
    '<form id="founderForm">' +
      field("name", "Founder name", f.name, "text", false) +
      field("phone", "Contact number", f.phone, "tel", false) +
      field("text", "Founder context", f.text, "area", false) +
      voiceBtn("founderForm") +
      '<p class="sub">Shared across this NGO’s centres. Visible to invited editors.</p><div class="actions">' +
      btn("Cancel", "historyOf('" + id + "')") +
      '<button class="rose">Save details</button></div></form>',
  );
  $("founderForm").onsubmit = (e) => {
    e.preventDefault();
    c.founder = Object.fromEntries(new FormData(e.target));
    save();
    sheet();
    historyOf(id);
  };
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
    personal()
      ? "Personal to-do"
      : v === 1
        ? "NGO to-do"
        : regions[r] + " reminder",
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
let expanded = new Set(),
  initial = [true, true],
  csvRows = [];
const norm = (s) => s.trim().replace(/\s+/g, " ").toLowerCase(),
  identity = (a, b) => JSON.stringify([norm(a), norm(b)]),
  orgFor = (c) => D().orgs.find((o) => norm(o.ngo) === norm(c.ngo)),
  latest = (c, k) =>
    c?.history.find((x) => (x.kind || "Note") === k)?.text || "",
  openFor = (c) =>
    D()
      .tasks.filter((t) => !t.done && t.link === c?.id)
      .sort((a, b) => a.d - b.d);
function syncOrgs() {
  let seen = new Set(D().orgs.map((x) => norm(x.ngo)));
  for (let c of D().centres)
    if (!seen.has(norm(c.ngo))) {
      seen.add(norm(c.ngo));
      D().orgs.push({ ngo: c.ngo, id: uid(), history: [] });
    }
}
let order = "ngo",
  ascending = true;
function sortBy(field) {
  ascending = order === field ? !ascending : true;
  order = field;
  sheet();
}
function sheet() {
  let b = D(),
    term = norm(filter);
  syncOrgs();
  let map = new Map(b.orgs.map((o) => [norm(o.ngo), o]));
  let match = (c) =>
    norm(
      [
        c.ngo,
        c.name,
        ...Object.values(c.founder || {}),
        ...c.history.map((x) => x.text),
        ...openFor(c).map((t) => t.text),
      ].join(" "),
    ).includes(term);
  let rows = b.centres
    .filter((c) => !term || match(c) || match(map.get(norm(c.ngo))))
    .sort(
      (a, b) =>
        (ascending ? 1 : -1) *
        (a[order].localeCompare(b[order], "en", {
          numeric: true,
          sensitivity: "base",
        }) || a.name.localeCompare(b.name, "en", { numeric: true })),
    );
  let head = (field, title) =>
    '<th aria-sort="' +
    (order === field ? (ascending ? "ascending" : "descending") : "none") +
    '">' +
    btn(
      title + (order === field ? (ascending ? " ↑" : " ↓") : ""),
      "sortBy('" + field + "')",
    ) +
    "</th>";
  $("page").innerHTML =
    '<div class="line panelHead"><h2>NGOs</h2><div class="actions">' +
    btn("+ Centre", "centre()", "light") +
    btn("Import CSV", "uploadCSV()", "rose") +
    "</div></div>" +
    '<div class="gridscroll"><table class="roster"><thead><tr>' +
    head("name", "Centre name") +
    head("ngo", "NGO name") +
    "<th>Context</th><th>Note</th><th>To-do</th></tr></thead><tbody>" +
    rows
      .map((c) => {
        let o = map.get(norm(c.ngo)),
          h = "historyOf('" + c.id + "')",
          ts = openFor(c),
          contextText = latest(c, "Context"),
          general = latest(o, "Note");
        return (
          '<tr id="item' +
          c.id +
          '"><td>' +
          btn("<b>" + esc(c.name) + "</b>", h) +
          "</td><td>" +
          btn(
            esc(c.ngo) +
              (o.founder?.name
                ? "<small>" + esc(o.founder.name) + "</small>"
                : "") +
              (general ? "<small>" + esc(general) + "</small>" : ""),
            "historyOf('" + o.id + "')",
            "orgname",
          ) +
          "</td><td>" +
          btn(
            esc(contextText || "+ Context"),
            "historyOf('" + c.id + "','Context')",
            contextText ? "" : "sub",
          ) +
          "</td><td>" +
          btn(
            esc(latest(c, "Note") || "+ Note"),
            h,
            latest(c, "Note") ? "" : "sub",
          ) +
          "</td><td>" +
          ts
            .concat(openFor(o))
            .map((t) =>
              btn(
                (t.link === o.id ? "<small>NGO</small>" : "") +
                  esc(t.text) +
                  "<small>" +
                  date(t.d) +
                  "</small>",
                "editTask('" + t.id + "')",
                "follow",
              ),
            )
            .join("") +
          btn("+ Add", "editTask('','','" + c.id + "')", "sub") +
          "</td></tr>"
        );
      })
      .join("") +
    "</tbody></table></div>" +
    (!rows.length ? empty("No matching centres.") : "");
  $("foot").innerHTML =
    "<span>Select a centre or NGO name to open its notes.</span>" +
    btn("CSV template ↓", "templateCSV()");
}
function centre(id) {
  let b = D(),
    c = b.centres.find((x) => x.id === id);
  form(
    c ? "Edit centre" : "Add centre",
    field("ngo", "NGO", c?.ngo) +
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
    },
  );
}
function historyOf(id, kind = "Note") {
  let c = D()
      .centres.concat(D().orgs)
      .find((x) => x.id === id),
    centre = !!c.name;

  pop(
    c.ngo + (centre ? " · " + c.name : ""),
    '<div class="line sub">' +
      (centre
        ? btn("Edit centre", "centre('" + id + "')")
        : "General NGO notes") +
      btn("+ To-do", "editTask('','','" + id + "')") +
      "</div>" +
      (centre ? "" : founderBox(c)) +
      openFor(c)
        .map(
          (t) =>
            '<div class="log">' +
            btn(esc(t.text) + " · " + date(t.d), "editTask('" + t.id + "')") +
            "</div>",
        )
        .join("") +
      '<form id="record">' +
      (centre
        ? '<label>Section<select name="kind"><option ' +
          (kind === "Context" ? "selected" : "") +
          ">Context</option><option " +
          (kind === "Note" ? "selected" : "") +
          ">Note</option></select></label>"
        : "") +
      field("note", "New entry", "", "area") +
      voiceBtn("record") +
      ' <button class="rose">Save entry</button></form>' +
      c.history
        .map(
          (x, i) =>
            '<div class="log"><div class="line"><small>' +
            esc(x.kind || "Note") +
            " · " +
            date(x.d) +
            "</small>" +
            (x.kind === "Issue"
              ? btn(
                  "Resolve",
                  "resolveIssue('" + id + "'," + i + ")",
                  "sub light",
                )
              : "") +
            '</div><p class="body">' +
            esc(x.text) +
            "</p></div>",
        )
        .join(""),
  );
  $("record").onsubmit = (e) => {
    e.preventDefault();
    let data = new FormData(e.target);
    if (!data.get("note").trim()) return;
    c.history.unshift({
      text: data.get("note").trim(),
      kind: data.get("kind") || "Note",
      d: Date.now(),
    });
    save();
    sheet();
    historyOf(id, data.get("kind") || "Note");
  };
}
function resolveIssue(id, i) {
  D().centres.find((c) => c.id === id).history[i].kind = "Resolved";
  save();
  sheet();
  historyOf(id);
}

function templateCSV() {
  let a = document.createElement("a");
  a.href = URL.createObjectURL(
    new Blob(["Centre name,NGO name\r\n"], { type: "text/csv" }),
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
    "Import centres into " + regions[r],
    '<p class="quiet">Use two columns in order. First <b>Centre name</b>, then <b>NGO name</b>. Each row adds one centre to this region. A header row is optional.</p>' +
      btn("Download CSV template", "templateCSV()", "sub light") +
      '<input id="file" type="file" accept=".csv,text/csv"><div id="preview"></div><p class="sub">Names are matched ignoring case and extra spaces. New pairs are added. Missing rows stay in the notebook. Renames count as new pairs.</p><div class="actions">' +
      btn("Cancel", "modal.close()") +
      '<button class="rose" id="importBtn" disabled>Import</button></div>',
  );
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
      if (headers.length !== 2)
        throw Error(
          "Use exactly two columns, Centre name followed by NGO name.",
        );
      let ngoHeader = (x) =>
          ["ngo", "ngoname", "organisation", "organization"].includes(x),
        centreHeader = (x) =>
          ["centre", "centrename", "center", "centername"].includes(x);
      if (ngoHeader(headers[0]) && centreHeader(headers[1]))
        throw Error(
          "Swap your columns so Centre name comes first and NGO name second.",
        );
      if (centreHeader(headers[0]) && ngoHeader(headers[1])) data.shift();
      let seen = new Set(D().centres.map((x) => identity(x.ngo, x.name))),
        skip = 0,
        other = 0,
        known = 0;
      csvRows = [];
      for (let row of data) {
        let ngo = row[a],
          name = row[b];
        if (!ngo || !name || row.length !== 2) {
          skip++;
          continue;
        }
        let k = identity(ngo, name);
        if (seen.has(k)) {
          known++;
          continue;
        }
        seen.add(k);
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
      button.disabled = !csvRows.length;
    } catch (e) {
      p.textContent = e.message;
    }
  };
  button.onclick = () => {
    if (!csvRows.length) return;
    let old = D().centres;
    D().centres = old.concat(csvRows);
    syncOrgs();
    notify(csvRows.length + " centres added to " + regions[r]);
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
      ...b.notes.map((n) => [
        i,
        n.id,
        i === 2 ? "Feedback" : "General notes",
        n.title + " " + n.text,
      ]),
      ...b.tasks.map((t) => [i, t.id, i === 2 ? "To-do" : "Reminder", t.text]),
      ...(i === 2
        ? []
        : b.centres
            .concat(b.orgs)
            .map((c) => [
              i,
              c.id,
              c.ngo + " " + (c.name || ""),
              [
                ...Object.values(c.founder || {}),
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
    if (b.notes.some((n) => n.id === id)) go(i, 0);
    else if (b.tasks.some((t) => t.id === id)) {
      go(i, 3);
      $("page").querySelector("details")?.setAttribute("open", "");
    } else {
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
