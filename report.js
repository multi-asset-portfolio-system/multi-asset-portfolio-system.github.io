/* The client's monthly report as a real PDF, written by hand (no library): A4, Helvetica, vector chart. window.PortfolioReport(d) */
"use strict";
(() => {
const W0 = [278,278,355,556,556,889,667,191,333,333,389,584,278,333,278,278,556,556,556,556,556,556,556,556,556,556,278,278,584,584,584,556,1015,667,667,722,722,667,611,778,722,278,500,667,556,833,722,778,667,778,722,667,611,722,667,944,667,667,611,278,278,278,469,556,333,556,556,500,556,556,278,556,556,222,222,500,222,833,556,556,556,556,333,500,278,556,500,722,500,500,500,334,260,334,584];
const W1 = [278,333,474,556,556,889,722,238,333,333,389,584,278,333,278,278,556,556,556,556,556,556,556,556,556,556,333,333,584,584,584,611,975,722,722,722,722,667,611,778,722,278,556,722,611,833,722,778,667,778,722,667,611,722,667,944,667,667,611,333,278,333,584,556,333,556,611,556,611,556,333,611,611,278,278,556,278,889,611,611,611,611,389,556,333,611,556,778,556,556,500,389,280,389,584];
const clean = (s) => String(s ?? "").replace(/₹/g, "Rs ").replace(/[−–—]/g, "-").replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/·/g, "|").replace(/[^\x20-\x7e]/g, "?");
const width = (s, z, b) => [...clean(s)].reduce((a, c) => a + ((b ? W1 : W0)[c.charCodeAt(0) - 32] || 556), 0) * z / 1000;
const rgb = (h) => [1, 3, 5].map((i) => (parseInt(h.slice(i, i + 2), 16) / 255).toFixed(3)).join(" ");
const C = { nav: "#101c2c", ink: "#0f1b2a", sub: "#47566a", line: "#dbe1e8", soft: "#f3f6f9", blue: "#1d5fa8", gray: "#8795a5", gold: "#a87400", teal: "#2b9186", up: "#0b7a4b", down: "#bf3328", todo: "#f2b233" };
class Page {
  constructor() { this.o = []; }
  n(v) { return (+v).toFixed(2); }
  text(x, y, s, { z = 9, b = false, c = C.ink, r = false, m = 0 } = {}) { let t = clean(s); if (m) while (t.length > 1 && width(t, z, b) > m) t = t.slice(0, -2) + "."; if (r) x -= width(t, z, b); this.o.push(`BT /F${b ? 2 : 1} ${z} Tf ${rgb(c)} rg ${this.n(x)} ${this.n(842 - y)} Td (${t.replace(/[\\()]/g, "\\$&")}) Tj ET`); }
  box(x, y, w, h, c) { this.o.push(`${rgb(c)} rg ${this.n(x)} ${this.n(842 - y - h)} ${this.n(w)} ${this.n(h)} re f`); }
  line(p, c, w = 1, dash = "") { this.o.push(`${rgb(c)} RG ${w} w [${dash}] 0 d 1 J 1 j ${p.map(([x, y], i) => `${this.n(x)} ${this.n(842 - y)} ${i ? "l" : "m"}`).join(" ")} S [] 0 d`); }
  area(p, c) { this.o.push(`${rgb(c)} rg ${p.map(([x, y], i) => `${this.n(x)} ${this.n(842 - y)} ${i ? "l" : "m"}`).join(" ")} h f`); }
}
function build(pages, title) { // the file itself: catalog, pages, two standard fonts, one stream per page
  const enc = (s) => Uint8Array.from(s, (c) => c.charCodeAt(0) & 255), obj = [], kids = pages.map((_, i) => `${5 + i * 2} 0 R`).join(" ");
  obj.push("<</Type/Catalog/Pages 2 0 R>>", `<</Type/Pages/Kids[${kids}]/Count ${pages.length}>>`, "<</Type/Font/Subtype/Type1/BaseFont/Helvetica/Encoding/WinAnsiEncoding>>", "<</Type/Font/Subtype/Type1/BaseFont/Helvetica-Bold/Encoding/WinAnsiEncoding>>");
  pages.forEach((p, i) => { const s = p.o.join("\n"); obj.push(`<</Type/Page/Parent 2 0 R/MediaBox[0 0 595 842]/Resources<</Font<</F1 3 0 R/F2 4 0 R>>>>/Contents ${6 + i * 2} 0 R>>`, `<</Length ${s.length}>>stream\n${s}\nendstream`); });
  obj.push(`<</Title(${clean(title).replace(/[\\()]/g, "\\$&")})/Producer(Portfolio System)>>`);
  let out = "%PDF-1.4\n"; const at = []; obj.forEach((o, i) => { at.push(out.length); out += `${i + 1} 0 obj\n${o}\nendobj\n`; });
  const x = out.length; out += `xref\n0 ${obj.length + 1}\n0000000000 65535 f \n${at.map((a) => String(a).padStart(10, "0") + " 00000 n \n").join("")}trailer\n<</Size ${obj.length + 1}/Root 1 0 R/Info ${obj.length} 0 R>>\nstartxref\n${x}\n%%EOF`;
  return enc(out);
}
const inr = (v) => `${v < -0.5 ? "-" : ""}Rs ${Math.abs(Math.round(v)).toLocaleString("en-IN")}`, sg = (v) => (Math.round(v) > 0 ? "+" : "") + inr(v), pct = (v) => `${v > 0 ? "+" : ""}${v.toFixed(2)}%`, col = (v) => (Math.round(v) > 0 ? C.up : Math.round(v) < 0 ? C.down : C.sub), n = (v) => Number(v).toLocaleString("en-IN"), n2 = (v) => Number(v).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

// d = {name, code, period, asof, value, invested, cash, loan, gain, month: {gain, base, charges, interest}, bench: {value, name}|null, rows: [{d, nav, in, b}], hold: [{s, b, q, a, p, v, g}], txn: [{d, side, s, b, q, p, v}], money: [{d, k, v}], mix: [[name, value]]}
window.PortfolioReport = (d) => {
  const pages = [], L = 40, R = 555; let p, y;
  const next = (first) => { p = new Page(); pages.push(p); if (first) { p.box(0, 0, 595, 92, C.nav); p.box(0, 92, 595, 3, C.todo); p.text(L, 40, "Multi Asset Portfolio System", { z: 17, b: true, c: "#ffffff" }); p.text(L, 60, "Portfolio report", { z: 10.5, c: "#b3c1d1" }); p.text(R, 40, d.name, { z: 13, b: true, c: "#ffffff", r: true, m: 240 }); p.text(R, 60, `${d.period}${d.code ? "  |  " + d.code : ""}`, { z: 10.5, c: "#b3c1d1", r: true }); y = 122; } else { p.text(L, 34, d.name, { z: 9, b: true, c: C.sub, m: 260 }); p.text(R, 34, `Portfolio report  |  ${d.period}`, { z: 9, c: C.sub, r: true }); p.line([[L, 42], [R, 42]], C.line, 0.7); y = 64; } };
  const room = (h) => { if (y + h > 790) next(false); }, head = (t, need = 60) => { room(need); p.text(L, y, t, { z: 11.5, b: true }); y += 14; };
  const table = (cols, rows, foot) => { // cols [title, x, right?]
    const top = () => { p.box(L, y - 2, R - L, 16, C.soft); for (const [t, x, r] of cols) p.text(x, y + 9, t, { z: 8, c: C.sub, r }); y += 16; }; top();
    for (const row of rows) { if (y + 15 > 790) { next(false); top(); } row.forEach((v, i) => { const [t, o] = Array.isArray(v) ? v : [v, {}]; p.text(cols[i][1], y + 11, t, { z: 8.5, r: cols[i][2], ...o }); }); p.line([[L, y + 15.5], [R, y + 15.5]], C.line, 0.4); y += 15.5; }
    if (foot) { foot.forEach((v, i) => { if (v === "") return; const [t, o] = Array.isArray(v) ? v : [v, {}]; p.text(cols[i][1], y + 12, t, { z: 8.5, b: true, r: cols[i][2], ...o }); }); y += 18; } y += 20; };
  next(true);
  const kp = [["Value", inr(d.value), C.ink, `on ${d.asof}`], ["Invested", inr(d.invested), C.ink, "deposits less withdrawals"], ["Total profit / loss", sg(d.gain), col(d.gain), d.invested > 0 ? pct((d.gain / d.invested) * 100) : ""], [`Profit / loss, ${d.period}`, sg(d.month.gain), col(d.month.gain), d.month.base > 0 ? pct((d.month.gain / d.month.base) * 100) : ""]];
  kp.forEach(([t, v, c, s], i) => { const x = L + i * 130; p.text(x, y, t, { z: 8.5, c: C.sub }); p.text(x, y + 17, v, { z: 13.5, b: true, c }); if (s) p.text(x, y + 30, s, { z: 8.5, c: i > 1 ? c : C.sub }); }); y += 52;
  if (d.rows.length > 1) {
    head("Value over time"); const h = 150, x0 = L + 46, w = R - x0, all = d.rows.flatMap((r) => [r.nav, r.in, ...(r.b ? [r.b] : [])]), lo0 = Math.min(...all), hi0 = Math.max(...all), pad = (hi0 - lo0) * 0.08 || hi0 * 0.02, lo = lo0 - pad, hi = hi0 + pad;
    const X = (i) => x0 + (i * w) / (d.rows.length - 1), Y = (v) => y + ((hi - v) * h) / (hi - lo), st = [0, 1, 2, 3].map((k) => lo + ((hi - lo) * (k + 0.5)) / 4);
    for (const v of st) { p.line([[x0, Y(v)], [R, Y(v)]], C.line, 0.5); p.text(x0 - 6, Y(v) + 3, v >= 1e7 ? (v / 1e7).toFixed(2) + " Cr" : (v / 1e5).toFixed(2) + " L", { z: 7.5, c: C.sub, r: true }); }
    const S = (k) => d.rows.map((r, i) => [X(i), Y(r[k])]).filter((_, i) => d.rows[i][k]);
    p.line(S("in"), C.gray, 1, "3 3"); if (d.rows.some((r) => r.b)) p.line(S("b"), C.gold, 1.1); p.line(S("nav"), C.blue, 1.7);
    [0, Math.floor((d.rows.length - 1) / 2), d.rows.length - 1].forEach((i, k) => { const t = d.rows[i].t; p.text(k === 0 ? x0 : k === 1 ? X(i) - width(t, 7.5) / 2 : R, y + h + 11, t, { z: 7.5, c: C.sub, r: k === 2 }); });
    let kx = x0; y += h + 26; for (const [t, c] of [["Portfolio value", C.blue], ["Invested", C.gray], ...(d.bench ? [[`Same money in ${d.bench.name}`, C.gold]] : [])]) { p.box(kx, y - 5, 14, 3, c); p.text(kx + 19, y - 1, t, { z: 8, c: C.sub }); kx += 34 + width(t, 8); } y += 14;
    if (d.bench) { const g = d.value - d.bench.value; p.text(L, y, `The same deposits on the same days in ${d.bench.name} would be ${inr(d.bench.value)}: this portfolio is ${inr(Math.abs(g))} ${g >= 0 ? "ahead" : "behind"}.`, { z: 9 }); y += 20; }
  }
  if (d.mix.length) { head("Where the money is", 50); const t = d.mix.reduce((a, m) => a + m[1], 0), cs = [C.blue, C.gold, C.teal, C.gray]; let x = L; d.mix.forEach(([, v], i) => { const w = ((R - L) * v) / t; p.box(x, y, Math.max(0, w - 1), 11, cs[i]); x += w; }); y += 24; let kx = L; d.mix.forEach(([k, v], i) => { const s = `${k} ${((100 * v) / t).toFixed(1)}%`; p.box(kx, y - 6, 7, 7, cs[i]); p.text(kx + 11, y, s, { z: 8.5 }); kx += 26 + width(s, 8.5); }); y += 12; if (d.loan > 1) { p.text(L, y + 4, `Includes shares bought with margin (MTF). Broker loan ${inr(d.loan)}.`, { z: 8.5, c: C.sub }); y += 14; } y += 12; }
  head(`Holdings on ${d.asof}`); const tag = (b) => ({ LIQ: "Cash ETF", ETF: "ETF", MTF: "Shares (MTF)", CNC: "Shares" })[b] || b;
  if (d.hold.length) table([["Name", L + 4], ["Type", 150], ["Qty", 265, true], ["Avg price", 325, true], ["Price", 385, true], ["Value", 460, true], ["Profit / loss", R - 4, true]], d.hold.map((k) => [[k.s, { b: true }], tag(k.b), n(k.q), n2(k.a), n2(k.p), inr(k.v), [sg(k.g), { c: col(k.g) }]]), ["Total", "", "", "", "", inr(d.hold.reduce((a, k) => a + k.v, 0)), [sg(d.hold.reduce((a, k) => a + k.g, 0)), { c: col(d.hold.reduce((a, k) => a + k.g, 0)) }]]);
  else { p.text(L, y + 8, d.nohold || "No holdings.", { z: 9, c: C.sub }); y += 26; }
  p.text(L, y - 2, `Cash in the account: ${inr(d.cash)}`, { z: 9 }); y += 20;
  head(`Buys and sells in ${d.period}`); if (d.txn.length) table([["Date", L + 4], ["", 105], ["Name", 145], ["Type", 250], ["Qty", 355, true], ["Price", 430, true], ["Value", R - 4, true]], d.txn.map((k) => [k.d, [k.side, { b: true, c: k.side === "BUY" ? C.up : C.down }], k.s, tag(k.b), n(k.q), n2(k.p), inr(k.v)])); else { p.text(L, y + 8, "None.", { z: 9, c: C.sub }); y += 26; }
  if (d.money.length) { head(`Money added and withdrawn in ${d.period}`); table([["Date", L + 4], ["", 145], ["Amount", R - 4, true]], d.money.map((k) => [k.d, k.k, inr(k.v)])); }
  room(70); p.line([[L, y], [R, y]], C.line, 0.7); y += 14;
  for (const t of [`Charges in ${d.period}: ${inr(d.month.charges)}. Margin (MTF) interest in ${d.period}: ${inr(d.month.interest)}. Both are already taken from the figures above.`, "Income tax is not deducted. Prices are closing prices of the date shown. The broker's contract notes and statements are final;", "please compare. This report is a record of the account, not investment advice. Past results do not promise future results."]) { p.text(L, y, t, { z: 8, c: C.sub }); y += 11.5; }
  pages.forEach((q, i) => q.text(R, 822, `Page ${i + 1} of ${pages.length}`, { z: 8, c: C.gray, r: true }));
  return build(pages, `Portfolio report ${d.name} ${d.period}`);
};
})();
