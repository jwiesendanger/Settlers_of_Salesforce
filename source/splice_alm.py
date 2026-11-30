# Puts alm.css, alm.html and alm.js (The Almanac tab) into ops-catan.html. Safe to run again after edits.
h = open("ops-catan.html").read(); css = open("alm.css").read(); html = open("alm.html").read(); js = open("alm.js").read()
CS, CE = "/* ---------- The Almanac ---------- */", "/* ---------- /The Almanac ---------- */"
if CS in h:
    a = h.index(CS); b = h.index(CE, a) + len(CE); h = h[:a] + css.rstrip() + "\n" + CE + h[b:]
else:
    i = h.index("</style>"); h = h[:i] + css.rstrip() + "\n" + CE + "\n" + h[i:]
if 'id="tabbtn-almanac"' not in h:
    i = h.index('id="tabbtn-athenaeum"'); j = h.index("</button>", i) + len("</button>")
    btn = '\n    <button class="tab" role="tab" id="tabbtn-almanac" aria-controls="tab-almanac" aria-selected="false" type="button" tabindex="-1"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><rect x="3.5" y="5" width="17" height="15" rx="2"/><path d="M3.5 10h17M8 3v4M16 3v4"/><path d="M8 14h2M12 14h2M16 14h0.5M8 17h2M12 17h2"/></svg>The Almanac</button>'
    h = h[:j] + btn + h[j:]
HS, HE = "<!-- ALMANAC -->", "<!-- /ALMANAC -->"
block = HS + "\n" + html.rstrip("\n") + "\n" + HE
if HS in h:
    a = h.index(HS); b = h.index(HE, a) + len(HE); h = h[:a] + block + h[b:]
else:
    i = h.index('</div>\n<div class="tip" id="tip"'); h = h[:i] + block + "\n" + h[i:]
h = h.replace('const TABS = ["board", "guild", "village", "trade", "athenaeum"];', 'const TABS = ["board", "guild", "village", "trade", "athenaeum", "almanac"];')
JS = "/* ================= The Almanac"
if JS in h:
    i = h.rindex("<script>", 0, h.index(JS)); j = h.index("</script>", i) + len("</script>"); h = h[:i] + "<script>\n" + js + "</script>" + h[j:]
else:
    k = h.rindex("</script>") + len("</script>"); h = h[:k] + "\n<script>\n" + js + "</script>" + h[k:]
open("ops-catan.html", "w").write(h)
print("spliced almanac")
