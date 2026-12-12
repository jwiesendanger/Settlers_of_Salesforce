(function(){
/* ================= Insights: Claude reads the board's tasks and writes a short Thoughts / Risks / Pain Points report ================= */
const $ = id => document.getElementById(id);
const host = document.querySelector(".bsearch");
if (!host || $("ins-row")) return;
const LENSES = {
  thoughts:{label:"Thoughts", title:"Thoughts on the team's work", ask:"Give your overall observations about where the team's effort is going: themes, balance of work across people and projects, and one or two practical suggestions."},
  risks:{label:"Risks", title:"Risks", ask:"Identify the main delivery risks: overdue or soon-due work, people who look overloaded, single points of failure, work with no due date that probably matters, and anything tied to big deadlines (for example a go-live or migration)."},
  pain:{label:"Pain Points", title:"Pain points", ask:"Identify recurring friction: repetitive or manual tasks that pile up, request types that keep coming back, work that sits aging, and process gaps the task list suggests. Suggest where automation or a better intake could help."}
};
const mk = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };

/* buttons under the search */
const row = mk("div", "ins-row"); row.id = "ins-row";
row.appendChild(mk("span", "ins-lab", "Ask Claude about the board:"));
Object.entries(LENSES).forEach(([k, l]) => { const b = mk("button", "ins-btn", l.label); b.type = "button"; b.dataset.lens = k; b.addEventListener("click", () => run(k)); row.appendChild(b); });
row.appendChild(mk("span", "ins-scope")).id = "ins-scope";
host.appendChild(row);

/* the popup */
const back = mk("div", "ins-back"); back.hidden = true;
const card = mk("div", "ins-card"); card.setAttribute("role", "dialog"); card.setAttribute("aria-modal", "true"); card.setAttribute("aria-labelledby", "ins-h");
card.innerHTML = '<div class="ins-head"><div><div class="ins-eyebrow" id="ins-eye"></div><h3 id="ins-h"></h3></div><button type="button" class="ins-x" id="ins-x" aria-label="Close">×</button></div><div class="ins-body" id="ins-body" aria-live="polite"></div><div class="ins-foot"><span id="ins-note"></span><button type="button" class="ins-again" id="ins-again">Ask again</button></div>';
back.appendChild(card); document.body.appendChild(back);
let lastFocus = null, current = null, ctl = null;
const cache = new Map();
function open(){ lastFocus = document.activeElement; back.hidden = false; $("ins-x").focus(); }
function close(){ back.hidden = true; if (ctl) ctl.abort(); if (lastFocus) lastFocus.focus(); }
$("ins-x").addEventListener("click", close);
back.addEventListener("click", e => { if (e.target === back) close(); });
document.addEventListener("keydown", e => { if (e.key === "Escape" && !back.hidden) close(); });
$("ins-again").addEventListener("click", () => { if (current) { cache.delete(scopeKey(current)); run(current); } });

/* which tasks: the person picked in the search dropdown, or the whole team */
function scope(){
  const who = $("bs-who") && $("bs-who").value;
  const people = (window.__board && window.__board.people()) || [];
  const list = who ? people.filter(p => p.key === who) : people;
  return {who, label: who && list[0] ? list[0].name : "the whole team", people:list};
}
const scopeKey = lens => lens + "|" + (scope().who || "all") + "|" + ((window.__board && window.__board.people() || []).length);
function taskLines(people){
  const today = new Date().toISOString().slice(0, 10), out = [], byGid = new Map();
  const tag = {brick:"open, recent or due soon", ore:"open, aging (made 30+ days ago, no near due date)", wool:"open", gold:"done in last 5 business days"};
  people.forEach(p => ["brick", "ore", "wool", "gold"].forEach(cat => (p[cat] || []).forEach(t => {
    if (byGid.has(t.gid)) return;
    byGid.set(t.gid, {name:t.name, url:t.url, who:p.name});
    const proj = (t.projects || []).map(x => x.name).filter(Boolean).join("; ");
    out.push(`[${t.gid}] ${p.name} | ${tag[cat]}${t.due ? " | due " + t.due + (t.due < today && cat !== "gold" ? " (OVERDUE)" : "") : cat === "gold" ? "" : " | no due date"}${t.created ? " | made " + String(t.created).slice(0, 10) : ""}${proj ? " | " + proj : ""} | ${t.name}`);
  })));
  return {lines:out, byGid};
}

/* render text with [[gid]] references as links to the tasks */
function rich(el, text, byGid){
  String(text || "").split(/(\[\[\d+\]\])/g).forEach(part => {
    const m = /^\[\[(\d+)\]\]$/.exec(part);
    if (!m){ el.appendChild(document.createTextNode(part)); return; }
    const t = byGid.get(m[1]);
    if (!t){ return; }
    const a = mk("a", "ins-link", t.name.length > 70 ? t.name.slice(0, 68) + "…" : t.name);
    a.href = t.url || "#"; a.target = "_blank"; a.rel = "noopener"; a.title = `${t.name} (${t.who})`;
    el.appendChild(a);
  });
}
function show(lens, res, byGid, sc){
  const body = $("ins-body"); body.textContent = "";
  if (res.headline) body.appendChild(mk("p", "ins-headline", res.headline));
  const p = mk("p", "ins-report"); rich(p, res.report, byGid); body.appendChild(p);
  const items = (Array.isArray(res.items) ? res.items : []).filter(x => x && byGid.has(String(x.gid))).slice(0, 8);
  if (items.length){
    body.appendChild(mk("h4", null, "Tasks to look at"));
    const ul = mk("ul", "ins-items");
    items.forEach(x => { const t = byGid.get(String(x.gid)), li = mk("li"), a = mk("a", "ins-link", t.name); a.href = t.url || "#"; a.target = "_blank"; a.rel = "noopener";
      li.append(a, mk("span", "ins-who", " · " + t.who)); if (x.why) li.appendChild(mk("div", "ins-why", x.why)); ul.appendChild(li); });
    body.appendChild(ul);
  }
  $("ins-note").textContent = `Read ${sc.count} task${sc.count === 1 ? "" : "s"} for ${sc.label}. Claude's reading; check before acting on it.`;
}
async function run(lens){
  current = lens;
  const L = LENSES[lens], sc = scope(), {lines, byGid} = taskLines(sc.people);
  $("ins-eye").textContent = `Claude · ${sc.label}`; $("ins-h").textContent = L.title; open();
  const body = $("ins-body"); body.textContent = ""; $("ins-note").textContent = "";
  if (!lines.length){ body.appendChild(mk("p", "ins-wait", "No tasks are loaded yet. Let the board finish loading, then try again.")); return; }
  const key = scopeKey(lens);
  if (cache.has(key)){ show(lens, cache.get(key), byGid, {count:lines.length, label:sc.label}); return; }
  const sample = window.claude && window.claude.use ? await window.claude.use("sample").catch(() => null) : null;
  if (!sample){ body.appendChild(mk("p", "ins-wait", "This needs the page opened in Claude, so Claude can read the tasks.")); return; }
  body.appendChild(mk("p", "ins-wait", `Reading ${lines.length} tasks…`));
  let budget = 60000; try { const lim = await sample.limits(); if (lim && lim.maxPromptBytes) budget = Math.max(8000, Math.floor(lim.maxPromptBytes * 0.7)); } catch(e){}
  let text = "", used = 0;
  for (const ln of lines){ if (used + ln.length + 1 > budget) break; text += ln + "\n"; used += ln.length + 1; }
  const prompt = `You are reviewing the Asana work of the University of Kentucky Enterprise Salesforce Ops team (Salesforce CRM admins, developers and Marketing Cloud). Today is ${new Date().toDateString()}.
Scope: ${sc.label}.
Task: ${L.ask}
Rules: Use only the tasks below. Be concrete and brief: the report is 3 to 5 sentences in plain language. When you mention a specific task, write its id as [[gid]] (for example [[1234567890]]) so it becomes a link; mention at most 6 tasks in the report. Do not invent tasks, people or dates.
Return JSON only: {"headline": "one short sentence", "report": "3 to 5 sentences with [[gid]] references", "items": [{"gid": "task id", "why": "one short line"}]} with at most 6 items.
TASKS (id | person | status | dates | projects | name):
${text}`;
  ctl = new AbortController();
  try {
    const res = await sample.json(prompt, {signal:ctl.signal, modelTier:"default"});
    if (current !== lens) return;
    cache.set(key, res || {});
    show(lens, res || {}, byGid, {count:lines.length, label:sc.label});
  } catch(e){
    if (e && e.name === "AbortError") return;
    body.textContent = "";
    body.appendChild(mk("p", "ins-wait", e && e.code === "not_granted" ? "Claude was not allowed to read the tasks. Allow it when asked, then try again." : e && e.code === "rate_limited" ? "Too many requests just now. Wait a minute and try again." : "Claude could not finish the report" + (e && e.message ? ": " + e.message : "") + "."));
  }
}
})();
