const view = document.getElementById("view");
const STATUSES = ["notsent", "sent", "positive", "refused"];
const LOGO_COLORS = ["#1F2937", "#1E3A5F", "#334155", "#3F3F46", "#44403C", "#164E63"];
const SECTION_KINDS = ["offerLink", "keyPoints", "company", "cv", "letter", "conversation", "contact", "custom"];
const REPEATABLE = ["conversation", "custom"];
const DEFAULT_SECTIONS = { regular: ["offerLink", "keyPoints", "cv"], spontaneous: ["cv"] };
const CONVERSATION_REQUIRED = ["name", "handle", "platform"];
const NEW_ITEM = { extra: { label: "", value: "" }, messages: { date: "", from: "them", text: "" } };
const KEY_FIELDS = ["contract", "salary", "workMode", "experience", "start"];
const KEY_LISTS = ["responsibilities", "requirements"];

const ICONS = {
  inbox: '<path d="M3 12h5l1.5 3h5L16 12h5"/><path d="M3 12l3-7h12l3 7v7H3z"/>',
  search: '<circle cx="11" cy="11" r="7"/><path d="M16 16l5 5"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  filter: '<path d="M3 5h18l-7 8v6l-4 2v-8z"/>',
  chevron: '<path d="M6 9l6 6 6-6"/>',
  up: '<path d="M6 15l6-6 6 6"/>',
  back: '<path d="M15 5l-7 7 7 7"/>',
  edit: '<path d="M4 20h4L19 9l-4-4L4 16z"/>',
  close: '<path d="M6 6l12 12M18 6L6 18"/>',
  upload: '<path d="M12 16V4M6 10l6-6 6 6"/><path d="M4 20h16"/>',
  file: '<path d="M6 3h9l4 4v14H6z"/><path d="M15 3v4h4"/>',
  fileCheck: '<path d="M6 3h9l4 4v14H6z"/><path d="M15 3v4h4"/><path d="M9 13l2 2 4-4"/>',
  mail: '<path d="M3 5h18v14H3z"/><path d="M3 6l9 7 9-7"/>',
  user: '<circle cx="12" cy="8" r="4"/><path d="M4 21c0-4 4-6 8-6s8 2 8 6"/>',
  star: '<path d="M12 3l2.8 5.7 6.2.9-4.5 4.4 1 6.2L12 17.3 6.5 20.2l1-6.2L3 9.6l6.2-.9z"/>',
  chart: '<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>',
  building: '<path d="M4 21V5l8-3v19M12 21V9l8 3v9M2 21h20"/><path d="M7 8h2M7 12h2M7 16h2M15 14h2M15 17h2"/>',
  expand: '<path d="M14 4h6v6M10 20H4v-6M20 4l-7 7M4 20l7-7"/>',
  spark: '<path d="M12 3v5M12 16v5M3 12h5M16 12h5M6 6l3 3M15 15l3 3M18 6l-3 3M9 15l-3 3"/>',
  link: '<path d="M10 14a4 4 0 0 0 6 0l3-3a4 4 0 0 0-6-6l-1 1"/><path d="M14 10a4 4 0 0 0-6 0l-3 3a4 4 0 0 0 6 6l1-1"/>',
  moon: '<path d="M20 14.5A8 8 0 0 1 9.5 4 8 8 0 1 0 20 14.5z"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M2 12h2M20 12h2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
  board: '<path d="M3 4h5v16H3zM10 4h5v10h-5zM17 4h4v13h-4z"/>',
  arrow: '<path d="M5 12h14M13 6l6 6-6 6"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
};
const GRIP = '<svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="currentColor" style="color:var(--dashed)">'
  + [6, 12, 18].map((y) => `<circle cx="9" cy="${y}" r="1.6"/><circle cx="15" cy="${y}" r="1.6"/>`).join("") + "</svg>";

let userId; // undefined tant que Firebase n'a pas répondu, null si déconnecté
let me = null; // { uid, admin, llm } renvoyé par /api/me
let profileCvs = []; // CV du profil, proposés dans le formulaire et pour l'e-mail spontané
let apps = [];
let appsLoaded = false;
let rerender = () => {};

// ---------- Utilitaires ----------

function icon(name, size = 16, attrs = 'stroke="currentColor" stroke-width="1.75"') {
  return `<svg aria-hidden="true" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" ${attrs} stroke-linecap="square">${ICONS[name]}</svg>`;
}

function esc(text) {
  return String(text ?? "").replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
}

async function api(path, options = {}) {
  const isJson = options.body && !(options.body instanceof Blob);
  const resp = await fetch(path, {
    ...options,
    headers: isJson ? { "Content-Type": "application/json" } : {},
    body: isJson ? JSON.stringify(options.body) : options.body,
  });
  if (resp.status === 204) return null;
  const data = await resp.json().catch(() => ({}));
  if (!resp.ok) {
    if (resp.status !== 401) track("client_error", { ok: false, error: `${options.method || "GET"} ${path.split("?")[0].replace(/\/[\w-]{12,}/g, "/:id")} ${resp.status}` });
    throw Object.assign(new Error(data.detail || `Error ${resp.status}`), { status: resp.status });
  }
  return data;
}

// Petite notification en bas de l'écran, qui disparaît seule.
function toast(text, kind = "success") {
  const el = document.getElementById("toasts").appendChild(document.createElement("div"));
  el.className = `toast ${kind}`;
  el.textContent = text;
  setTimeout(() => {
    el.classList.add("leaving");
    setTimeout(() => el.remove(), 220);
  }, 3200);
}

function fmtDate(iso) {
  if (!iso) return "";
  const d = new Date(iso);
  const opts = { month: "short", day: "numeric" };
  if (d.getFullYear() !== new Date().getFullYear()) opts.year = "numeric";
  return d.toLocaleDateString(LOCALES[lang], opts);
}

function logoColor(name) {
  let hash = 0;
  for (const c of name) hash = (hash * 31 + c.charCodeAt(0)) >>> 0;
  return LOGO_COLORS[hash % LOGO_COLORS.length];
}

function logo(name, big = false) {
  return `<div class="logo${big ? " big" : ""}" aria-hidden="true" style="background:${logoColor(name)}">${esc(name.charAt(0).toUpperCase())}</div>`;
}

function statusTag(status, big = false) {
  return `<span class="status status-${status}${big ? " big" : ""}">${t("status." + status)}</span>`;
}

function backLink(href, label) {
  return `<a class="back" href="${href}">${icon("back", 14, 'stroke="currentColor" stroke-width="2"')}${label}</a>`;
}

function fileUrl(file, download = false) {
  return `/api/files/${file.id}${download ? "?download=1" : ""}`;
}

function pagesLabel(n) {
  return t(n === 1 ? "file.page" : "file.pages", { n });
}

function section(app, kind) {
  return app.sections.find((s) => s.kind === kind);
}

async function loadApps() {
  apps = await api("/api/applications");
  appsLoaded = true;
  apps.sort((a, b) => (a.lastStatusChangeAt < b.lastStatusChangeAt ? 1 : -1));
  renderNav();
}

// ---------- Barre latérale et routes ----------

const NAV = [
  ["offers", "search", "nav.offers"],
  ["companies", "building", "nav.companies"],
  ["agent", "link", "nav.agent"],
  ["profile", "user", "nav.profile"],
];

function renderNav() {
  const page = location.hash.split("/")[1] || "";
  const current = (on) => (on ? ' aria-current="page"' : "");
  const links = NAV.map(([key, ic, label]) => `<a href="#/${key}"${current(page === key)}>${icon(ic, 18)}<span>${t(label)}</span></a>`).join("");
  document.getElementById("nav").innerHTML = userId ? `
    <a href="#/"${current(!NAV.some(([key]) => key === page) && !["stats", "review"].includes(page))}>${icon("inbox", 18)}<span class="grow">${t("nav.box")}</span><span class="count">${apps.length}</span></a>
    ${links}
    ${me?.admin
      ? `<a href="#/stats"${current(page === "stats")}>${icon("chart", 18)}<span>${t("nav.stats")}</span></a>`
      : `<a href="#/review"${current(page === "review")}>${icon("star", 18)}<span>${t("nav.review")}</span></a>`}` : "";
  const mac = /Mac|iPhone|iPad/.test(navigator.platform);
  document.getElementById("quick").innerHTML = userId
    ? `<button class="quick" type="button" data-palette>${icon("search", 15)}<span class="grow">${t("palette.open")}</span><kbd>${mac ? "⌘" : "Ctrl"}</kbd><kbd>K</kbd></button>`
    : "";
  const dark = document.documentElement.dataset.theme === "dark";
  document.getElementById("theme").innerHTML = `<button class="theme-btn" type="button" data-theme-toggle aria-pressed="${dark}">${icon(dark ? "sun" : "moon", 16)}<span class="label">${t(dark ? "theme.light" : "theme.dark")}</span></button>`;
  // Connecté, la langue se choisit dans le profil.
  document.getElementById("lang").innerHTML = userId ? "" : Object.keys(LOCALES)
    .map((code) => `<button type="button" data-lang="${code}" aria-pressed="${code === lang}">${code.toUpperCase()}</button>`)
    .join("");
}

document.querySelector(".sidebar").addEventListener("click", (e) => {
  if (e.target.closest("[data-palette]")) openPalette();
  if (e.target.closest("[data-theme-toggle]")) toggleTheme();
});

// Revenir au thème du navigateur remet le réglage sur « auto » : l'appli suit alors de nouveau ses changements.
function toggleTheme() {
  const next = document.documentElement.dataset.theme === "dark" ? "light" : "dark";
  setTheme(next === (themeQuery.matches ? "dark" : "light") ? "auto" : next);
  renderNav();
  rerender();
}

document.getElementById("lang").onclick = (e) => {
  const code = e.target.dataset.lang;
  if (!code) return;
  setLang(code);
  track("lang_changed", { to: code });
  renderNav();
  rerender();
};

function route() {
  const [, page, id, sub] = location.hash.split("/");
  view.className = "";
  view.onclick = view.oninput = view.onchange = view.onsubmit = null;
  view.ondragstart = view.ondragend = view.ondragover = view.ondragleave = view.ondrop = null;
  if (page !== "new" && sub !== "edit") form = null;
  renderNav();
  if (!userId) return showLogin();
  if (page === "signout") {
    track("signed_out");
    flushEvents();
    location.hash = "#/";
    return authApi.signOut();
  }
  track("$pageview", { page: pageName(location.hash) });
  if (page === "offers") return showOfferSearch();
  if (page === "companies") return showCompanies();
  if (page === "agent") return showAgent();
  if (page === "profile") return showProfile();
  if (page === "stats") return showStats();
  if (page === "review") return showReview();
  if (page === "new") return showNew();
  if (page === "a" && sub === "edit") return showEdit(id);
  if (page === "a") return showDetail(id);
  return showBox();
}

window.onhashchange = route;

// ---------- Box ----------

const BOX_VIEWS = ["date", "company", "board"];
const FOLLOW_UP_DAYS = 14;
const box = { filter: "all", menuOpen: false, query: "", ioOpen: false, view: "date", closed: new Set(), notice: null };
try {
  if (BOX_VIEWS.includes(localStorage.getItem("boxView"))) box.view = localStorage.getItem("boxView");
} catch {}

// Envoyée depuis au moins 14 jours, sans réponse ni prochaine étape : à relancer.
function needsFollowUp(a) {
  if (a.status !== "sent" || a.nextStep?.date) return false;
  return Date.now() - new Date(a.lastStatusChangeAt).getTime() >= FOLLOW_UP_DAYS * 864e5;
}

function followUpTag(a) {
  return needsFollowUp(a) ? `<span class="followup-tag">${t("followup.tag")}</span>` : "";
}

function daysAgo(iso) {
  return Math.floor((Date.now() - new Date(iso).getTime()) / 864e5);
}

async function showBox() {
  view.className = "list";
  rerender = renderBox;
  box.notice = null;
  renderBox();
  try {
    await loadApps();
    renderBox();
  } catch (err) {
    view.innerHTML = `<div class="banner error" role="status">${esc(err.message)}</div>`;
  }
}

function renderBox() {
  const query = box.query.trim().toLowerCase();
  const keep = (a) => box.filter === "all" || a.status === box.filter || (box.filter === "followup" && needsFollowUp(a));
  const shown = apps.filter((a) => (box.view === "board" || keep(a))
    && `${a.company} ${a.jobTitle ?? ""}`.toLowerCase().includes(query));
  const late = apps.filter(needsFollowUp);
  const filters = ["all", ...STATUSES].map((key) => {
    const count = key === "all" ? apps.length : apps.filter((a) => a.status === key).length;
    const label = key === "all" ? t("filter.all") : t("status." + key);
    return `<button type="button" data-filter="${key}" aria-pressed="${box.filter === key}">
      <span class="mark" aria-hidden="true"></span><span class="grow">${label}</span><span class="count">${count}</span></button>`;
  }).join("") + `<button type="button" data-filter="followup" aria-pressed="${box.filter === "followup"}">
      <span class="mark" aria-hidden="true"></span><span class="grow">${t("followup.filter")}</span><span class="count">${apps.filter(needsFollowUp).length}</span></button>`;
  const rows = !appsLoaded ? skeletonRows() : box.view !== "company" ? shown.map(appRow).join("") : groupByCompany(shown).map((g) => {
    const open = !box.closed.has(g.key);
    return `<button class="row group" type="button" data-group="${esc(g.key)}" aria-expanded="${open}">
        ${icon("chevron", 16, 'stroke="currentColor" stroke-width="2"')}<strong class="grow">${esc(g.name)}</strong><span class="count">${g.apps.length}</span>
      </button>${open ? g.apps.map(appRow).join("") : ""}`;
  }).join("");
  const views = BOX_VIEWS.map((v) =>
    `<button class="btn" type="button" data-view="${v}" aria-pressed="${box.view === v}">${v === "board" ? icon("board", 15) : ""}${t("box.by." + v)}</button>`).join("");
  const filterLabel = box.filter === "all" ? t("filter.label")
    : t("filter.active", { status: box.filter === "followup" ? t("followup.filter") : t("status." + box.filter) });
  const followUp = late.length && box.filter !== "followup" && box.view !== "board"
    ? `<div class="banner followup" role="status"><span class="grow">${t(late.length === 1 ? "followup.one" : "followup.many", { n: late.length, days: FOLLOW_UP_DAYS })}</span>
        <button class="btn" type="button" data-filter="followup">${t("followup.show")}</button></div>` : "";
  const list = box.view === "board" ? board(shown) : `
    <section class="table" aria-label="${t("box.applications")}">
      <div class="table-inner">
        <div class="row head"><div class="col-main">${t("box.colMain")}</div><div class="col-status">${t("box.colStatus")}</div><div class="col-date">${t("box.colDate")}</div></div>
        ${rows || `<div class="row"><p class="meta">${t("box.empty")}</p></div>`}
      </div>
    </section>`;

  view.innerHTML = `
    <header class="page-head">
      <h1>${t("nav.box")}</h1>
      <div class="tools">
        <input class="field search" type="search" id="box-search" value="${esc(box.query)}" placeholder="${t("box.search")}" aria-label="${t("box.search")}">
        <div class="seg" role="group" aria-label="${t("box.view")}">${views}</div>
        <div class="menu-wrap">
          <button class="btn" type="button" id="io-btn" aria-haspopup="true" aria-expanded="${box.ioOpen}">${t("io.label")}${icon("chevron", 14, 'stroke="currentColor" stroke-width="2"')}</button>
          ${box.ioOpen ? `<div class="menu wide" role="group" aria-label="${t("io.label")}">
            <button type="button" data-export="csv">${t("io.exportCsv")}</button>
            <button type="button" data-export="json">${t("io.exportJson")}</button>
            <input type="file" accept=".csv,.json" hidden data-import>
            <button type="button" data-action="import">${t("io.import")}</button>
            <p class="help">${t("io.help")}</p>
          </div>` : ""}
        </div>
        <div class="menu-wrap">
          <button class="btn" type="button" id="filter-btn" aria-haspopup="true" aria-expanded="${box.menuOpen}" ${box.view === "board" ? "disabled" : ""}>
            ${icon("filter")}<span>${filterLabel}</span>${icon("chevron", 14, 'stroke="currentColor" stroke-width="2"')}
          </button>
          ${box.menuOpen ? `<div class="menu" role="group" aria-label="${t("filter.group")}">${filters}</div>` : ""}
        </div>
        <a class="btn btn-primary" href="#/new">${icon("plus", 16, 'stroke="currentColor" stroke-width="2.25"')}<span>${t("box.new")}</span></a>
      </div>
    </header>
    ${box.notice ? `<p class="banner ${box.notice.cls}" role="status">${esc(box.notice.text)}</p>` : ""}
    ${followUp}
    ${list}`;

  view.onclick = (e) => {
    if (e.target.closest("#filter-btn")) {
      box.menuOpen = !box.menuOpen;
      renderBox();
    }
    if (e.target.closest("#io-btn")) {
      box.ioOpen = !box.ioOpen;
      renderBox();
    }
    const pick = e.target.closest("[data-filter]");
    if (pick) {
      Object.assign(box, { filter: pick.dataset.filter, menuOpen: false });
      renderBox();
    }
    const pickView = e.target.closest("[data-view]");
    if (pickView) {
      box.view = pickView.dataset.view;
      try {
        localStorage.setItem("boxView", box.view);
      } catch {}
      track("box_view", { view: box.view });
      renderBox();
    }
    const group = e.target.closest("[data-group]");
    if (group) {
      const key = group.dataset.group;
      box.closed.has(key) ? box.closed.delete(key) : box.closed.add(key);
      renderBox();
    }
    const exportFmt = e.target.closest("[data-export]")?.dataset.export;
    if (exportFmt) location.href = `/api/export/${exportFmt}`;
    if (e.target.closest('[data-action="import"]')) view.querySelector("[data-import]").click();
  };
  view.oninput = (e) => {
    if (e.target.id !== "box-search") return;
    box.query = e.target.value;
    renderBox();
    const input = document.getElementById("box-search");
    input.focus();
    input.setSelectionRange(input.value.length, input.value.length);
  };
  view.onchange = (e) => {
    if (e.target.dataset.import !== undefined) importFile(e.target.files[0]);
  };
  if (box.view === "board") bindBoard();
}

function skeletonRows() {
  return [68, 52, 74, 46, 60].map((w) => `<div class="row" aria-hidden="true">
      <div class="col-main"><span class="skeleton logo-sk"></span><span class="skeleton" style="width:${w}%"></span></div>
      <div class="col-status"><span class="skeleton" style="width:90px"></span></div>
      <div class="col-date"><span class="skeleton" style="width:56px;margin-left:auto"></span></div></div>`).join("");
}

// ---------- Box : tableau Kanban (une colonne par statut, glisser-déposer) ----------

function board(list) {
  const cols = STATUSES.map((status) => {
    const cards = list.filter((a) => a.status === status);
    return `<section class="col col-${status}" data-col="${status}" aria-label="${t("status." + status)}">
      <div class="col-head"><span class="dot" aria-hidden="true"></span>${t("status." + status)}<span class="count">${cards.length}</span></div>
      <div class="col-body">${cards.map(boardCard).join("") || `<p class="col-empty">${t(appsLoaded ? "board.empty" : "board.loading")}</p>`}</div>
    </section>`;
  }).join("");
  return `<p class="board-hint">${t("board.hint")}</p><div class="board">${cols}</div>`;
}

function boardCard(a) {
  const title = a.jobTitle || (a.type === "spontaneous" ? t("type.spontaneous") : "");
  return `<a class="board-card" href="#/a/${a.id}" draggable="true" data-card="${a.id}">
      <div class="top">${logo(a.company)}<strong>${esc(a.company)}</strong></div>
      ${title ? `<div class="title">${esc(title)}</div>` : ""}
      <div class="foot">${nextStepTag(a)}${followUpTag(a)}<span class="date">${fmtDate(a.lastStatusChangeAt)}</span></div>
    </a>`;
}

function bindBoard() {
  let dragged = null;
  view.ondragstart = (e) => {
    const cardEl = e.target.closest("[data-card]");
    if (!cardEl) return;
    dragged = cardEl.dataset.card;
    e.dataTransfer.effectAllowed = "move";
    e.dataTransfer.setData("text/plain", dragged);
    requestAnimationFrame(() => cardEl.classList.add("dragging"));
  };
  view.ondragend = (e) => {
    e.target.closest("[data-card]")?.classList.remove("dragging");
    view.querySelectorAll(".col.over").forEach((c) => c.classList.remove("over"));
  };
  view.ondragover = (e) => {
    const col = e.target.closest("[data-col]");
    if (!col || !dragged) return;
    e.preventDefault();
    view.querySelectorAll(".col.over").forEach((c) => c !== col && c.classList.remove("over"));
    col.classList.add("over");
  };
  view.ondragleave = (e) => {
    const col = e.target.closest("[data-col]");
    if (col && !col.contains(e.relatedTarget)) col.classList.remove("over");
  };
  view.ondrop = (e) => {
    const col = e.target.closest("[data-col]");
    if (!col || !dragged) return;
    e.preventDefault();
    moveTo(dragged, col.dataset.col);
    dragged = null;
  };
}

// Change le statut tout de suite à l'écran, puis l'enregistre ; revient en arrière en cas d'erreur.
async function moveTo(id, status) {
  const a = apps.find((x) => x.id === id);
  if (!a || a.status === status) return renderBox();
  const before = { status: a.status, lastStatusChangeAt: a.lastStatusChangeAt };
  Object.assign(a, { status, lastStatusChangeAt: new Date().toISOString() });
  renderBox();
  try {
    Object.assign(a, await api(`/api/applications/${id}/status`, { method: "PATCH", body: { status } }));
    toast(t("board.moved", { company: a.company, status: t("status." + status) }));
  } catch (err) {
    Object.assign(a, before);
    toast(err.message, "error");
  }
  renderBox();
}

function appRow(a) {
  return `
    <div class="row">
      <div class="col-main">${logo(a.company)}
        <a class="row-link" href="#/a/${a.id}"><strong>${esc(a.company)}</strong><span>${esc(a.jobTitle || (a.type === "spontaneous" ? t("type.spontaneous") : ""))}</span></a>
        ${nextStepTag(a)}${followUpTag(a)}
      </div>
      <div class="col-status">${statusTag(a.status)}</div>
      <div class="col-date">${fmtDate(a.lastStatusChangeAt)}</div>
    </div>`;
}

// Groupes par entreprise, dans l'ordre alphabétique ; dans un groupe, l'ordre de `apps` (par date).
function groupByCompany(list) {
  const groups = new Map();
  for (const a of list) {
    const key = a.company.trim().toLowerCase();
    if (!groups.has(key)) groups.set(key, { key, name: a.company.trim(), apps: [] });
    groups.get(key).apps.push(a);
  }
  return [...groups.values()].sort((a, b) => a.name.localeCompare(b.name, LOCALES[lang]));
}

async function importFile(file) {
  if (!file) return;
  const fmt = file.name.toLowerCase().endsWith(".json") ? "json" : "csv";
  box.ioOpen = false;
  try {
    const r = await api(`/api/import/${fmt}`, { method: "POST", body: file });
    toast(t("io.imported", { n: r.imported }));
    await loadApps();
  } catch (err) {
    box.notice = { cls: "error", text: err.message };
  }
  renderBox();
}

// ---------- Page d'une candidature ----------

async function showDetail(id) {
  rerender = () => {};
  view.innerHTML = "";
  let app;
  try {
    app = await api(`/api/applications/${id}`);
  } catch (err) {
    view.innerHTML = backLink("#/", t("back.box")) + `<div class="banner error" role="status">${esc(err.message)}</div>`;
    return;
  }
  overlaid = "";
  const expanded = { prep: !app.prep }; // préparation repliée dès qu'elle existe
  const prep = { loading: false, error: "" };
  rerender = () => renderDetail(app, expanded, prep);
  rerender();
  view.onclick = async (e) => {
    const expand = e.target.closest("[data-expand]");
    if (expand) {
      e.preventDefault(); // dans l'en-tête de la préparation, ne pas la replier
      overlaid = overlaid === expand.dataset.expand ? "" : expand.dataset.expand;
      return rerender();
    }
    const summary = e.target.closest("#prep > summary");
    if (summary) expanded.prep = !summary.parentElement.open; // le clic précède l'ouverture native
    if (e.target.closest("[data-prep]")) {
      expanded.prep = true;
      const updated = await runPrep(app, prep, rerender);
      if (updated) app = updated;
      rerender();
    }
    if (e.target.closest("[data-copy-prep]")) navigator.clipboard.writeText(app.prep.text);
  };
}

function paras(text) {
  return text.split(/\n\s*\n/).map((p) => `<p>${esc(p.trim())}</p>`).join("");
}

// Carte de la page candidature affichée par-dessus le reste (clé de la carte, ou "").
let overlaid = "";

addEventListener("keydown", (e) => {
  if (e.key === "Escape" && overlaid) {
    overlaid = "";
    rerender();
  }
});

function expandButton(key) {
  const open = overlaid === key;
  return `<button class="icon-btn" type="button" data-expand="${key}" aria-label="${t(open ? "card.close" : "card.expand")}">${icon(open ? "close" : "expand", 16, 'stroke="currentColor" stroke-width="2"')}</button>`;
}

function card(title, body, { cls = "", aside = "", key = "" } = {}) {
  const over = key && overlaid === key ? " overlaid" : "";
  return `<section class="card ${cls}${over}"><div class="card-head"><h2>${title}</h2><div class="head-tools">${aside}${key ? expandButton(key) : ""}</div></div><div class="card-body">${body}</div></section>`;
}

function kv(key, value) {
  return `<div class="kv"><div class="k">${key}</div><div class="v">${value}</div></div>`;
}

function keyPointsCard(s) {
  const values = KEY_FIELDS.filter((k) => s[k]).map((k) => kv(t("key." + k), esc(s[k]))).join("");
  const lists = KEY_LISTS.filter((k) => s[k]?.length)
    .map((k) => `<div><div class="micro">${t("key." + k)}</div><ul>${s[k].map((i) => `<li>${esc(i)}</li>`).join("")}</ul></div>`)
    .join("") + whyBlock(s.why, "key.whyOffer");
  if (!values && !lists) return "";
  return card(t("section.keyPoints"),
    (values ? `<div class="key-values">${values}</div>` : "") + (lists ? `<div class="key-lists">${lists}</div>` : ""),
    { cls: "key", key: "keyPoints" });
}

function whyBlock(text, labelKey) {
  return text ? `<div><div class="micro">${t(labelKey)}</div><div class="prose">${paras(text)}</div></div>` : "";
}

function companyCard(s) {
  if (!s || !(s.summary || s.why)) return "";
  return card(t("section.company"),
    (s.summary ? `<div class="prose clamp">${paras(s.summary)}</div>` : "") + whyBlock(s.why, "key.whyCompany"), { key: "company" });
}

function offerCard(s) {
  if (!s?.rawText && !s?.url) return "";
  const open = s.url ? `<a class="link" href="${esc(s.url)}" target="_blank" rel="noopener">${t("detail.openOriginal")}</a>` : "";
  const body = s.rawText ? `<div class="prose clamp">${paras(s.rawText)}</div>` : `<a class="link" href="${esc(s.url)}" target="_blank" rel="noopener">${esc(s.url)}</a>`;
  return card(t("detail.jobOffer"), body, { cls: "wide", aside: open, key: "offer" });
}

function cvCard(s, app, cls) {
  if (!s?.file) return "";
  const f = s.file;
  const when = app.sentAt ? t("file.versionSent", { date: fmtDate(app.sentAt) }) : t("file.added", { date: fmtDate(f.addedAt) });
  const regular = app.type === "regular";
  const note = regular ? (s.fromProfile ? t("cv.notPersonalized") : "") : t("cv.usage." + (s.usage || "sent"));
  return card(t(regular || s.usage !== "context" ? "detail.cvSent" : "section.cv"), `
    <div class="file-tile">
      <img src="${fileUrl(f)}/preview" alt="">
      <div class="stack">
        <div><div class="file-name">${esc(f.name)}</div><div class="file-meta">${pagesLabel(f.pages)} · ${when}</div>
          ${note ? `<div class="file-meta">${note}</div>` : ""}</div>
        <div class="actions">
          <a class="btn" href="${fileUrl(f)}" target="_blank" rel="noopener">${t("file.open")}</a>
          <a class="btn" href="${fileUrl(f, true)}">${t("file.download")}</a>
        </div>
      </div>
    </div>`, { cls, key: "cv" });
}

function contactCard(s) {
  if (!s) return "";
  const parts = [];
  if (s.name || s.position) {
    parts.push(`<div class="kv">${s.name ? `<div class="person">${esc(s.name)}</div>` : ""}${s.position ? `<div class="meta">${esc(s.position)}</div>` : ""}</div>`);
  }
  if (s.phone) parts.push(kv(t("contact.phone"), `<a class="link" href="tel:${esc(s.phone.replace(/\s/g, ""))}">${esc(s.phone)}</a>`));
  if (s.email) parts.push(kv(t("contact.email"), `<a class="link" href="mailto:${esc(s.email)}">${esc(s.email)}</a>`));
  for (const x of s.extra || []) if (x.value) parts.push(kv(esc(x.label), esc(x.value)));
  return parts.length ? card(t("detail.contact"), parts.join(""), { cls: "contact", key: "contact" }) : "";
}

function conversationCards(app, main = false) {
  return app.sections.filter((s) => s.kind === "conversation").map((s, i) => {
    const who = `<div class="mail-meta${main ? " inline" : ""}"><span>${esc(s.name)}</span><div>${esc(s.platform)}: <span>${esc(s.handle)}</span></div></div>`;
    const messages = (s.messages || []).filter((m) => m.text).map((m) => `<div class="rule"></div>
      <div class="micro">${m.date ? `${fmtDate(m.date)} · ` : ""}${esc(sender(s, m.from))}</div><div class="prose${main ? " big" : ""}">${paras(m.text)}</div>`).join("");
    return card(t("section.conversation"), who + (messages ? `<div class="clamp">${messages}</div>` : ""), { cls: main ? "key" : "", key: `conv${i}` });
  }).join("");
}

// Auteur d'un message : la personne de la conversation ou l'utilisateur.
function sender(conversation, from) {
  return from === "me" ? t("conv.me") : conversation.name || t("conv.them");
}

function letterCard(s) {
  if (!s || !(s.file || s.text)) return "";
  let body = s.text ? `<div class="prose clamp">${paras(s.text)}</div>` : "";
  if (s.file) body += `<div class="actions"><a class="btn" href="${fileUrl(s.file)}" target="_blank" rel="noopener">${t("detail.openLetter")}</a></div>`;
  return card(t("section.letter"), body, { aside: s.file ? `<span class="meta">${esc(s.file.name)}</span>` : "", key: "letter" });
}

function customCards(app) {
  return app.sections.filter((s) => s.kind === "custom" && (s.title || s.content))
    .map((s, i) => card(esc(s.title || t("section.custom")), `<div class="prose clamp">${paras(s.content)}</div>`, { key: `custom${i}` })).join("");
}

function row(...cards) {
  const html = cards.join("");
  return html ? `<div class="cards">${html}</div>` : "";
}

function renderDetail(app, expanded, prep) {
  const regular = app.type === "regular";
  const dates = [t("detail.updated", { date: fmtDate(app.lastStatusChangeAt) })];
  if (app.sentAt) dates.push(t("detail.sent", { date: fmtDate(app.sentAt) }));
  const reference = [contactCard(section(app, "contact"))];
  const blocks = regular
    ? [keyPointsCard(section(app, "keyPoints") || {}),
       prepCard(app, prep, expanded.prep),
       row(companyCard(section(app, "company"))),
       row(offerCard(section(app, "offerLink")), cvCard(section(app, "cv"), app, "narrowish")),
       row(...reference, conversationCards(app), letterCard(section(app, "letter")), customCards(app))]
    : [conversationCards(app, true),
       prepCard(app, prep, expanded.prep),
       row(companyCard(section(app, "company"))),
       row(...reference, cvCard(section(app, "cv"), app), letterCard(section(app, "letter")), customCards(app))];

  view.innerHTML = `
    ${backLink("#/", t("back.box"))}
    <header class="detail-head">
      <div class="identity">${logo(app.company, true)}
        <div class="stack" style="gap:2px;min-width:0">
          <h1>${esc(regular ? app.jobTitle || app.company : app.company)}</h1>
          <div class="sub">${esc(regular ? app.company : app.jobTitle || t("type.spontaneous"))}</div>
        </div>
      </div>
      <div class="meta-bar">
        <span class="type-tag">${t(regular ? "type.regular" : "type.spontaneousShort")}</span>
        ${statusTag(app.status, true)}
        <span class="meta">${dates.join(" · ")}</span>
        <a class="btn" href="#/a/${app.id}/edit">${icon("edit")}${t("detail.edit")}</a>
      </div>
    </header>
    ${nextStepBanner(app)}
    ${blocks.filter(Boolean).join("")}
    ${repliesCard(app)}
    ${overlaid ? '<div class="backdrop" data-expand=""></div>' : ""}`;
  // Fondu en bas des textes coupés : la carte agrandie les montre en entier.
  for (const el of view.querySelectorAll(".clamp")) el.classList.toggle("cut", el.scrollHeight > el.clientHeight);
}

// ---------- Formulaire (création et modification) ----------

let form = null;
let nextSectionId = 1;
let prefill = null;

function newSection(kind, values = {}) {
  const base = {
    offerLink: { url: "", paste: "" },
    keyPoints: { ...Object.fromEntries([...KEY_FIELDS, ...KEY_LISTS].map((k) => [k, ""])), why: "", filledByAi: false },
    company: { summary: "", why: "", filledByAi: false },
    cv: {},
    letter: { text: "" },
    conversation: { name: "", handle: "", platform: "", messages: [] },
    contact: { name: "", position: "", email: "", phone: "", extra: [] },
    custom: { title: "", content: "" },
  }[kind];
  const s = { ...base, ...values, kind, id: values.id || `s${nextSectionId++}` };
  if (kind === "keyPoints") for (const k of KEY_LISTS) if (Array.isArray(s[k])) s[k] = s[k].join("\n");
  for (const list of Object.keys(NEW_ITEM)) if (s[list]) s[list] = s[list].map((x) => ({ ...x }));
  return s;
}

function startForm(type, values = {}) {
  form = {
    type, company: "", jobTitle: "", status: "notsent", ai: "idle", menuOpen: false, saving: false, error: "",
    ...values,
    sections: (values.sections || DEFAULT_SECTIONS[type].map((kind) => ({ kind }))).map((s) => newSection(s.kind, s)),
  };
}

function showNew() {
  view.className = "";
  if (!form && prefill) {
    const { type = "regular", url, rawText, ...basics } = prefill;
    startForm(type, basics);
    if (type === "regular") Object.assign(section(form, "offerLink"), { url, paste: rawText });
    prefill = null;
  }
  rerender = () => (form ? renderForm() : renderTypeStep());
  rerender();
}

function renderTypeStep() {
  view.innerHTML = `<div class="narrow">
    ${backLink("#/", t("back.box"))}
    <h1>${t("form.newTitle")}</h1>
    <div class="type-cards">
      <button class="btn type-card" type="button" data-type="regular">${icon("fileCheck", 28, 'stroke="currentColor" style="color:var(--accent-text)" stroke-width="1.5"')}${t("type.regular")}</button>
      <button class="btn type-card" type="button" data-type="spontaneous">${icon("mail", 28, 'stroke="currentColor" style="color:var(--accent-text)" stroke-width="1.5"')}${t("type.spontaneous")}</button>
    </div></div>`;
  view.onclick = (e) => {
    const pick = e.target.closest("[data-type]");
    if (!pick) return;
    startForm(pick.dataset.type);
    renderForm();
  };
}

async function showEdit(id) {
  rerender = () => {};
  view.innerHTML = "";
  if (!form || form.id !== id) {
    try {
      startForm(null, await api(`/api/applications/${id}`));
    } catch (err) {
      view.innerHTML = backLink("#/", t("back.box")) + `<div class="banner error" role="status">${esc(err.message)}</div>`;
      return;
    }
  }
  rerender = renderForm;
  renderForm();
}

function input(key, label, { type = "text", value = "", sec = "", ph = "", attrs = "", area = 0 } = {}) {
  const data = `data-key="${key}"${sec ? ` data-sec="${sec}"` : ""} ${attrs}`;
  const control = area
    ? `<textarea class="field" rows="${area}" placeholder="${esc(ph)}" ${data}>${esc(value)}</textarea>`
    : `<input class="field" type="${type}" placeholder="${esc(ph)}" value="${esc(value)}" ${data}>`;
  return `<label class="lbl"><span>${label}</span>${control}</label>`;
}

function chooser(s, labelKey) {
  return `<input type="file" accept="application/pdf" hidden data-file="${s.id}">
    <button class="btn" type="button" data-action="choose">${t(labelKey)}</button>`;
}

function dropZone(s, textKey) {
  const file = s._pending ? { name: s._pending.name } : s.file;
  if (file) {
    const meta = s._pending ? t("form.fileReady") : `${pagesLabel(file.pages)} · ${t("file.added", { date: fmtDate(file.addedAt) })}`;
    return `<div class="file-row">${icon("file", 22, 'stroke="currentColor" style="color:var(--muted)" stroke-width="1.5"')}
      <div><span class="file-name">${esc(file.name)}</span><span class="file-meta">${meta}</span></div>
      ${chooser(s, "form.replaceFile")}</div>`;
  }
  return `<div class="drop" data-drop="${s.id}">${icon("upload", 22, 'stroke="currentColor" style="color:var(--muted)" stroke-width="1.5"')}
    <span>${t(textKey)}</span>
    ${chooser(s, "form.chooseFile")}</div>`;
}

// Choix d'un CV du profil, puis la mention propre au type de candidature.
function cvChoices(s) {
  const pick = profileCvs.length ? `<label class="lbl"><span>${t("form.profileCv")}</span><select class="field" data-profile-cv="${s.id}">
      <option value="">—</option>${profileCvs.map((cv, i) => `<option value="${i}">${esc(cv.title)}</option>`).join("")}</select></label>` : "";
  if (!(s._pending || s.file)) return pick;
  if (form.type === "regular") return pick + (s.fromProfile ? `<p class="help">${t("cv.notPersonalized")}</p>` : "");
  return pick + `<label class="lbl"><span>${t("form.cvUsage")}</span><select class="field" data-key="usage" data-sec="${s.id}">
      ${["sent", "context"].map((v) => `<option value="${v}" ${(s.usage || "sent") === v ? "selected" : ""}>${t("cv.usage." + v)}</option>`).join("")}</select></label>`;
}

// Le PDF du profil est copié dans la candidature : retirer l'un ne supprime pas l'autre.
async function pickProfileCv(s, cv) {
  const res = await fetch(fileUrl(cv.file));
  if (!res.ok) {
    form.error = t("form.profileCvError");
    return renderForm();
  }
  setFile(s.id, new File([await res.blob()], cv.file.name, { type: "application/pdf" }), true);
  s._profileFileId = cv.file.id; // contexte pour l'IA tant que la copie n'est pas envoyée
}

function aiBanner(where) {
  const f = form;
  if (f.ai === "loading") {
    return where === "link"
      ? `<div class="banner loading" role="status"><span>${t("ai.reading")}</span><div class="progress"></div></div>`
      : `<p class="banner loading" role="status">${t("ai.filling")}</p>`;
  }
  if (f.ai === "error" && where === "link") return `<p class="banner error" role="status">${esc(f.aiError)}</p>`;
  if (f.ai === "done") {
    return where === "link"
      ? `<p class="banner success" role="status">${t("ai.retrieved", { source: esc(f.aiSource) })}</p>`
      : `<p class="banner success">${t("ai.filled")}</p>`;
  }
  if (where === "link") return `<p class="help">${t(f.id ? "ai.helpEdit" : "ai.help")}</p>`;
  return `<p class="banner neutral">${t(section(f, "keyPoints").filledByAi ? "ai.filled" : "ai.idle")}</p>`;
}

function sectionBody(s) {
  const id = s.id;
  const busy = form.ai === "loading" ? "disabled" : "";
  switch (s.kind) {
    case "offerLink":
      return `<div class="fields">${input("url", t("form.offerUrl"), { type: "url", value: s.url, sec: id, ph: "https://" })}
          <button class="btn ${s.fetchedAt || form.ai === "done" ? "" : "btn-primary"}" type="button" data-action="fetch" ${busy}>${t(s.fetchedAt || form.ai === "done" ? "form.fetchAgain" : "form.fetch")}</button></div>
        <label class="check"><input type="checkbox" data-action="with-company" ${form.withCompany ? "checked" : ""} ${busy}>${t("form.withCompany")}</label>
        ${aiBanner("link")}
        ${input("paste", t("form.paste"), { value: s.paste, sec: id, ph: t("form.pastePh"), area: 3 })}`;
    case "keyPoints":
      return `${aiBanner("key")}
        <div class="fields">${KEY_FIELDS.map((k) => input(k, t("key." + k), { value: s[k], sec: id, ph: t("ph." + k), attrs: busy })).join("")}</div>
        <div class="fields">${KEY_LISTS.map((k) => input(k, t("form." + k), { value: s[k], sec: id, ph: t("ph." + k), attrs: busy, area: 4 })).join("")}</div>
        ${input("why", t("form.whyOffer"), { value: s.why, sec: id, ph: t("ph.why"), area: 3 })}`;
    case "company":
      return input("summary", t("form.companySummary"), { value: s.summary, sec: id, ph: t("ph.companySummary"), attrs: busy, area: 3 })
        + input("why", t("form.whyCompany"), { value: s.why, sec: id, ph: t("ph.why"), area: 3 });
    case "cv":
      return dropZone(s, "form.dropCv") + cvChoices(s);
    case "letter": {
      const writing = s._ai === "loading";
      return dropZone(s, "form.dropLetter") + input("text", t("form.letterText"), { value: s.text, sec: id, ph: t("form.letterPh"), area: 4, attrs: writing ? "disabled" : "" })
        + `<div><button class="btn" type="button" data-action="suggest-letter" data-sec="${id}" ${writing ? "disabled" : ""}>${icon("spark")}${t("suggest.letter")}</button></div>`
        + (writing ? `<p class="banner loading" role="status">${t("suggest.loading")}</p>` : "")
        + (s._ai === "error" ? `<p class="banner error" role="status">${esc(s._aiError)}</p>` : "");
    }
    case "conversation":
      return `<div class="fields">
          ${input("name", t("form.name"), { value: s.name, sec: id, ph: t("ph.name"), attrs: "required" })}
          ${input("handle", t("form.handle"), { value: s.handle, sec: id, ph: t("ph.handle"), attrs: "required" })}
          ${input("platform", t("form.platform"), { value: s.platform, sec: id, ph: t("ph.platform"), attrs: "required" })}</div>
        ${s.messages.map((m, i) => `<div class="rule"></div>
          <div class="fields">
            ${input("date", t("form.date"), { type: "date", value: m.date, sec: id, attrs: `data-list="messages" data-i="${i}"` })}
            <label class="lbl"><span>${t("form.from")}</span><select class="field" data-key="from" data-sec="${id}" data-list="messages" data-i="${i}">
              ${["them", "me"].map((v) => `<option value="${v}" ${m.from === v ? "selected" : ""}>${esc(sender(s, v))}</option>`).join("")}</select></label>
            ${removeItemButton(id, "messages", i, t("form.removeMessage"))}</div>
          ${input("text", t("form.message"), { value: m.text, sec: id, ph: t("ph.message"), area: 4, attrs: `data-list="messages" data-i="${i}"` })}`).join("")}
        <div>${addItemButton(id, "messages", t("form.addMessage"))}</div>`;
    case "contact":
      return `<div class="fields">
          ${input("name", t("form.name"), { value: s.name, sec: id, ph: t("ph.name") })}
          ${input("position", t("form.position"), { value: s.position, sec: id, ph: t("ph.position") })}
          ${input("email", t("contact.email"), { type: "email", value: s.email, sec: id, ph: "name@company.com" })}
          ${input("phone", t("contact.phone"), { type: "tel", value: s.phone, sec: id, ph: "+00 0 00 00 00 00" })}</div>
        ${s.extra.map((x, i) => `<div class="fields">
          ${input("label", t("form.fieldName"), { value: x.label, sec: id, ph: t("ph.fieldName"), attrs: `data-list="extra" data-i="${i}"` })}
          ${input("value", t("form.fieldValue"), { value: x.value, sec: id, attrs: `data-list="extra" data-i="${i}"` })}
          ${removeItemButton(id, "extra", i, t("form.removeField"))}</div>`).join("")}
        <div>${addItemButton(id, "extra", t("form.addField"))}</div>`;
    case "custom":
      return input("title", t("form.sectionTitle"), { value: s.title, sec: id, ph: t("ph.sectionTitle") })
        + input("content", t("form.content"), { value: s.content, sec: id, ph: t("ph.content"), area: 4 });
  }
}

// Boutons pour ajouter ou retirer un élément d'une liste de section (champs du contact, messages).
function addItemButton(sec, list, label) {
  return `<button class="btn" type="button" data-action="add-item" data-sec="${sec}" data-list="${list}">${icon("plus", 14, 'stroke="currentColor" stroke-width="2.25"')}${label}</button>`;
}

function removeItemButton(sec, list, i, label) {
  return `<button class="icon-btn boxed" type="button" aria-label="${label}" data-action="remove-item" data-sec="${sec}" data-list="${list}" data-i="${i}">${icon("close", 16, 'stroke="currentColor" stroke-width="2"')}</button>`;
}

function renderForm() {
  const f = form;
  const regular = f.type === "regular";
  const editing = Boolean(f.id);
  const present = new Set(f.sections.map((s) => s.kind));
  const options = SECTION_KINDS
    .filter((k) => (regular || !["offerLink", "keyPoints"].includes(k)) && (REPEATABLE.includes(k) || !present.has(k)))
    .map((k) => `<button class="option" type="button" data-add="${k}"><strong>${t("section." + k)}</strong><span>${t("desc." + k)}</span></button>`)
    .join("");
  const last = f.sections.length - 1;
  const stroke2 = 'stroke="currentColor" stroke-width="2"';
  const sections = f.sections.map((s, i) => {
    const title = t("section." + s.kind);
    return `<section class="mod" aria-label="${title}">
      <div class="mod-head">${GRIP}<h2>${title}</h2>
        <button class="icon-btn" type="button" aria-label="${t("form.moveUp", { title })}" data-action="move" data-sec="${s.id}" data-dir="-1" ${i === 0 ? "disabled" : ""}>${icon("up", 16, stroke2)}</button>
        <button class="icon-btn" type="button" aria-label="${t("form.moveDown", { title })}" data-action="move" data-sec="${s.id}" data-dir="1" ${i === last ? "disabled" : ""}>${icon("chevron", 16, stroke2)}</button>
        <button class="icon-btn" type="button" aria-label="${t("form.remove", { title })}" data-action="remove" data-sec="${s.id}">${icon("close", 16, stroke2)}</button>
      </div>
      <div class="mod-body">${sectionBody(s)}</div></section>`;
  }).join("");
  const typeLabel = t(regular ? "type.regular" : "type.spontaneous");
  const busy = f.ai === "loading" ? "disabled" : "";

  view.innerHTML = `<form class="narrow" id="app-form" novalidate>
    ${editing ? backLink(`#/a/${f.id}`, t("back.application"))
      : `<button class="back" type="button" data-action="change-type">${icon("back", 14, stroke2)}${t("form.changeType")}</button>`}
    <header class="stack">
      <div class="eyebrow">${editing ? typeLabel : t("form.step", { type: typeLabel })}</div>
      <h1>${t(editing ? "form.editTitle" : "form.newTitle")}</h1>
      <p class="lead">${t(editing ? "form.editLead" : "form.newLead")}</p>
    </header>
    <section class="mod" aria-labelledby="h-basics">
      <div class="mod-head"><h2 id="h-basics">${t("form.basics")}</h2></div>
      <div class="mod-body"><div class="fields">
        ${input("company", t("form.company"), { value: f.company, ph: t("ph.company"), attrs: `required ${busy}` })}
        ${input("jobTitle", t(regular ? "form.jobTitle" : "form.aimedPosition"), { value: f.jobTitle, ph: t(regular ? "ph.jobTitle" : "ph.aimedPosition"), attrs: busy })}
        <label class="lbl"><span>${t("form.status")}</span><select class="field" data-key="status">
          ${STATUSES.map((s) => `<option value="${s}" ${s === f.status ? "selected" : ""}>${t("status." + s)}</option>`).join("")}
        </select></label>
      </div></div>
    </section>
    ${sections}
    <div class="menu-wrap" style="align-self:flex-start">
      <button class="btn btn-accent" type="button" data-action="menu" aria-haspopup="true" aria-expanded="${f.menuOpen}">${icon("plus", 16, 'stroke="currentColor" stroke-width="2.25"')}${t("form.addSection")}</button>
      ${f.menuOpen && options ? `<div class="menu left" role="group" aria-label="${t("form.addGroup")}">${options}</div>` : ""}
    </div>
    ${f.error ? `<p class="banner error" role="status">${esc(f.error)}</p>` : ""}
    <div class="form-foot">
      ${editing ? `<button class="btn btn-danger" type="button" data-action="delete">${t("form.delete")}</button>` : ""}
      <div class="actions">
        <a class="btn" href="${editing ? `#/a/${f.id}` : "#/"}">${t("form.cancel")}</a>
        <button class="btn btn-primary" type="submit" ${f.saving ? "disabled" : ""}>${t(editing ? "form.saveChanges" : "form.save")}</button>
      </div>
    </div></form>`;

  view.oninput = onFormInput;
  view.onchange = onFormChange;
  view.onclick = onFormClick;
  view.onsubmit = (e) => {
    e.preventDefault();
    saveForm();
  };
  view.ondragover = (e) => {
    const zone = e.target.closest("[data-drop]");
    if (zone) {
      e.preventDefault();
      zone.classList.add("over");
    }
  };
  view.ondragleave = (e) => e.target.closest("[data-drop]")?.classList.remove("over");
  view.ondrop = (e) => {
    const zone = e.target.closest("[data-drop]");
    if (!zone) return;
    e.preventDefault();
    setFile(zone.dataset.drop, e.dataTransfer.files[0]);
  };
}

function findSection(id) {
  return form.sections.find((s) => s.id === id);
}

function onFormInput(e) {
  const { key, sec, list, i } = e.target.dataset;
  if (!key) return;
  if (!sec) {
    form[key] = e.target.value;
    return;
  }
  const s = findSection(sec);
  if (list) s[list][i][key] = e.target.value;
  else s[key] = e.target.value;
  if ("filledByAi" in s && key !== "why") s.filledByAi = false;
}

function onFormChange(e) {
  if (e.target.dataset.file) setFile(e.target.dataset.file, e.target.files[0]);
  const { profileCv } = e.target.dataset;
  if (profileCv && e.target.value) pickProfileCv(findSection(profileCv), profileCvs[e.target.value]);
}

function setFile(sectionId, file, fromProfile = false) {
  if (!file) return;
  const s = findSection(sectionId);
  s._pending = file;
  if (s.kind === "cv") {
    s.fromProfile = fromProfile;
    delete s._profileFileId;
  }
  renderForm();
}

function onFormClick(e) {
  const add = e.target.closest("[data-add]");
  if (add) {
    form.sections.push(newSection(add.dataset.add));
    form.menuOpen = false;
    return renderForm();
  }
  const el = e.target.closest("[data-action]");
  if (!el) return;
  const s = el.dataset.sec && findSection(el.dataset.sec);
  const list = form.sections;
  switch (el.dataset.action) {
    case "change-type":
      form = null;
      return renderTypeStep();
    case "menu":
      form.menuOpen = !form.menuOpen;
      break;
    case "with-company":
      form.withCompany = el.checked;
      break;
    case "move": {
      const i = list.indexOf(s);
      const j = i + Number(el.dataset.dir);
      [list[i], list[j]] = [list[j], list[i]];
      break;
    }
    case "remove":
      list.splice(list.indexOf(s), 1);
      break;
    case "add-item":
      s[el.dataset.list].push({ ...NEW_ITEM[el.dataset.list] });
      break;
    case "remove-item":
      s[el.dataset.list].splice(Number(el.dataset.i), 1);
      break;
    case "choose":
      return el.previousElementSibling.click();
    case "fetch":
      return fetchOffer();
    case "suggest-letter":
      return suggestLetter(s);
    case "delete":
      return deleteApplication();
  }
  renderForm();
}

async function fetchOffer() {
  const link = section(form, "offerLink");
  const kp = section(form, "keyPoints");
  if (!link.url.trim() && !link.paste.trim()) {
    Object.assign(form, { ai: "error", aiError: t("ai.needInput") });
    return renderForm();
  }
  const co = form.withCompany && section(form, "company");
  const edited = (kp && !kp.filledByAi && [...KEY_FIELDS, ...KEY_LISTS].some((k) => kp[k].trim()))
    || (co && !co.filledByAi && co.summary.trim());
  if (edited && !confirm(t("ai.confirmReplace"))) return;
  form.ai = "loading";
  renderForm();
  try {
    const r = await api("/api/offer/summary", { method: "POST", body: { url: link.url, text: link.paste, withCompany: Boolean(form.withCompany) } });
    Object.assign(link, { rawText: r.rawText, fetchedAt: new Date().toISOString() });
    if (kp) {
      for (const k of KEY_FIELDS) kp[k] = r[k];
      for (const k of KEY_LISTS) kp[k] = r[k].join("\n");
      kp.filledByAi = true;
    }
    if (form.withCompany && r.companySummary) {
      if (!section(form, "company")) form.sections.push(newSection("company"));
      Object.assign(section(form, "company"), { summary: r.companySummary, filledByAi: true });
    }
    if (!form.company.trim()) form.company = r.company;
    if (!form.jobTitle.trim()) form.jobTitle = r.jobTitle;
    Object.assign(form, { ai: "done", aiSource: r.source || t("ai.pastedText") });
  } catch (err) {
    Object.assign(form, { ai: "error", aiError: err.status === 422 ? t("ai.unreadable") : err.message });
  }
  renderForm();
}

async function saveForm() {
  const f = form;
  if (!f.company.trim()) {
    f.error = t("form.companyRequired");
    return renderForm();
  }
  if (f.sections.some((s) => s.kind === "conversation" && !CONVERSATION_REQUIRED.every((k) => s[k].trim()))) {
    f.error = t("form.conversationRequired");
    return renderForm();
  }
  Object.assign(f, { saving: true, error: "" });
  renderForm();
  try {
    for (const s of f.sections) {
      if (!s._pending) continue;
      s.file = await api(`/api/files?name=${encodeURIComponent(s._pending.name)}`, { method: "POST", body: s._pending });
      delete s._pending;
    }
    const sections = f.sections.map(({ _pending, _ai, _aiError, _profileFileId, paste, ...s }) => {
      if (s.kind === "offerLink" && paste?.trim()) s.rawText = paste.trim();
      if (s.kind === "keyPoints") for (const k of KEY_LISTS) s[k] = s[k].split("\n").map((l) => l.trim()).filter(Boolean);
      return s;
    });
    const body = { type: f.type, company: f.company.trim(), jobTitle: f.jobTitle.trim(), status: f.status, sections };
    const saved = f.id
      ? await api(`/api/applications/${f.id}`, { method: "PUT", body })
      : await api("/api/applications", { method: "POST", body });
    form = null;
    toast(t(f.id ? "toast.updated" : "toast.created", { company: saved.company }));
    location.hash = `#/a/${saved.id}`;
    loadApps().catch(() => {});
  } catch (err) {
    Object.assign(f, { saving: false, error: err.message });
    renderForm();
  }
}

async function deleteApplication() {
  if (!confirm(t("form.confirmDelete"))) return;
  try {
    await api(`/api/applications/${form.id}`, { method: "DELETE" });
    toast(t("toast.deleted", { company: form.company }));
    form = null;
    location.hash = "#/";
  } catch (err) {
    form.error = err.message;
    renderForm();
  }
}

// ---------- Recherche d'offres ----------

const search = { params: { q: "", location: "", department: "", kind: "emploi" }, data: null, loading: false, error: "" };
let found = [];

// ---------- Lien MCP pour les agents ----------

async function showAgent() {
  view.className = "list";
  rerender = showAgent;
  view.innerHTML = `<h1>${t("nav.agent")}</h1>`;
  try {
    const { path } = await api("/api/mcp/link");
    const tools = ["list_applications", "get_application", "create_application", "update_application"];
    view.innerHTML += `<p>${t("agent.help")}</p>
      <ul>${tools.map((name) => `<li><code>${name}</code> : ${t("agent." + name)}</li>`).join("")}</ul>
      <p class="banner error" role="note"><strong>${t("agent.warning")}</strong></p>
      <div class="actions"><button class="btn btn-primary" type="button" id="copy-link">${t("agent.copy")}</button></div>`;
    view.onclick = async (e) => {
      if (e.target.id !== "copy-link") return;
      await navigator.clipboard.writeText(location.origin + path);
      e.target.textContent = t("agent.copied");
      toast(t("agent.copied"));
    };
  } catch (err) {
    view.innerHTML += `<p class="banner error" role="status">${esc(err.message)}</p>`;
  }
}

// ---------- Avis ----------

const REVIEW_FORM_IDS = {
  fr: "1FAIpQLSdUM7U1Fz9ZiRVxXkw0vZFi70nw9LM1O9m_5k1HK33aXwOM8Q",
  en: "1FAIpQLSdnUrNHMCk3ZG4aDKb-2L1Dhw8Kc-6WCC2Ae3xP1HUJE8IfzQ",
};
const reviewFormUrl = (embedded) => `https://docs.google.com/forms/d/e/${REVIEW_FORM_IDS[lang] ?? REVIEW_FORM_IDS.en}/viewform?${embedded ? "embedded=true" : "usp=dialog"}`;
const reviewFormLink = () => `<a class="link" href="${esc(reviewFormUrl(false))}" target="_blank" rel="noopener">${t("review.formLink")}</a>`;

async function sendReview(e) {
  e.preventDefault();
  const reviewForm = e.target;
  const banner = reviewForm.querySelector(".banner");
  try {
    await api("/api/reviews", { method: "POST", body: { comment: reviewForm.elements.comment.value } });
    reviewForm.reset();
    banner.className = "banner success";
    banner.textContent = t("review.thanks");
  } catch (err) {
    banner.className = "banner error";
    banner.textContent = err.message;
  }
  banner.hidden = false;
}

function showReview() {
  view.className = "list";
  rerender = showReview;
  view.innerHTML = `<h1>${t("nav.review")}</h1><p>${t("review.intro")}</p>
    <form class="login">
      <label class="lbl"><span>${t("review.comment")}</span><textarea class="field" name="comment" required></textarea></label>
      <button class="btn btn-primary">${t("review.send")}</button>
      <p class="banner" role="status" hidden></p>
    </form>
    <p class="help">${t("review.form")}</p>
    <details class="review-form">
      <summary>${t("review.formLink")}</summary>
      <iframe src="${esc(reviewFormUrl(true))}" width="640" height="2178" frameborder="0" marginheight="0" marginwidth="0">${t("review.loading")}</iframe>
    </details>`;
  view.onsubmit = sendReview;
}

// Affichée après la connexion, pour les non-administrateurs.
function showReviewPopup() {
  const dialog = document.body.appendChild(document.createElement("dialog"));
  dialog.className = "popup";
  dialog.innerHTML = `
    <button class="icon-btn" type="button" aria-label="${t("review.close")}" data-close>${icon("close")}</button>
    <p>${t("review.popup")} ${reviewFormLink()}</p>`;
  dialog.onclick = (e) => { if (e.target.closest("[data-close]")) dialog.close(); };
  dialog.onclose = () => dialog.remove();
  dialog.showModal();
}

function showOfferSearch() {
  view.className = "list";
  rerender = renderOfferSearch;
  renderOfferSearch();
}

function resultCard(o, i) {
  const meta = [o.company, o.location, o.contract_type, o.salary, o.published].filter(Boolean).join(" · ");
  return `<section class="card"><div class="card-head"><h2>${esc(o.title)}</h2><span class="meta">${esc(o.source)}</span></div>
    <div class="card-body">
      ${meta ? `<p class="meta">${esc(meta)}</p>` : ""}
      ${o.description || o.snippet ? `<p class="prose scroll">${esc(o.description || o.snippet)}</p>` : ""}
      <div class="actions">
        <a class="btn" href="${esc(o.url)}" target="_blank" rel="noopener">${t("search.view")}</a>
        <button class="btn btn-accent" type="button" data-track="${i}">${t("search.track")}</button>
      </div>
    </div></section>`;
}

function renderOfferSearch() {
  const p = search.params;
  const d = search.data;
  let results = "";
  if (d) {
    found = [...d.offers.map((o) => ({ ...o, source: "France Travail" })), ...d.web.map((o) => ({ ...o, source: hostOf(o.url) }))];
    const notes = [d.error && t("search.ftError", { error: d.error }), d.web_error && t("search.webError", { error: d.web_error })].filter(Boolean);
    results = `
      <p class="links">${t("search.alsoOn")} ${d.links.map((l) => `<a class="link" href="${esc(l.url)}" target="_blank" rel="noopener">${esc(l.name)}</a>`).join("")}</p>
      ${notes.map((n) => `<p class="banner neutral">${esc(n)}</p>`).join("")}
      <div class="results">${found.map(resultCard).join("") || `<p class="empty">${t("search.none")}</p>`}</div>`;
  }
  view.innerHTML = `
    <h1>${t("nav.offers")}</h1>
    <form class="mod" id="search-form"><div class="mod-body"><div class="fields">
      ${input("q", t("search.keywords"), { value: p.q, ph: t("ph.keywords") })}
      ${input("location", t("search.location"), { value: p.location, ph: "Lyon" })}
      ${input("department", t("search.department"), { value: p.department, ph: "69", attrs: 'maxlength="3"' })}
      <label class="lbl"><span>${t("search.kind")}</span><select class="field" data-key="kind">
        ${["emploi", "stage", "alternance"].map((k) => `<option value="${k}" ${k === p.kind ? "selected" : ""}>${t("kind." + k)}</option>`).join("")}
      </select></label>
      <button class="btn btn-primary" type="submit" ${search.loading ? "disabled" : ""}>${t("search.submit")}</button>
    </div></div></form>
    ${search.loading ? `<div class="banner loading" role="status"><span>${t("search.loading")}</span><div class="progress"></div></div>` : ""}
    ${search.error ? `<p class="banner error" role="status">${esc(search.error)}</p>` : ""}
    ${results}`;

  view.oninput = view.onchange = (e) => {
    if (e.target.dataset.key) p[e.target.dataset.key] = e.target.value;
  };
  view.onsubmit = async (e) => {
    e.preventDefault();
    Object.assign(search, { loading: true, error: "" });
    renderOfferSearch();
    try {
      search.data = await api(`/api/jobs?${new URLSearchParams(p)}`);
    } catch (err) {
      search.error = err.message;
    }
    search.loading = false;
    if (location.hash.startsWith("#/offers")) renderOfferSearch();
  };
  view.onclick = (e) => {
    const track = e.target.closest("[data-track]");
    if (!track) return;
    const o = found[track.dataset.track];
    prefill = { company: o.company || "", jobTitle: o.title, url: o.url, rawText: o.description || "" };
    location.hash = "#/new";
  };
}

function hostOf(url) {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return "";
  }
}

// ---------- Connexion ----------

async function onAuth(user) {
  const id = user ? user.uid : null;
  if (id === userId) return; // simple renouvellement du jeton
  userId = id;
  apps = [];
  appsLoaded = false;
  me = null;
  tracker.enabled = false;
  if (userId) {
    try {
      me = await api("/api/me");
      tracker.enabled = true;
    } catch {}
  }
  route();
  if (me && !me.admin) showReviewPopup();
  if (userId && location.hash.split("/")[1]) loadApps().catch(() => {}); // Box charge déjà la liste
  if (userId) {
    profileCvs = (await api("/api/profile").catch(() => ({ cvs: [] }))).cvs;
    rerender();
  }
}

let authMode = "signIn"; // ou "signUp"

const GOOGLE_LOGO = `<svg width="18" height="18" viewBox="0 0 48 48" aria-hidden="true">
  <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"/>
  <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"/>
  <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"/>
  <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"/>
</svg>`;

function showLogin() {
  rerender = showLogin;
  const other = authMode === "signIn" ? "signUp" : "signIn";
  view.className = "auth";
  view.innerHTML = `
    <div class="auth-card">
      <div class="stack">
        <h1>${t(`auth.${authMode}.title`)}</h1>
        <p class="lead">${t(`auth.${authMode}.lead`)}</p>
      </div>
      <button type="button" class="btn" data-google>${GOOGLE_LOGO}${t("auth.google")}</button>
      <div class="auth-or">${t("auth.or")}</div>
      <form class="login">
        <label class="lbl"><span>${t("auth.email")}</span><input class="field" type="email" name="email" required autocomplete="email"></label>
        <label class="lbl"><span>${t("auth.password")}</span><input class="field" type="password" name="password" required minlength="6" autocomplete="${authMode === "signIn" ? "current-password" : "new-password"}"></label>
        <button class="btn btn-primary">${t(`auth.${authMode}`)}</button>
        <p class="banner error" role="status" hidden></p>
      </form>
      <p class="auth-switch">${t(`auth.${authMode}.switch`)} <button type="button" class="link" data-switch>${t(`auth.${other}`)}</button></p>
    </div>`;
  const error = view.querySelector(".banner");
  const attempt = (promise) => promise.catch((err) => {
    error.textContent = err.message;
    error.hidden = false;
  });
  view.onsubmit = (e) => {
    e.preventDefault();
    const { email, password } = e.target.elements;
    attempt(authApi[authMode](email.value, password.value));
  };
  view.onclick = (e) => {
    if (e.target.closest("[data-google]")) attempt(authApi.google());
    if (e.target.closest("[data-switch]")) {
      authMode = other;
      showLogin();
    }
  };
}
themeQuery.addEventListener("change", () => renderNav());
