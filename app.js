"use strict";
const $ = (id) => document.getElementById(id);
const CFG = window.BELEGE_CONFIG || {};
const HOSTED = location.protocol === "https:" || location.hostname === "localhost" || location.hostname === "127.0.0.1";
const CAN_LOCAL = "showDirectoryPicker" in window && !/Android|iPhone|iPad/i.test(navigator.userAgent);
const CAN_OD = HOSTED && !!CFG.clientId;
const ROOT = "Belege";

// Vorschläge beim Anlegen, aus dem Kontenplan
const PLAN = ["1000 Kasse","1020 Bank","1090 Transferkonto","1091 Lohndurchlaufkonto","1099 Unklare Beträge","1100 Forderungen","1109 Wertberichtigungen Forderungen","1140 Darlehen","1176 Verrechnungssteuer","1200 Handelsware","1300 Bezahlter Aufwand des Folgejahrs","1440 Darlehen","1500 Maschinen und Apparate","1510 Mobiliar und Einrichtungen","1513 Büromobiliar","1520 Büromaschinen","1521 Informatik","1530 Fahrzeug","1540 Werkzeuge und Geräte","1850 Nicht einbezahltes Grundkapital","2000 Verbindlichkeiten für Material","2001 übrige Verbindlichkeiten","2100 Kontokorrent","2300 Noch nicht bezahlter Aufwand","2800 Stammkapital","2950 Gesetzliche Gewinnreserve","2970 Gewinnvortrag oder Verlustvortrag","2979 Jahresgewinn oder Jahresverlust","3200 Bruttoerlöse","3208 Bestandesänderungen Forderungen","3209 Erlösminderungen","3290 Skonti - Rabatte","3680 Sonstige Erlöse","3800 Skonti Rabatte","4000 Materialeinkauf","4004 Einkauf von Hilfs- und Verbrauchsmaterial","4005 Einkauf von Verpackungsmaterial","4006 Fremdleistungen","4200 Einkauf Handelsware","4620 Übriger Handelswarenaufwand","4800 Bestandesänderungen Handelswaren","5200 Löhne","5201 Zulagen","5470 AHV, IV, EO, ALV","5471 FAK","5472 Vorsorgeeinrichtungen","5473 Unfallversicherung","5474 Krankentaggeldversicherung","5479 Quellensteuer","5481 Aus- und Weiterbildung","5482 Spesenentschädigungen effektiv","5483 Spesenentschädigungen pauschal","5489 Übriger Personalaufwand","6000 Mietzins","6030 Nebenkosten","6040 Reinigung","6130 URE Büromobiliar","6131 URE Büromaschinen","6132 URE Informatik","6200 Reparaturen","6210 Benzin","6220 FZ-Versicherungen","6230 Verkehrsabgaben","6260 Fahrzeugleasing","6270 Privatanteil Fahrzeugaufwand","6310 Betriebshaftpflichtversicherung","6360 Abgaben","6400 Kraftstrom","6460 Kehrichtabfuhr","6500 Büromaterial","6501 Drucksachen","6502 Fotokopien","6503 Fachliteratur, Zeitungen, Zeitschriften","6510 Telefon","6513 Porti","6520 Beiträge - Spenden","6530 Buchführung","6559 Sonstiger Verwaltungsaufwand","6580 Lizenzen, Updates","6581 Wartung-Hotline Hardware","6582 Wartung-Hotline Software","6600 Werbeinserate","6610 Werbedrucksachen, Werbematerial","6640 Spesen - Kundenbetreuung","6790 Sonstiger betrieblicher Aufwand","6820 Abschreibungen und Wertberichtigungen","6821 Abschreibungen und Wertberichtigungen","6822 Abschreibungen und Wertberichtigungen","6823 Abschreibungen und Wertberichtigungen","6900 Bankkreditzinsaufwand","6940 Bankspesen","6949 Währungsverluste","6950 Erträge aus Bankguthaben","6999 Währungsgewinne","8000 Betriebsfremder Aufwand","8100 Betriebsfremder Ertrag","8900 Gewinnsteuern","9200 Jahresgewinn oder Jahresverlust"];

/* ---------- Zwischenspeicher im Browser: nichts geht verloren, bis ein Beleg abgelegt ist ---------- */
const idb = new Promise((ok, no) => {
  const r = indexedDB.open("belege", 1);
  r.onupgradeneeded = () => { r.result.createObjectStore("items", { keyPath: "id" }); r.result.createObjectStore("kv"); };
  r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error);
});
async function db(store, mode, fn) {
  const d = await idb;
  return new Promise((ok, no) => {
    const t = d.transaction(store, mode), q = fn(t.objectStore(store));
    t.oncomplete = () => ok(q && q.result); t.onerror = t.onabort = () => no(t.error);
  });
}
const kvGet = (k) => db("kv", "readonly", (s) => s.get(k));
const kvSet = (k, v) => db("kv", "readwrite", (s) => s.put(v, k));
const kvDel = (k) => db("kv", "readwrite", (s) => s.delete(k));
// Als Bytes speichern, weil Safari Dateien aus der Kamera sonst verlieren kann
const putItem = (i) => db("items", "readwrite", (s) => s.put({ id: i.id, buf: i.buf, type: i.type, ext: i.ext, taken: i.taken, name: i.name, account: i.account }));
const delItem = (id) => db("items", "readwrite", (s) => s.delete(id));

/* ---------- Namen ---------- */
function clean(s) {
  s = s.replace(/[/\\|]/g, "-").replace(/["*:<>?\u0000-\u001f]/g, "").replace(/\s+/g, " ").trim().replace(/[. ]+$/, "").replace(/^[~. ]+/, "");
  if (/^(con|prn|aux|nul|com\d|lpt\d)$/i.test(s)) s += "_";
  return s.slice(0, 120).trim();
}
const p2 = (n) => String(n).padStart(2, "0");
const stamp = (ms) => { const d = new Date(ms); return `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())} ${p2(d.getHours())}.${p2(d.getMinutes())}`; };
const fileName = (i) => (clean(i.name) || stamp(i.taken)) + i.ext;
function freeName(name, taken) {
  const used = new Set([...taken].map((n) => n.toLowerCase()));
  if (!used.has(name.toLowerCase())) return name;
  const dot = name.lastIndexOf("."), a = dot > 0 ? name.slice(0, dot) : name, b = dot > 0 ? name.slice(dot) : "";
  for (let n = 2; ; n++) if (!used.has(`${a} (${n})${b}`.toLowerCase())) return `${a} (${n})${b}`;
}

/* ---------- Aufnahmedatum aus dem Foto (EXIF) ---------- */
function exifDate(buf) {
  try {
    const v = new DataView(buf);
    if (v.getUint16(0) !== 0xffd8) return null;
    let o = 2;
    while (o + 4 < v.byteLength) {
      const m = v.getUint16(o), len = v.getUint16(o + 2);
      if (m === 0xffda) return null;
      if (m === 0xffe1 && v.getUint32(o + 4) === 0x45786966) {
        const t = o + 10, le = v.getUint16(t) === 0x4949;
        const u16 = (x) => v.getUint16(t + x, le), u32 = (x) => v.getUint32(t + x, le);
        const find = (ifd, tag) => { for (let i = 0, n = u16(ifd); i < n; i++) if (u16(ifd + 2 + i * 12) === tag) return u32(ifd + 10 + i * 12); return null; };
        const sub = find(u32(4), 0x8769), at = sub && (find(sub, 0x9003) || find(sub, 0x9004));
        if (!at) return null;
        const s = new TextDecoder().decode(new Uint8Array(buf, t + at, 19));
        const g = s.match(/^(\d{4}):(\d\d):(\d\d) (\d\d):(\d\d):(\d\d)/);
        if (!g || +g[1] < 1990) return null;
        return new Date(+g[1], g[2] - 1, +g[3], +g[4], +g[5], +g[6]).getTime();
      }
      o += 2 + len;
    }
  } catch { /* kein lesbares EXIF */ }
  return null;
}

/* ---------- Ablage A: Ordner auf dem PC ---------- */
const local = {
  key: "local", handle: null,
  async root() { return this.handle.name === ROOT ? this.handle : this.handle.getDirectoryHandle(ROOT, { create: true }); },
  async ready() { return !!this.handle && (await this.handle.queryPermission({ mode: "readwrite" })) === "granted"; },
  label() { return `Ordner «${this.handle.name === ROOT ? ROOT : this.handle.name + " / " + ROOT}» auf diesem PC`; },
  async accounts() { const out = []; for await (const [n, h] of (await this.root()).entries()) if (h.kind === "directory") out.push(n); return out; },
  async create(name) { await (await this.root()).getDirectoryHandle(name, { create: true }); },
  async files(acc) {
    const dir = await (await this.root()).getDirectoryHandle(acc), out = [];
    for await (const [name, h] of dir.entries()) if (h.kind === "file") { const f = await h.getFile(); out.push({ name, date: f.lastModified, open: async () => window.open(URL.createObjectURL(await h.getFile())) }); }
    return out;
  },
  async save(acc, name, blob) {
    const dir = await (await this.root()).getDirectoryHandle(acc, { create: true }), names = [];
    for await (const n of dir.keys()) names.push(n);
    name = freeName(name, names);
    const fh = await dir.getFileHandle(name, { create: true });
    try { const w = await fh.createWritable(); await w.write(blob); await w.close(); }
    catch (e) { await dir.removeEntry(name).catch(() => {}); throw e; }
    return name;
  },
};

/* ---------- Ablage B: OneDrive über Microsoft Graph ---------- */
const SCOPES = ["Files.ReadWrite"];
const HERE = new URL("./", location.href).href.split("#")[0];
let msalApp = null;
const od = {
  key: "onedrive", folder: null, ids: {},
  account: () => msalApp && (msalApp.getActiveAccount() || msalApp.getAllAccounts()[0] || null),
  async ready() { return !!this.account() && !!this.folder; },
  label() { return `OneDrive (${this.account().username}): ${this.folder.path} / ${ROOT}`; },
  async token() {
    const account = this.account();
    try { return (await msalApp.acquireTokenSilent({ scopes: SCOPES, account, redirectUri: HERE })).accessToken; }
    catch (e) {
      if (e instanceof msal.InteractionRequiredAuthError) { await msalApp.acquireTokenRedirect({ scopes: SCOPES, account, redirectUri: HERE }); await new Promise(() => {}); }
      throw e;
    }
  },
  async call(path, opt = {}) {
    const url = path.startsWith("https://") ? path : "https://graph.microsoft.com/v1.0" + path;
    const r = await fetch(url, { ...opt, headers: { Authorization: "Bearer " + (await this.token()), ...opt.headers } });
    if (!r.ok) {
      const j = await r.json().catch(() => ({}));
      const e = new Error((j.error && j.error.message) || "OneDrive meldet Fehler " + r.status); e.status = r.status; throw e;
    }
    return r.status === 204 ? null : r.json();
  },
  async children(ref) {
    let url = `${this.at(ref)}/children?$select=id,name,folder,file,webUrl,lastModifiedDateTime,parentReference,remoteItem&$top=200`, out = [];
    while (url) { const j = await this.call(url); out = out.concat(j.value); url = j["@odata.nextLink"]; }
    return out;
  },
  at: (ref) => (ref ? `/drives/${ref.driveId}/items/${ref.id}` : "/me/drive/root"),
  ref: (i) => { const t = i.remoteItem || i; return { driveId: t.parentReference.driveId, id: t.id, name: i.name }; },
  isDir: (i) => !!(i.folder || (i.remoteItem && i.remoteItem.folder)),
  async mkdir(parent, name) {
    const hit = (await this.children(parent)).find((c) => this.isDir(c) && c.name.toLowerCase() === name.toLowerCase());
    if (hit) return this.ref(hit);
    return this.ref(await this.call(`${this.at(parent)}/children`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ name, folder: {}, "@microsoft.graph.conflictBehavior": "fail" }) }));
  },
  async root() { return this.folder.name === ROOT ? this.folder : this.mkdir(this.folder, ROOT); },
  async accounts() { const l = (await this.children(await this.root())).filter(this.isDir); this.ids = {}; l.forEach((c) => (this.ids[c.name] = this.ref(c))); return l.map((c) => c.name); },
  async create(name) { this.ids[name] = await this.mkdir(await this.root(), name); },
  async dir(acc) { if (!this.ids[acc]) await this.create(acc); return this.ids[acc]; },
  async files(acc) {
    return (await this.children(await this.dir(acc))).filter((c) => c.file).map((c) => ({ name: c.name, date: Date.parse(c.lastModifiedDateTime), open: () => window.open(c.webUrl, "_blank", "noopener") }));
  },
  async save(acc, name, blob) {
    const d = await this.dir(acc);
    name = freeName(name, (await this.children(d)).map((c) => c.name));
    // "rename" verhindert auch bei gleichzeitigem Hochladen, dass ein Beleg überschrieben wird
    const r = await this.call(`${this.at(d)}:/${encodeURIComponent(name)}:/content?@microsoft.graph.conflictBehavior=rename`, { method: "PUT", headers: { "Content-Type": blob.type || "application/octet-stream" }, body: blob });
    return r.name;
  },
};

/* ---------- Zustand ---------- */
let store = null, items = [], accounts = [], tab = "erfassen", saving = false, tried = false, openAcc = null;
let toastT;
function toast(t) { $("toast").textContent = t; $("toast").hidden = false; clearTimeout(toastT); toastT = setTimeout(() => ($("toast").hidden = true), 5000); }
function explain(e) {
  if (store === od && (!navigator.onLine || e.name === "TypeError")) return "Keine Verbindung. Der Beleg bleibt hier gespeichert.";
  if (e.name === "NotAllowedError") return "Kein Zugriff auf den Ordner. Bitte erneut freigeben.";
  if (e.name === "NotFoundError" || e.status === 404) return "Der Ordner wurde nicht gefunden. Prüfe ihn unter Ablageort.";
  if (e.status === 507) return "Dein OneDrive ist voll.";
  return e.message || String(e);
}
const el = (tag, props = {}, ...kids) => { const n = Object.assign(document.createElement(tag), props); n.append(...kids); return n; };

async function addFiles(files) {
  for (const f of files) {
    try {
      let buf = await f.arrayBuffer(), type = f.type, ext = (f.name && (f.name.match(/\.[A-Za-z0-9]{1,8}$/) || [""])[0].toLowerCase()) || "";
      const taken = exifDate(buf) || f.lastModified || Date.now();
      if (/hei[cf]/i.test(type + ext)) { // iPhone-Format: als JPG ablegen, wenn der Browser es lesen kann
        try {
          const bmp = await createImageBitmap(new Blob([buf], { type })), c = el("canvas", { width: bmp.width, height: bmp.height });
          c.getContext("2d").drawImage(bmp, 0, 0);
          const b = await new Promise((r) => c.toBlob(r, "image/jpeg", 0.92));
          buf = await b.arrayBuffer(); type = "image/jpeg"; ext = ".jpg";
        } catch { /* Original behalten */ }
      }
      if (!ext) ext = { "image/jpeg": ".jpg", "image/png": ".png", "image/webp": ".webp", "image/gif": ".gif", "application/pdf": ".pdf", "text/plain": ".txt" }[type] || "";
      const it = { id: crypto.randomUUID ? crypto.randomUUID() : Date.now() + "-" + Math.random(), buf, type, ext, taken, name: "", account: "" };
      await putItem(it); items.push(it);
    } catch (e) { toast(`«${f.name || "Beleg"}» konnte nicht gelesen werden: ${e.message}`); }
  }
  tab = "erfassen"; render();
}

function fillSelect(sel, value) {
  const names = value && !accounts.includes(value) ? [...accounts, value] : accounts;
  sel.replaceChildren(el("option", { value: "", textContent: "Konto wählen" }), ...names.map((a) => el("option", { value: a, textContent: a })), el("option", { value: "+", textContent: "+ Neues Konto anlegen" }));
  sel.value = value;
}

function itemView(it) {
  const li = el("li", { className: "item" + (tried && !it.account ? " missing" : "") });
  const isImg = /^image\/(jpeg|png|webp|gif|bmp|avif)/.test(it.type);
  if (isImg || it.type === "application/pdf") it.url = it.url || URL.createObjectURL(new Blob([it.buf], { type: it.type }));
  const thumb = el("button", { className: "thumb", title: "Gross ansehen" });
  if (isImg) thumb.append(el("img", { src: it.url, alt: "Beleg gross ansehen" })); else thumb.textContent = (it.ext.slice(1) || "Datei").toUpperCase();
  thumb.onclick = () => { if (isImg) { $("viewImg").src = it.url; $("view").showModal(); } else if (it.url) window.open(it.url); };
  const info = el("span");
  const showInfo = () => (info.textContent = "Wird abgelegt als " + fileName(it));
  const name = el("input", { type: "text", value: it.name, placeholder: stamp(it.taken), maxLength: 120, autocomplete: "off" });
  name.oninput = () => { it.name = name.value; showInfo(); putItem(it).catch((e) => toast(e.message)); };
  const sel = el("select"); fillSelect(sel, it.account);
  sel.onchange = async () => {
    if (sel.value === "+") { sel.value = it.account; const n = await askAccount(); if (n) it.account = n; } else it.account = sel.value;
    await putItem(it); render();
  };
  const del = el("button", { className: "link", textContent: "Entfernen" });
  del.onclick = async () => { if (!confirm("Diesen Beleg entfernen? Er wurde noch nicht abgelegt.")) return; await drop(it); render(); };
  showInfo();
  li.append(thumb, el("div", { className: "fields" }, el("label", {}, "Name (leer = Aufnahmedatum)", name), el("label", {}, "Konto", sel)));
  if (it.error) li.lastChild.append(el("p", { className: "err", textContent: it.error }));
  li.lastChild.append(el("div", { className: "foot" }, info, del));
  return li;
}
async function drop(it) { await delItem(it.id); if (it.url) URL.revokeObjectURL(it.url); items = items.filter((x) => x !== it); }

function render() {
  for (const t of ["erfassen", "konten", "ablage"]) { $(t).hidden = t !== tab; const b = document.querySelector(`[data-tab=${t}]`); t === tab ? b.setAttribute("aria-current", "page") : b.removeAttribute("aria-current"); }
  $("items").replaceChildren(...items.map(itemView));
  $("all").hidden = items.length < 2 || !items.some((i) => !i.account); fillSelect($("allSel"), "");
  $("bar").hidden = tab !== "erfassen" || !items.length;
  $("save").disabled = saving; $("save").textContent = saving ? "Wird abgelegt …" : items.length === 1 ? "Beleg ablegen" : `${items.length} Belege ablegen`;
  $("accounts").replaceChildren(...accounts.map((a) => { const b = el("button", { textContent: a }); b.onclick = () => showAccount(a); return el("li", {}, b); }));
  $("accounts").hidden = !accounts.length;
  $("accHint").textContent = accounts.length ? "Jedes Konto ist ein eigener Ordner in «Belege»." : "Noch keine Konten. Lege das erste an, zum Beispiel 6210 Benzin.";
  $("kontenList").hidden = !!openAcc; $("kontoView").hidden = !openAcc;
}

async function showAccount(a) {
  openAcc = a; $("kontoTitle").textContent = a; $("files").replaceChildren(); $("files").hidden = true; $("filesHint").textContent = "Wird geladen …"; render();
  try {
    const list = (await store.files(a)).sort((x, y) => y.date - x.date);
    if (openAcc !== a) return;
    $("files").replaceChildren(...list.map((f) => { const b = el("button", {}, el("span", { textContent: f.name }), el("small", { textContent: new Date(f.date).toLocaleDateString("de-CH") })); b.onclick = f.open; return el("li", {}, b); }));
    $("files").hidden = !list.length; $("filesHint").textContent = list.length ? "" : "In diesem Konto liegt noch kein Beleg.";
  } catch (e) { if (openAcc === a) $("filesHint").textContent = explain(e); }
}

async function askAccount() {
  if (!(await requireStore())) return null;
  $("accForm").reset(); $("accErr").hidden = true; $("accDlg").showModal();
  return new Promise((done) => {
    const fail = (t) => { $("accErr").textContent = t; $("accErr").hidden = false; };
    $("accDlg").onclose = () => done(null);
    $("accCancel").onclick = () => $("accDlg").close();
    $("accForm").onsubmit = async (e) => {
      e.preventDefault();
      const n = clean($("accName").value);
      if (!n) return fail("Bitte gib eine Bezeichnung ein.");
      const hit = accounts.find((a) => a.toLowerCase() === n.toLowerCase());
      if (hit) { done(hit); return $("accDlg").close(); }
      try { await store.create(n); setAccounts([...accounts, n]); done(n); $("accDlg").close(); render(); } catch (x) { fail(explain(x)); }
    };
  });
}
function setAccounts(l) { accounts = [...new Set(l)].sort((a, b) => a.localeCompare(b, "de", { numeric: true })); localStorage.setItem("belege.konten", JSON.stringify(accounts)); }

async function saveAll() {
  if (saving) return;
  tried = true;
  if (!(await requireStore())) return render();
  const todo = items.filter((i) => i.account);
  if (!todo.length) { toast("Wähle zuerst ein Konto."); return render(); }
  saving = true; render();
  let ok = 0;
  for (const it of todo) {
    let done = false;
    try { await store.save(it.account, fileName(it), new Blob([it.buf], { type: it.type })); done = true; ok++; } catch (e) { it.error = explain(e); }
    if (done) await drop(it).catch((e) => { items = items.filter((x) => x !== it); toast(e.message); });
  }
  saving = false; if (!items.length) tried = false; render();
  const rest = items.length;
  toast(`${ok} ${ok === 1 ? "Beleg" : "Belege"} abgelegt.` + (rest ? ` ${rest} noch offen.` : ""));
  if (ok) refresh();
}

/* ---------- Ablageort ---------- */
async function requireStore() {
  if (store && (await store.ready())) return true;
  if (store === local && local.handle) { // Browser verlangt nach einem Neustart eine erneute Bestätigung
    if ((await local.handle.requestPermission({ mode: "readwrite" })) === "granted") { await refresh(); return true; }
  }
  tab = "ablage"; render(); toast("Wähle zuerst den Ablageort."); return false;
}
async function refresh() {
  await setup();
  if (!store || !(await store.ready())) return;
  try { setAccounts(await store.accounts()); } catch (e) { toast(explain(e)); }
  render();
}
async function use(s) { store = s; await kvSet("store", s.key); setAccounts([]); openAcc = null; await refresh(); if (await s.ready()) { tab = "erfassen"; render(); toast("Ablageort gespeichert."); } }

async function setup() {
  const ok = store && (await store.ready()), box = $("setup");
  box.hidden = !!ok;
  if (!ok) {
    const again = store === local && local.handle;
    $("setupTitle").textContent = again ? "Ordner freigeben" : "Ablageort einrichten";
    $("setupText").textContent = again ? `Der Browser braucht deine Bestätigung für den Ordner «${local.handle.name}».` : "Lege einmal fest, in welchem OneDrive-Ordner deine Belege landen.";
    $("setupBtn").textContent = again ? "Ordner freigeben" : "Ablageort wählen";
  }
  $("currentText").textContent = ok ? store.label() : "Noch keiner gewählt.";
  $("localPanel").hidden = !CAN_LOCAL;
  const acc = od.account();
  $("odLogin").hidden = !!acc || !CAN_OD; $("odFolder").hidden = $("odLogout").hidden = !acc;
  if (!CAN_OD) $("odText").textContent = "Die Anmeldung bei OneDrive ist noch nicht eingerichtet." + (CAN_LOCAL ? " Verwende am PC den Ordner unten." : " Am PC funktioniert die App in Edge oder Chrome auch ohne Anmeldung.");
  else if (acc) $("odText").textContent = "Angemeldet als " + acc.username + ".";
}

async function browse() {
  let trail = [], here = null, busy = 0;
  const show = async () => {
    const my = ++busy; here = trail[trail.length - 1] || null;
    $("odPath").textContent = ["OneDrive", ...trail.map((t) => t.name)].join(" / "); $("odUp").hidden = !trail.length; $("odUse").disabled = true;
    $("odList").replaceChildren(el("li", { textContent: "Wird geladen …", style: "padding:14px" }));
    try {
      const l = (await od.children(here)).filter(od.isDir); if (my !== busy) return;
      $("odList").replaceChildren(...(l.length ? l.map((c) => { const b = el("button", { textContent: c.name }); b.onclick = () => { trail.push(od.ref(c)); show(); }; return el("li", {}, b); }) : [el("li", { textContent: "Keine Unterordner", style: "padding:14px" })]));
      $("odUse").disabled = !here;
    } catch (e) { if (my === busy) $("odList").replaceChildren(el("li", { textContent: explain(e), style: "padding:14px" })); }
  };
  $("odUp").onclick = () => { trail.pop(); show(); };
  $("odCancel").onclick = () => $("odDlg").close();
  $("odUse").onclick = async () => { od.folder = { ...here, path: trail.map((t) => t.name).join(" / ") }; od.ids = {}; await kvSet("odFolder", od.folder); $("odDlg").close(); await use(od); };
  $("odDlg").showModal(); show();
}

/* ---------- Bedienung ---------- */
document.querySelectorAll("[data-tab]").forEach((b) => (b.onclick = () => { tab = b.dataset.tab; openAcc = null; render(); }));
$("camBtn").onclick = () => $("cam").click();
$("fileBtn").onclick = () => $("file").click();
for (const id of ["cam", "file"]) $(id).onchange = async (e) => { const f = [...e.target.files]; await addFiles(f); e.target.value = ""; };
$("pasteBtn").onclick = async () => {
  try {
    const out = [];
    for (const c of await navigator.clipboard.read()) {
      const t = c.types.find((x) => x.startsWith("image/")) || c.types.find((x) => x === "application/pdf") || c.types.find((x) => x === "text/plain");
      if (t) out.push(new File([await c.getType(t)], "", { type: t }));
    }
    out.length ? await addFiles(out) : toast("In der Zwischenablage ist kein Beleg.");
  } catch { toast("Kein Zugriff auf die Zwischenablage. Am PC geht Ctrl+V."); }
};
document.addEventListener("paste", (e) => {
  const f = [...e.clipboardData.files], typing = e.target.closest && e.target.closest("input,select");
  if (f.length) { e.preventDefault(); return addFiles(f); }
  const t = e.clipboardData.getData("text/plain");
  if (!typing && t.trim()) addFiles([new File([t], "", { type: "text/plain" })]);
});
document.addEventListener("dragover", (e) => { e.preventDefault(); $("drop").classList.add("over"); });
document.addEventListener("dragleave", (e) => { if (!e.relatedTarget) $("drop").classList.remove("over"); });
document.addEventListener("drop", (e) => { e.preventDefault(); $("drop").classList.remove("over"); if (e.dataTransfer.files.length) addFiles([...e.dataTransfer.files]); });
$("allSel").onchange = async (e) => {
  let v = e.target.value; if (v === "+") { e.target.value = ""; v = await askAccount(); }
  if (v) for (const i of items) if (!i.account) { i.account = v; await putItem(i); }
  render();
};
$("save").onclick = saveAll;
$("newAcc").onclick = askAccount;
$("back").onclick = () => { openAcc = null; render(); };
$("viewClose").onclick = () => $("view").close();
$("setupBtn").onclick = async () => { if (await requireStore()) toast("Ordner freigegeben."); };
$("localPick").onclick = async () => {
  try { local.handle = await showDirectoryPicker({ id: "belege", mode: "readwrite" }); await kvSet("localHandle", local.handle); await use(local); }
  catch (e) { if (e.name !== "AbortError") toast(explain(e)); }
};
$("odLogin").onclick = () => msalApp.loginRedirect({ scopes: SCOPES, redirectUri: HERE, prompt: "select_account" }).catch((e) => toast(e.message));
$("odFolder").onclick = browse;
$("odLogout").onclick = async () => {
  await msalApp.clearCache({ account: od.account() }); msalApp.setActiveAccount(null); od.folder = null; await kvDel("odFolder");
  if (store === od) { store = null; await kvDel("store"); setAccounts([]); } await setup(); render();
};

(async function start() {
  PLAN.forEach((p) => $("plan").append(el("option", { value: p })));
  if (matchMedia("(pointer:coarse)").matches) $("dropHint").textContent = "Fotografiere den Beleg oder wähle ein Bild oder PDF vom Handy.";
  else { $("camBtn").hidden = true; $("fileBtn").classList.add("main"); }
  try { accounts = JSON.parse(localStorage.getItem("belege.konten")) || []; } catch { accounts = []; }
  items = (await db("items", "readonly", (s) => s.getAll())) || []; items.sort((a, b) => a.taken - b.taken);
  local.handle = CAN_LOCAL ? await kvGet("localHandle") : null; od.folder = await kvGet("odFolder");
  const key = await kvGet("store"); store = key === "local" ? local : key === "onedrive" ? od : null;
  render();
  if (navigator.storage && navigator.storage.persist) navigator.storage.persist();
  if (HOSTED && "serviceWorker" in navigator) navigator.serviceWorker.register("sw.js").catch(() => {});
  let fresh = false;
  if (CAN_OD) {
    try {
      msalApp = new msal.PublicClientApplication({ auth: { clientId: CFG.clientId, authority: "https://login.microsoftonline.com/consumers", redirectUri: HERE }, cache: { cacheLocation: "localStorage" } });
      await msalApp.initialize();
      const r = await msalApp.handleRedirectPromise();
      if (r && r.account) { msalApp.setActiveAccount(r.account); fresh = !od.folder; }
    } catch (e) { toast("Anmeldung fehlgeschlagen: " + e.message); }
  }
  await refresh();
  if (fresh) { tab = "ablage"; render(); browse(); }
})().catch((e) => toast("Die App konnte nicht starten: " + e.message));
