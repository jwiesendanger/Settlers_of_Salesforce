(function(){
/* ================= The Almanac: scratch calendars with colored items, saved to the page's shared database ================= */
const $ = id => document.getElementById(id);
function mk(tag, cls, text){ const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
const COLL = "almanac", LOCAL_KEY = "settlers-almanac-local", PICK_KEY = "settlers-almanac-pick", MAX_DAYS = 1100;
const COLORS = [
  {key:"brick", name:"Brick", c:"#c8492f"}, {key:"lumber", name:"Lumber", c:"#3f7a3a"}, {key:"wool", name:"Wool", c:"#9cc463", light:true},
  {key:"grain", name:"Grain", c:"#e2b33b", light:true}, {key:"ore", name:"Ore", c:"#6b7380"}, {key:"sea", name:"Sea", c:"#2f6f9f"},
  {key:"royal", name:"Royal", c:"#7d5ba6"}, {key:"desert", name:"Desert", c:"#d9b77e", light:true}
];
const colorOf = k => COLORS.find(x => x.key === k) || COLORS[0];
const MON = ["January","February","March","April","May","June","July","August","September","October","November","December"];
const SMON = MON.map(m => m.slice(0, 3));

/* dates are plain YYYY-MM-DD strings; arithmetic happens on UTC day numbers so no time zone shifts a day */
const pad = n => String(n).padStart(2, "0");
const toIdx = s => { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s || ""); return m ? Date.UTC(+m[1], +m[2] - 1, +m[3]) / 864e5 : null; };
const toStr = i => { const d = new Date(i * 864e5); return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`; };
const todayStr = () => { const d = new Date(); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
const dow = i => (new Date(i * 864e5).getUTCDay() + 6) % 7;   /* Monday = 0 */
const fmt = s => { const i = toIdx(s); if (i == null) return ""; const d = new Date(i * 864e5); return `${SMON[d.getUTCMonth()]} ${d.getUTCDate()}`; };
const uid = p => p + "-" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);

let db = null, almanacs = new Map(), curId = null, cur = null, dirty = false, saving = false, editing = null, pickColor = "brick", delArmed = 0;

function blank(){
  const t = toIdx(todayStr()), start = t - dow(t);
  return {title:"New almanac", start:toStr(start), end:toStr(start + 27), items:[], updatedAt:0};
}
function clone(a){ return JSON.parse(JSON.stringify(a)); }
function clean(a){
  const items = (Array.isArray(a && a.items) ? a.items : []).filter(x => x && toIdx(x.start) != null).map(x => ({id:String(x.id || uid("i")), title:String(x.title || "").slice(0, 120), start:x.start, end: toIdx(x.end) != null && toIdx(x.end) >= toIdx(x.start) ? x.end : x.start, color: colorOf(x.color).key, note:String(x.note || "").slice(0, 500)}));
  return {title:String((a && a.title) || "Untitled almanac").slice(0, 80), start: toIdx(a && a.start) != null ? a.start : blank().start, end: toIdx(a && a.end) != null ? a.end : blank().end, items, updatedAt:Number(a && a.updatedAt) || 0};
}

/* ---------- status ---------- */
function status(text, kind){ const s = $("alm-status"); s.textContent = text; s.className = "alm-status" + (kind ? " " + kind : ""); }
function markDirty(){ dirty = true; status("Unsaved changes", "dirty"); }

/* ---------- picker ---------- */
function renderPicker(){
  const sel = $("alm-which"); sel.textContent = "";
  const list = [...almanacs.entries()].sort((a, b) => a[1].title.localeCompare(b[1].title));
  if (curId && !almanacs.has(curId)) list.unshift([curId, cur]);
  list.forEach(([id, a]) => { const o = mk("option", null, (id === curId && cur ? cur.title : a.title) || "Untitled almanac"); o.value = id; sel.appendChild(o); });
  sel.value = curId || "";
  $("alm-del").disabled = !curId;
}
function open(id){
  curId = id; cur = clone(almanacs.get(id) || blank()); dirty = false; editing = null; delArmed = 0;
  try { localStorage.setItem(PICK_KEY, id); } catch(e){}
  $("alm-title").value = cur.title; $("alm-start").value = cur.start; $("alm-end").value = cur.end;
  resetForm(); renderPicker(); render();
  status(almanacs.has(id) ? (cur.updatedAt ? "Saved " + new Date(cur.updatedAt).toLocaleString([], {month:"short", day:"numeric", hour:"numeric", minute:"2-digit"}) : "Saved") : "Not saved yet", almanacs.has(id) ? "" : "dirty");
}

/* ---------- calendar ---------- */
function render(){
  const cal = $("alm-cal"); cal.textContent = "";
  let s = toIdx(cur.start), e = toIdx(cur.end);
  if (s == null || e == null || e < s){ cal.appendChild(mk("p", "alm-empty", "Set an end date on or after the start date.")); renderList(); return; }
  if (e - s > MAX_DAYS){ e = s + MAX_DAYS; }
  const from = s - dow(s), to = e + (6 - dow(e)), today = toIdx(todayStr());
  /* which items fall on each day */
  const byDay = new Map();
  cur.items.slice().sort((a, b) => a.start.localeCompare(b.start) || b.end.localeCompare(a.end)).forEach(it => {
    const a = toIdx(it.start), b = toIdx(it.end);
    for (let d = Math.max(a, from); d <= Math.min(b, to); d++){ if (!byDay.has(d)) byDay.set(d, []); byDay.get(d).push(it); }
  });
  let lastMonth = -1;
  for (let w = from; w <= to; w += 7){
    /* a month heading before the first week that holds the 1st of a month (or the very first week) */
    const firstInRange = Math.max(w, s), mOf = i => new Date(i * 864e5).getUTCMonth();
    let label = null;
    for (let d = w; d < w + 7; d++){ if (d >= s && d <= e && (new Date(d * 864e5).getUTCDate() === 1 || lastMonth === -1)){ label = d; break; } }
    if (label != null && mOf(label) !== lastMonth){ const dt = new Date(label * 864e5); cal.appendChild(mk("div", "alm-month", `${MON[dt.getUTCMonth()]} ${dt.getUTCFullYear()}`)); lastMonth = mOf(label); }
    else if (lastMonth === -1) lastMonth = mOf(firstInRange);
    const row = mk("div", "alm-week"); row.setAttribute("role", "row");
    for (let d = w; d < w + 7; d++){
      const inRange = d >= s && d <= e, dt = new Date(d * 864e5);
      const cell = mk("div", "alm-day" + (inRange ? "" : " out") + (dow(d) >= 5 ? " wkend" : "") + (d === today ? " today" : ""));
      cell.setAttribute("role", "gridcell");
      if (inRange){ cell.tabIndex = 0; cell.setAttribute("aria-label", `${MON[dt.getUTCMonth()]} ${dt.getUTCDate()}, ${dt.getUTCFullYear()}${byDay.has(d) ? ", " + byDay.get(d).length + " item" + (byDay.get(d).length === 1 ? "" : "s") : ""}`); }
      const num = mk("div", "alm-num"); num.appendChild(mk("b", null, String(dt.getUTCDate())));
      if (dt.getUTCDate() === 1 || d === from) num.appendChild(mk("i", null, SMON[dt.getUTCMonth()]));
      cell.appendChild(num);
      const its = byDay.get(d) || [], show = its.slice(0, 4);
      show.forEach(it => {
        const a = toIdx(it.start), b = toIdx(it.end), multi = b > a, first = d === a || d === from || dow(d) === 0, last = d === b;
        const col = colorOf(it.color);
        const chip = mk("button", "alm-chip" + (col.light ? " light" : "") + (multi ? " multi" : "") + (d === a ? " first" : "") + (last ? " last" : "") + (multi && d !== a && d !== b ? " mid" : "") + (d !== a ? " cont" : ""), first ? it.title || "(untitled)" : " ");
        chip.type = "button"; chip.style.setProperty("--c", col.c);
        chip.title = `${it.title}${multi ? ` · ${fmt(it.start)} to ${fmt(it.end)}` : ` · ${fmt(it.start)}`}${it.note ? "\n" + it.note : ""}`;
        chip.addEventListener("click", ev => { ev.stopPropagation(); editItem(it.id); });
        cell.appendChild(chip);
      });
      if (its.length > show.length) cell.appendChild(mk("div", "alm-more", `+${its.length - show.length} more`));
      if (inRange){
        const pick = () => newItemOn(toStr(d));
        cell.addEventListener("click", pick);
        cell.addEventListener("keydown", ev => { if (ev.target === cell && (ev.key === "Enter" || ev.key === " ")){ ev.preventDefault(); pick(); } });
      }
      row.appendChild(cell);
    }
    cal.appendChild(row);
  }
  if (toIdx(cur.end) - toIdx(cur.start) > MAX_DAYS) cal.appendChild(mk("p", "alm-empty", `Showing the first ${MAX_DAYS} days. Shorten the range to see the rest.`));
  renderList();
}
function renderList(){
  const ol = $("alm-list"); ol.textContent = "";
  const items = cur.items.slice().sort((a, b) => a.start.localeCompare(b.start) || a.title.localeCompare(b.title));
  $("alm-count").textContent = items.length ? `(${items.length})` : "";
  if (!items.length){ ol.appendChild(mk("li", "alm-empty", "No items yet. Click a day on the calendar to add one.")); return; }
  items.forEach(it => {
    const li = mk("li"), b = mk("button"); b.type = "button";
    const sw = mk("i"); sw.style.setProperty("--c", colorOf(it.color).c);
    b.append(sw, mk("span", null, it.title || "(untitled)"), mk("em", null, it.end !== it.start ? `${fmt(it.start)} to ${fmt(it.end)}` : fmt(it.start)));
    b.addEventListener("click", () => editItem(it.id));
    li.appendChild(b); ol.appendChild(li);
  });
}

/* ---------- the item form ---------- */
function renderSwatches(){
  const box = $("alm-swatches"); box.textContent = ""; box.setAttribute("role", "radiogroup"); box.setAttribute("aria-label", "Item color");
  COLORS.forEach(c => {
    const b = mk("button", "alm-sw"); b.type = "button"; b.style.setProperty("--c", c.c);
    b.setAttribute("role", "radio"); b.setAttribute("aria-checked", String(c.key === pickColor)); b.setAttribute("aria-label", c.name); b.title = c.name;
    b.addEventListener("click", () => { pickColor = c.key; renderSwatches(); });
    box.appendChild(b);
  });
}
function resetForm(){
  editing = null; $("alm-form-h").textContent = "Add an item"; $("alm-i-go").textContent = "Add item";
  $("alm-i-cancel").hidden = true; $("alm-i-del").hidden = true; $("alm-i-del").classList.remove("armed"); $("alm-i-del").textContent = "Remove";
  $("alm-i-title").value = ""; $("alm-i-note").value = "";
  const d = cur && cur.start ? cur.start : todayStr(); $("alm-i-start").value = d; $("alm-i-end").value = "";
  renderSwatches();
}
function newItemOn(day){
  resetForm(); $("alm-i-start").value = day; $("alm-i-end").value = "";
  $("alm-form-h").textContent = `Add an item on ${fmt(day)}`;
  $("alm-i-title").focus();
}
function editItem(id){
  const it = cur.items.find(x => x.id === id); if (!it) return;
  editing = id; pickColor = it.color;
  $("alm-form-h").textContent = "Change item"; $("alm-i-go").textContent = "Update item";
  $("alm-i-cancel").hidden = false; $("alm-i-del").hidden = false; $("alm-i-del").classList.remove("armed"); $("alm-i-del").textContent = "Remove";
  $("alm-i-title").value = it.title; $("alm-i-start").value = it.start; $("alm-i-end").value = it.end !== it.start ? it.end : ""; $("alm-i-note").value = it.note || "";
  renderSwatches(); $("alm-i-title").focus();
}
$("alm-form").addEventListener("submit", ev => {
  ev.preventDefault();
  const title = $("alm-i-title").value.trim(), start = $("alm-i-start").value; let end = $("alm-i-end").value || start;
  if (!title || toIdx(start) == null) return;
  if (toIdx(end) < toIdx(start)) end = start;
  const body = {title, start, end, color:pickColor, note:$("alm-i-note").value.trim()};
  if (editing){ const it = cur.items.find(x => x.id === editing); if (it) Object.assign(it, body); }
  else cur.items.push(Object.assign({id:uid("i")}, body));
  /* stretch the calendar if the item falls outside it */
  if (toIdx(start) < toIdx(cur.start)){ cur.start = start; $("alm-start").value = start; }
  if (toIdx(end) > toIdx(cur.end)){ cur.end = end; $("alm-end").value = end; }
  markDirty(); resetForm(); render();
});
$("alm-i-cancel").addEventListener("click", resetForm);
$("alm-i-del").addEventListener("click", () => {
  const b = $("alm-i-del");
  if (!b.classList.contains("armed")){ b.classList.add("armed"); b.textContent = "Click again to remove"; return; }
  cur.items = cur.items.filter(x => x.id !== editing); markDirty(); resetForm(); render();
});

/* ---------- title and range ---------- */
$("alm-title").addEventListener("input", () => { cur.title = $("alm-title").value.trim() || "Untitled almanac"; markDirty(); renderPicker(); });
["alm-start", "alm-end"].forEach(id => $(id).addEventListener("change", () => {
  const s = $("alm-start").value, e = $("alm-end").value;
  if (toIdx(s) != null) cur.start = s;
  if (toIdx(e) != null) cur.end = e;
  if (toIdx(cur.end) < toIdx(cur.start)){ cur.end = cur.start; $("alm-end").value = cur.end; }
  markDirty(); render();
}));

/* ---------- saving ---------- */
function readLocal(){ try { return JSON.parse(localStorage.getItem(LOCAL_KEY) || "{}"); } catch(e){ return {}; } }
async function save(){
  if (saving || !cur) return true;
  saving = true; $("alm-save").disabled = true; status("Saving…");
  const body = clean(Object.assign({}, cur, {updatedAt:Date.now()}));
  try {
    if (db){
      try { await db.collection(COLL).doc(curId).set(body); }
      catch(e){ if (e && e.code === "unavailable"){ await new Promise(r => setTimeout(r, 800)); await db.collection(COLL).doc(curId).set(body); } else throw e; }
    } else {
      const all = readLocal(); all[curId] = body; localStorage.setItem(LOCAL_KEY, JSON.stringify(all));
    }
    almanacs.set(curId, body); cur.updatedAt = body.updatedAt; dirty = false; renderPicker();
    status(db ? "Saved" : "Saved in this browser only", "ok");
    return true;
  } catch(e){
    status("Not saved: " + ((e && e.message) || "the save failed") + ". Try again.", "err");
    return false;
  } finally { saving = false; $("alm-save").disabled = false; }
}
$("alm-save").addEventListener("click", save);
document.addEventListener("keydown", ev => {
  if ((ev.ctrlKey || ev.metaKey) && ev.key.toLowerCase() === "s" && !$("tab-almanac").hidden){ ev.preventDefault(); save(); }
});

/* ---------- several almanacs ---------- */
$("alm-which").addEventListener("change", async () => {
  const next = $("alm-which").value;
  if (dirty && !(await save())){ $("alm-which").value = curId; return; }   /* keep the work if it could not be saved */
  open(next);
});
$("alm-new").addEventListener("click", async () => {
  if (dirty && !(await save())) return;
  curId = uid("alm"); cur = blank(); dirty = true; editing = null;
  $("alm-title").value = cur.title; $("alm-start").value = cur.start; $("alm-end").value = cur.end;
  resetForm(); renderPicker(); render(); status("Not saved yet", "dirty");
  $("alm-title").focus(); $("alm-title").select();
});
$("alm-del").addEventListener("click", async () => {
  const b = $("alm-del");
  if (!curId) return;
  if (!b.classList.contains("armed")){ b.classList.add("armed"); b.textContent = "Click again to delete"; clearTimeout(delArmed); delArmed = setTimeout(() => { b.classList.remove("armed"); b.textContent = "Delete"; }, 4000); return; }
  clearTimeout(delArmed); b.classList.remove("armed"); b.textContent = "Delete";
  const id = curId;
  try {
    if (almanacs.has(id)){
      if (db) await db.collection(COLL).doc(id).delete();
      else { const all = readLocal(); delete all[id]; localStorage.setItem(LOCAL_KEY, JSON.stringify(all)); }
    }
    almanacs.delete(id);
    const first = [...almanacs.keys()][0];
    if (first) open(first); else { curId = uid("alm"); cur = blank(); dirty = true; $("alm-title").value = cur.title; $("alm-start").value = cur.start; $("alm-end").value = cur.end; resetForm(); renderPicker(); render(); status("Not saved yet", "dirty"); }
  } catch(e){ status("Not deleted: " + ((e && e.message) || "the delete failed"), "err"); }
});

/* ---------- start ---------- */
function startWith(){
  let pick = null; try { pick = localStorage.getItem(PICK_KEY); } catch(e){}
  if (pick && almanacs.has(pick)) return open(pick);
  const first = [...almanacs.entries()].sort((a, b) => (b[1].updatedAt || 0) - (a[1].updatedAt || 0))[0];
  if (first) return open(first[0]);
  curId = uid("alm"); cur = blank(); dirty = false;
  $("alm-title").value = cur.title; $("alm-start").value = cur.start; $("alm-end").value = cur.end;
  resetForm(); renderPicker(); render(); status("Not saved yet");
}
(async function(){
  renderSwatches();
  const use = window.claude && window.claude.use;
  try { db = use ? await window.claude.use("db") : null; } catch(e){ db = null; }
  if (!db){
    Object.entries(readLocal()).forEach(([id, a]) => almanacs.set(id, clean(a)));
    startWith(); if (!almanacs.size) status("Saves in this browser only");
    return;
  }
  let first = true;
  db.collection(COLL).onSnapshot(snap => {
    const next = new Map();
    snap.docs.forEach(d => { if (d.exists) next.set(d.id, clean(d.data() || {})); });
    almanacs = next;
    if (first){ first = false; startWith(); return; }
    /* someone saved elsewhere: take their copy, unless this view has unsaved changes */
    if (curId && almanacs.has(curId) && !dirty && !saving){
      const theirs = almanacs.get(curId);
      if ((theirs.updatedAt || 0) > (cur.updatedAt || 0)){ const keep = editing; open(curId); if (keep) editItem(keep); }
    }
    renderPicker();
  }, e => { status("Could not load the saved almanacs" + (e && e.message ? ": " + e.message : ""), "err"); if (first){ first = false; startWith(); } });
})();
})();
