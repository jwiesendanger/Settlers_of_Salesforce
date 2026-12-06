(function(){
/* ================= Export: every tab as its own PNG, bundled in one ZIP ================= */
const $ = id => document.getElementById(id);
const nav = document.querySelector("nav.tabs");
if (!nav || $("exp-btn")) return;
const btn = document.createElement("button");
btn.type = "button"; btn.id = "exp-btn"; btn.className = "exp-btn";
btn.title = "Save a picture of every tab (one PNG each, in a ZIP)";
btn.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="5" width="18" height="14" rx="2"/><circle cx="9" cy="10" r="1.6"/><path d="M21 16l-5-5-8 8"/></svg><span>Export tab images</span>';
nav.appendChild(btn);
const label = btn.querySelector("span");
const load = src => new Promise((ok, bad) => { if ([...document.scripts].some(s => s.src === src)) return ok(); const s = document.createElement("script"); s.src = src; s.onload = ok; s.onerror = () => bad(new Error("could not load " + src)); document.head.appendChild(s); });
const pause = ms => new Promise(r => setTimeout(r, ms));
const slug = s => s.trim().replace(/^The\s+/i, "").replace(/[^A-Za-z0-9]+/g, "-").replace(/^-|-$/g, "");
function say(t){ label.textContent = t; }
/* html2canvas cannot draw HTML inside SVG (speech bubbles, banners): swap such SVGs for a picture of themselves first */
function cssFor(svg){
  const out = [];
  for (const sheet of document.styleSheets){ let rules; try { rules = sheet.cssRules; } catch(e){ continue; }
    for (const r of rules){ const t = r.cssText || ""; if (/village-scene|\.v-|\.vname|\.vsign|\.vfire/.test(t) && !/@keyframes/.test(t)) out.push(t); } }
  return out.join("\n").replace(/animation:[^;}]+;?/g, "");
}
async function flatten(root){
  const swaps = [];
  for (const svg of root.querySelectorAll("svg")){
    if (!svg.querySelector("foreignObject")) continue;
    const r = svg.getBoundingClientRect(); if (!r.width || !r.height) continue;
    const c = svg.cloneNode(true);
    c.setAttribute("xmlns", "http://www.w3.org/2000/svg"); c.setAttribute("width", r.width); c.setAttribute("height", r.height);
    const st = document.createElementNS("http://www.w3.org/2000/svg", "style"); st.textContent = cssFor(svg); c.insertBefore(st, c.firstChild);
    const wrap = svg.closest(".village-scene"); if (wrap) c.setAttribute("class", (c.getAttribute("class") || "") + " village-scene");
    const img = new Image(); img.width = r.width; img.height = r.height; img.style.cssText = `display:block;width:${r.width}px;height:${r.height}px`;
    img.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(new XMLSerializer().serializeToString(c));
    try { await img.decode(); } catch(e){ continue; }
    svg.style.display = "none"; svg.parentNode.insertBefore(img, svg); swaps.push([svg, img]);
  }
  return () => swaps.forEach(([svg, img]) => { img.remove(); svg.style.display = ""; });
}
btn.addEventListener("click", async () => {
  if (btn.disabled) return;
  btn.disabled = true;
  const tabs = [...nav.querySelectorAll('[role="tab"]')];
  const was = tabs.find(t => t.getAttribute("aria-selected") === "true");
  const y = window.scrollY;
  try {
    say("Loading tools…");
    await load("https://cdnjs.cloudflare.com/ajax/libs/html2canvas/1.4.1/html2canvas.min.js");
    await load("https://cdnjs.cloudflare.com/ajax/libs/jszip/3.10.1/jszip.min.js");
    const zip = new JSZip(), bg = getComputedStyle(document.body).backgroundColor || "#0b2a40";
    for (let i = 0; i < tabs.length; i++){
      const t = tabs[i], panel = $(t.getAttribute("aria-controls"));
      if (!panel) continue;
      say(`Drawing ${i + 1} of ${tabs.length}…`);
      t.click(); window.scrollTo(0, 0);
      await pause(t.id === "tabbtn-village" || t.id === "tabbtn-trade" ? 1600 : 900);
      const undo = await flatten(panel);
      let canvas;
      try {
        /* capture by page position, so tabs that stretch past the column (Trade Map, Athenaeum) come out whole */
        const p0 = panel.getBoundingClientRect(), pad = 12;
        let L = p0.left, T = p0.top, Rt = p0.right, B = p0.bottom;
        /* some tabs hold a full-width child (the Trade Map): take the box around all of it */
        [...panel.children, ...panel.querySelectorAll(":scope > * > *")].forEach(el => { const q = el.getBoundingClientRect(); if (!q.width || !q.height) return;
          L = Math.min(L, q.left); T = Math.min(T, q.top); Rt = Math.max(Rt, q.right); B = Math.max(B, q.bottom); });
        const r = {left:L, top:T, width:Rt - L, height:B - T};
        const x = Math.max(0, r.left + window.scrollX - pad), y0 = Math.max(0, r.top + window.scrollY - pad);
        canvas = await html2canvas(document.body, {backgroundColor:bg, scale:Math.min(2, Math.max(1, window.devicePixelRatio || 1)), useCORS:true, logging:false,
          x, y:y0, width:Math.min(document.documentElement.scrollWidth - x, r.width + pad * 2), height:r.height + pad * 2, scrollX:0, scrollY:0,
          windowWidth:document.documentElement.clientWidth,
          ignoreElements: el => el.id === "exp-btn" || el.classList && (el.classList.contains("tip") || el.classList.contains("tm-tip"))});
      } finally { undo(); }
      const blob = await new Promise(r => canvas.toBlob(r, "image/png"));
      zip.file(`${i + 1}-${slug(t.textContent) || "tab"}.png`, blob);
    }
    say("Packing…");
    const out = await zip.generateAsync({type:"blob"});
    const day = new Date(), name = `settlers-of-salesforce-tabs-${day.getFullYear()}-${String(day.getMonth() + 1).padStart(2, "0")}-${String(day.getDate()).padStart(2, "0")}.zip`;
    const dl = window.claude && window.claude.use ? await window.claude.use("downloads").catch(() => null) : null;
    if (dl) await dl.save({filename:name, data:out});
    else { const u = URL.createObjectURL(out), a = document.createElement("a"); a.href = u; a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 4000); }
    say("Saved");
  } catch(e){
    say(e && e.code === "declined" ? "Not saved" : "Export failed");
    console.error(e);
  } finally {
    if (was) was.click(); window.scrollTo(0, y);
    setTimeout(() => { say("Export tab images"); btn.disabled = false; }, 2200);
  }
});
})();
