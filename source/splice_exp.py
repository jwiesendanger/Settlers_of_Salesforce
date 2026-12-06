# Puts exp.css and exp.js (the Export tab images button) into ops-catan.html. Safe to run again.
h = open("ops-catan.html").read(); css = open("exp.css").read(); js = open("exp.js").read()
CS, CE = "/* ---------- Export ---------- */", "/* ---------- /Export ---------- */"
if CS in h: a = h.index(CS); b = h.index(CE, a) + len(CE); h = h[:a] + css.strip() + h[b:]
else: i = h.index("</style>"); h = h[:i] + css.strip() + "\n" + h[i:]
JS = "/* ================= Export: every tab"
if JS in h: i = h.rindex("<script>", 0, h.index(JS)); j = h.index("</script>", i) + len("</script>"); h = h[:i] + "<script>\n" + js + "</script>" + h[j:]
else: k = h.rindex("</script>") + len("</script>"); h = h[:k] + "\n<script>\n" + js + "</script>" + h[k:]
open("ops-catan.html", "w").write(h); print("spliced export")
