/* The engine's alerts (written line by line for Telegram) as a report: figures, tables, one order ticket per client.
   Nothing may get lost: a line that no rule here knows is shown as text (test_alerts.mjs checks every number and word). */
"use strict";
window.AlertView = ({ h, botText, inr, ic, when, clientId, live = () => null }) => {
  // ---------------------------------------------------------------- reading
  const EMO = /[\p{Extended_Pictographic}\u{FE0F}\u{200D}]/gu;
  const bare = (l) => l.replace(/<[^>]+>/g, "").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&amp;/g, "&");
  const tidy = (s) => s.replace(EMO, "").replace(/\s+/g, " ").trim().replace(/^[•↳]\s*/, "").trim();
  const txt = (l) => tidy(bare(l));
  const rich = (l) => botText(l.replace(EMO, "").replace(/^\s*(<i>)?\s*[•↳]\s*/, "$1").replace(/[ \t]+/g, " ").trim());
  const split = (s) => { const r = []; let d = 0, c = ""; for (let i = 0; i < s.length; i++) { if (s[i] === "(") d++; if (s[i] === ")") d--; if (d <= 0 && s.startsWith(" | ", i)) { r.push(c); c = ""; i += 2; } else c += s[i]; } r.push(c); return r.map((x) => x.trim()).filter(Boolean); };
  const rs = (s) => (s === undefined || s === null ? null : (/^[-−]/.test(s) ? -1 : 1) * Number(String(s).replace(/[^\d.]/g, "")));
  const lines = (b) => String(b || "").split("\n").map((l) => l.trim()).filter((l) => l && !/^[━─\s]+$/.test(l));
  const kindOf = (b) => { const t = bare(lines(b)[0] || "");
    return /CLIENT ORDERS — \d+ clients/.test(t) ? "head" : /^👤.* — Net NAV /.test(t) ? "client" : /^👤.* — run /.test(t) ? "rclient" : /client order set\(s\)/.test(t) ? "remind" : /Roz ka P&L —/.test(t) ? "daily"
      : / — (BI-WEEKLY FULL REBALANCE|WEEKLY SAFETY CHECK|CTA BRAKE |WEEKLY REGIME SWITCH)/.test(t) ? "master" : "other"; };

  // one Friday = the system's alert + the summary + one message per client
  function groups(list) {
    const out = []; let g = null; const min = (a, b) => Math.abs(new Date(a) - new Date(b)) / 6e4;
    for (const r of [...list].sort((a, z) => a.id - z.id)) {
      const k = kindOf(r.body), near = g && min(g.last, r.created_at) < 20;
      if (k === "head" && near && g.kind === "run" && !g.head && !g.clients.length) g.head = r;
      else if (k === "client" && near && g.kind === "run") g.clients.push(r);
      else if (k === "rclient" && near && g.kind === "remind") g.clients.push(r);
      else { g = { id: r.id, kind: ["master", "head", "client"].includes(k) ? "run" : ["remind", "rclient"].includes(k) ? "remind" : k, clients: [] }; if (/client$/.test(k)) g.clients.push(r); else g[k === "master" || k === "head" ? k : "msg"] = r; out.push(g); }
      (g.ids ||= []).push(r.id);
      g.last = r.created_at; g.at ||= r.created_at; g.tg = (g.tg ?? true) && !!r.tg_delivered; g.mail = (g.mail ?? true) && !!r.emailed;
    }
    return out.reverse().map((x) => ({ ...x, ...about(x) }));
  }
  const cut = (s) => { const i = s.indexOf(" — "); return i < 0 ? s : s.slice(i + 3); };
  function about(g) {
    const src = g.master || g.head || g.msg || g.clients[0], t = txt(lines(src.body)[0] || ""), all = bare((g.master || g.head || src).body);
    if (g.kind === "run") {
      const o = cut(t), hd = g.head ? readHead(g.head.body) : null, m = /REGIME SWITCH \((\w+) ➜ (\w+)\)/.exec(o), sig = /Signal Close: (.+)/.exec(all);
      return { orig: t, title: !g.master ? "Client orders" : /BI-WEEKLY/.test(o) ? "Bi-weekly rebalance" : /SAFETY CHECK/.test(o) ? "Weekly safety check" : m ? `Bazaar badla: ${m[1]} se ${m[2]}` : /ESCALATED/.test(o) ? `CTA brake laga ${(/\(.*\)/.exec(o) || [""])[0]}` : /UNLOCK/.test(o) ? "CTA brake hata, phir se kharid" : o,
        live: /LIVE SIGNAL|\(LIVE\)/.test(all), signal: sig ? tidy(sig[1]) : "", head: g.head, sum: hd, n: g.clients.length || hd?.n || 0, orders: hd?.orders ?? null };
    }
    if (g.kind === "daily") return { orig: t, title: "Roz ka P&L", sub: cut(t) };
    if (g.kind === "remind") return { orig: t, title: "Order confirm karna baaki", n: g.clients.length };
    const o = cut(t);
    return { orig: t, title: /RECOVERY/.test(o) ? "Adhoora run wapas theek kiya" : /CLIENT ORDERS FAILED/.test(o) ? "Client orders nahi bane" : /ABORT/.test(o) ? "Alert ruka: data poora nahi tha" : /UNIFIED LIVE CLOUD/.test(o) ? "System test" : /AUTO-CLEANUP/.test(o) ? "Purana data saaf hua" : /TAX-LOSS HARVEST/.test(o) ? "March: tax bachane wali bikri" : /STORAGE GUARD/.test(o) ? "Database bharne wala hai" : o || t, bad: /ABORT|FAILED|nahi bana|GUARD/.test(t) };
  }
  function readHead(b) {
    const r = { notes: [] };
    for (const l of lines(b)) { const t = txt(l); let m;
      if ((m = /^CLIENT ORDERS — (\d+) clients \((.+)\)$/.exec(t))) { r.n = +m[1]; r.mode = m[2]; }
      else if ((m = /^Kul Net NAV ~(-?Rs [\d,]+) \| Orders: (\d+) \| (.+)$/.exec(t))) { r.nav = rs(m[1]); r.orders = +m[2]; r.exec = m[3]; }
      else r.notes.push(rich(l)); }
    return r;
  }
  function readClient(b) {
    const r = { sells: [], buys: [], plain: [], notes: [] };
    for (const l0 of lines(b)) { let m; const mk = /^\s*•/.test(l0) && / ⚠️ <b>([^<]+)<\/b>\s*$/.exec(l0), l = mk ? l0.slice(0, mk.index) : l0, t = txt(l), fl = mk ? mk[1] : ""; // fl = NSE's mark on the stock (ASM, circuit)
      if (r.name === undefined && (m = /^(.*) — Net NAV (-?Rs [\d,]+)( \(MTF off\))?$/.exec(t))) { r.name = m[1]; r.nav = rs(m[2]); r.off = !!m[3]; }
      else if (r.name === undefined && (m = /^(.*) — run (.+)$/.exec(t))) { r.name = m[1]; r.run = m[2]; }
      else if ((m = /^Alert: (.+?) close \| Execution: (.+)$/.exec(t))) { r.alert = m[1]; r.exec = m[2]; }
      else if (/^SELL \(pehle\):$/.test(t) || (m = /^BUY \((.+)\):$/.exec(t))) { if (m) r.rule = m[1]; }
      else if ((m = /^(\S+) (CNC|MTF|ETF|LIQ) — (\S+) qty \(~(-?Rs [\d,]+)\) ?(.*)$/.exec(t))) r.sells.push({ s: m[1], b: m[2], q: m[3], amt: rs(m[4]), why: m[5], fl });
      else if ((m = /^(\S+) (CNC|MTF|ETF|LIQ) — (\S+) qty(?: ≤ (Rs [\d,.]+))? \(cash ~(-?Rs [\d,]+)(?:, margin (.+?), loan (Rs [\d,]+))?\) ?(.*)$/.exec(t))) r.buys.push({ s: m[1], b: m[2], q: m[3], lim: m[4], amt: rs(m[5]), mg: m[6], loan: rs(m[7]), why: m[8], fl });
      else if ((m = /^(BUY|SELL) (\S+) (CNC|MTF|ETF|LIQ) (\S+) qty$/.exec(t))) r.plain.push({ side: m[1], s: m[2], b: m[3], q: m[4] });
      else if ((m = /^Kharcha ~(-?Rs [\d,]+) \| Baad me cash ~(-?Rs [\d,]+)(?: \| MTF loan ~(-?Rs [\d,]+))?$/.exec(t))) { r.fee = rs(m[1]); r.after = rs(m[2]); r.loan = rs(m[3]); }
      else if (t === "Koi order nahi.") r.none = true;
      else r.notes.push(rich(l)); }
    return r;
  }
  // a client's orders as they stand now: money or margin changed after that evening changes the page too, not only the order list (2 Jan 2027)
  function readNow(b) {
    const r = readClient(b), x = r.nav === undefined ? null : live(r.name, r.alert); if (!x) return r;
    const n = (q) => Number(String(q).replace(/,/g, "")), old = { SELL: Object.fromEntries(r.sells.map((o) => [`${o.s}|${o.b}`, o])), BUY: Object.fromEntries(r.buys.map((o) => [`${o.s}|${o.b}`, o])) }, was = (o) => old[o.side][`${o.s}|${o.b}`];
    const os = x.orders.filter((o) => !o.off || was(o)).map((o) => (o.off ? { ...was(o), side: o.side, same: true } : o)), same = os.length === r.sells.length + r.buys.length && os.every((o) => o.same || (was(o) && n(was(o).q) === o.q)); if (same) return r;
    const mk = (o) => (o.same ? o : { s: o.s, b: o.b, q: String(o.q), amt: o.amt, lim: o.lim ? `Rs ${o.lim.toFixed(2)}` : undefined, mg: o.mg, loan: o.ln || null, why: o.why, fl: was(o)?.fl || "" });
    return { ...r, now: true, nav: x.nav, sells: os.filter((o) => o.side === "SELL").map(mk), buys: os.filter((o) => o.side === "BUY").map(mk), fee: x.orders.reduce((a, o) => a + (o.off ? 0 : o.fee), 0), after: x.after, loan: x.loan > 1 ? x.loan : null, none: false };
  }
  const SEC = [[/^(MARKET RADAR|DUAL MARKET)/, "radar", "Bazaar aur system ki haalat"], [/^STEP 1/, "exit", "Bechna"], [/^FRIDAY STOP-LOSS EXIT/, "exit", "Stop-loss: poora bechna"], [/^MTF(-BOOK| )DE-LEVERAGE|^MTF DE-LEVERAGE/, "delev", "MTF kam karna"],
    [/^MTF ➜ CNC CONVERT/, "conv", "MTF ko CNC banana"], [/^PROFIT-ONLY TRIM/, "trim", "Thoda bechna (trim)"], [/^LEDGER BHARNA/, "delev", "MTF byaaj ke liye ledger bharna"], [/^STEP 2/, "buy", "Naye stock kharidna"], [/^STEP 3/, "topup", "MTF top-up"], [/^STEP 4/, "etf", "Gold aur ETF"], [/^CASH PLAN/, "cash", "Cash plan"],
    [/^ACTIVE SAFE POSITIONS/, "safe", "Surakshit holdings"], [/^MASTER (MODEL )?PORTFOLIO/, "port", "System ka portfolio"], [/^NEW CLIENT SYNC BASKET/, "basket", "Naye client ki pehle din ki list"], [/^ELIGIBLE FIFO TAX-HARVEST LOTS/, "tax", "Bech sakte hain (FIFO)"]];
  const NAME = { etf: "Gold aur ETF", cash: "Cash aur kharcha" }, P = "(-?\\+?[\\d.,]+%|N/A)", R = "(₹[\\d.,]+|N/A)", re = (s) => new RegExp(`^${s}$`);
  const ROW = [
    ["exit", re(`(\\d+)\\. (\\S+)(?: \\((.+?)\\))? \\| (SELL .+?) \\| ${P} \\(${R} ➜ ${R}\\) \\| (.+)`), (m) => ({ i: m[1], s: m[2], sub: m[3], ord: m[4], pl: m[5], from: m[6], px: m[7], why: m[8] })],
    ["delev", re(`(\\S+) \\[(\\w+)\\] — SELL ${P} \\(${R} \\| (?:PnL )?${P}\\) \\| (.+)`), (m) => ({ s: m[1], b: m[2], w: m[3], px: m[4], pl: m[5], why: m[6] })],
    ["conv", re(`(\\S+) — MTF ${P} ko CNC banayein: (.+)`), (m) => ({ s: m[1], w: m[2], how: m[3] })],
    ["trim", re(`(\\S+)(?: \\[MTF ${P} first\\])?: ${P} ➜ ${P} \\(becho ~${P}\\) \\(${R} \\| ${P} \\| Rank #(\\d+)\\)`), (m) => ({ s: m[1], mtf: m[2], from: m[3], to: m[4], w: m[5], px: m[6], pl: m[7], rk: m[8] })],
    ["buy", re(`(\\d+)\\. (\\S+) \\| ${P} ORDER \\((.+?)\\) \\| ${R} \\| Rank #(\\d+) \\| Score (\\S+)`), (m) => ({ i: m[1], s: m[2], w: m[3], b: m[4], px: m[5], rk: m[6], sc: m[7] })],
    ["topup", re(`(\\S+) — ${P} MTF BUY ORDER \\((qty = .+?)\\) \\(${R} \\| Held PnL: ${P}\\)`), (m) => ({ s: m[1], w: m[2], how: m[3], px: m[4], pl: m[5] })],
    ["etf", re(`(\\S+): ([A-Z][\\w /+%-]*) \\(${P} ➜ ${P}\\) \\| (.+?)(?: \\| ${R})? \\| (.+)`), (m) => ({ s: m[1], act: m[2], from: m[3], to: m[4], what: m[5], px: m[6], why: m[7] })],
    ["safe", re(`(\\S+)(?: \\[([\\w-]+)\\])? \\((.+?%)\\) \\| ${P} \\| ${R} \\((.+)\\)`), (m) => ({ s: m[1], tag: m[2], w: m[3], pl: m[4], px: m[5], buf: m[6] })],
    ["port", re(`(\\d+)\\. (\\S+) — ${P}(?: \\((CNC .+?)\\))? \\(${R} \\| (.+?)\\)(?: \\[([\\w-]+)\\])?`), (m) => ({ i: m[1], s: m[2], w: m[3], mix: m[4], px: m[5], sec: m[6], tag: m[7] })],
    ["port", re(`(\\S+) \\(ETF\\) — ${P} \\(${R}\\)`), (m) => ({ s: m[1], w: m[2], px: m[3], sec: "ETF" })],
    ["port", re(`(LIQUID\\w+|Ledger free cash) — ${P}(?: \\((.+)\\))?`), (m) => ({ s: m[1], w: m[2], sec: m[3] || "Cash" })],
    ["basket", re(`(.+?) \\((CNC|ETF|Reserve.*?)\\): ${P}(?: \\(${R}\\))?`), (m) => ({ s: m[1], b: m[2], w: m[3], px: m[4] })],
    ["tax", re(`(\\S+) \\[(\\w+)\\] \\| Loss: ${P} \\| Held: (\\d+d) \\| Rank #(\\d+) \\| ${R}`), (m) => ({ s: m[1], b: m[2], pl: m[3], held: m[4], rk: m[5], px: m[6] })],
  ];
  const MORE = [ // the "↳" lines under a row
    [re(`Haath me ~${P} of NAV \\((.+)\\)`), (r, m) => { r.got = m[1]; r.gn = m[2]; }],
    [re(`Cash lagega ${P} of NAV \\((order \\+ 0\\.5% kharcha) ${P}\\)`), (r, m) => { r.cash = m[1]; r.fee = m[3]; }],
    [re(`(.+) \\| Vol ${P} \\| FIP (\\S+) \\| 52WH (\\S+) \\| 12/6/3M: (\\S+%) \\| (.+)`), (r, m) => { Object.assign(r, { sec: m[1], vol: m[2], fip: m[3], wh: m[4], mom: m[5], el: m[6] }); }],
    [re(`Aapka cash ${P} of NAV = margin (.+?): ${P} \\+ 0\\.5% kharcha ${P} \\+ ₹30 pledge ${P} \\| Broker loan ${P}: ${P}`), (r, m) => { Object.assign(r, { cash: m[1], mg: m[2], mv: m[3], fee: m[4], plg: m[5], lp: m[6], loan: m[7] }); }],
  ];
  function readMaster(b) {
    const r = { secs: [], tail: [], facts: [] }, ls = lines(b); let s = null, row = null;
    const open = (key, title, orig) => { s = { key, title, orig, rows: [], kv: [], notes: [], raw: [] }; r.secs.push(s); row = null; return s; };
    r.orig = txt(ls[0] || "");
    for (const l of ls.slice(1)) { const t = txt(l), sub = /^\s*(<i>)?\s*↳/.test(l); let m;
      if ((m = /^Signal Close: (.+)$/.exec(t))) { r.signal = m[1]; continue; }
      if ((m = /^Execution: (.+)$/.exec(t))) { r.exec = m[1]; continue; }
      if (/^(LIVE SIGNAL|Preview Only)/.test(t)) { r.mode = t; continue; }
      if (/^(ℹ|💡|⏳|📌|⚠|⚠)/u.test(l)) { r.tail.push(rich(l)); continue; }
      const sc = !/^(•|<b>\d)/.test(l) && SEC.find(([x]) => x.test(t));
      if (sc) { open(sc[1], sc[2], t); continue; }
      if (sub && row) { const k = MORE.find(([x]) => x.test(t)); if (k) { k[1](row, k[0].exec(t)); continue; } }
      if (!sub) { const k = ROW.find(([key, x]) => (key !== "basket" || s?.key === "basket") && (key !== "etf" || s?.key !== "trim") && x.test(t));
        if (k) { if (s?.key !== k[0]) open(k[0], NAME[k[0]] || SEC.find((x) => x[1] === k[0])[2], ""); row = k[2](k[1].exec(t)); s.rows.push(row); continue; } }
      if (/^ALL HOLDINGS SAFE!/.test(t)) { r.safe = t; continue; }
      if (/^(Kul haath me|Is alert ka kul kharcha): /.test(t) && s?.key !== "cash") open("cash", NAME.cash, "");
      if (s && ["radar", "port", "basket"].includes(s.key) && !sub && split(t).every((x) => /^.{2,40}?: ./.test(x))) { for (const x of split(t)) { m = /^(.+?): (.+)$/.exec(x); s.kv.push([m[1], m[2]]); } continue; }
      if (s?.key === "cash" && !sub && (m = /^((?:<b>)?[^:<]{3,60}): (.+)$/.exec(l.replace(EMO, "").replace(/^\s*•\s*/, "").replace(/\s+/g, " ").trim()))) { s.raw.push([bare(m[1]), botText(m[2])]); continue; }
      if (!s && (m = /^([^:]{3,40}): (.+)$/.exec(t))) { r.facts.push([m[1], m[2]]); continue; }
      (s ? s.notes : r.tail).push(rich(l)); }
    return r;
  }
  function readDaily(b) {
    const r = { rows: [], notes: [] };
    for (const l of lines(b)) { const t = txt(l); let m;
      if ((m = /^Roz ka P&L — (.+)$/.exec(t))) r.day = m[1];
      else if ((m = /^(\d+) clients \| (-?Rs [\d,]+) \| aaj (\S+ ?Rs [\d,]+|\S+ [\d,]+) \| kul (.+)$/.exec(t))) Object.assign(r, { n: m[1], nav: rs(m[2]), d: rs(m[3]), all: rs(m[4]) });
      else if ((m = /^(.+?) (-?Rs [\d,]+) \| aaj (.+?) \| kul (.+?)(?: \| (\d+ order confirm nahi))?$/.exec(t)) && /^\s*•/.test(l)) r.rows.push({ s: m[1], nav: rs(m[2]), d: /\d/.test(m[3]) ? rs(m[3]) : null, all: rs(m[4]), wait: m[5] });
      else r.notes.push(rich(l)); }
    return r;
  }

  // ---------------------------------------------------------------- showing
  const sign = (p) => (/^[-−]/.test(p) && !/^[-−]0\.?0*%$/.test(p) ? "down" : /[1-9]/.test(p) ? "up" : "dim");
  const pl = (p) => (p ? h`<span class="${sign(p)} b">${p}</span>` : ""), money = (v) => (v === null || v === undefined || Number.isNaN(v) ? "–" : inr(v)), sg = (v) => (v === null ? "–" : h`<span class="b ${v > 0 ? "up" : v < 0 ? "down" : "dim"}">${v > 0 ? "+" : ""}${inr(v)}</span>`);
  const prod = (b) => h`<span class="tag ${b === "MTF" ? "mtf" : ""}">${b === "LIQ" ? "Cash ETF" : b}</span>`, lim = (s) => (s ? (/\.\d/.test(s) ? "≤ ₹" + rs(s).toLocaleString("en-IN", { minimumFractionDigits: 2 }) : `≤ ${inr(rs(s))}`) : "Market");
  const qty = (q) => (/^[\d.]+$/.test(q) ? Number(q).toLocaleString("en-IN", { maximumFractionDigits: 4 }) : q);
  const stock = (r, sub) => h`<b class="b">${r.s}</b>${r.tag ? h` <span class="tag">${r.tag}</span>` : ""}${sub ? h`<div class="sub">${sub}</div>` : ""}`;
  // columns: [head, cell(row), "num" | "t" | "w", always?]; a column no row fills is left out
  const table = (cols, rows, foot) => { const has = (v) => v !== "" && v !== undefined && v !== null, c = cols.filter((x) => x[3] || rows.some((r) => has(x[1](r))));
    return h`<div class="tw"><table class="cards"><thead><tr>${c.map((x) => h`<th class="${x[2] === "num" ? "num" : ""}">${x[0]}</th>`)}</tr></thead><tbody>${rows.map((r) => h`<tr ${r.go ? h`class="go${r.on ? " on" : ""}" data-a="go" data-to="${r.go}"` : ""}>${c.map((x) => { const v = x[1](r); return h`<td class="${x[2] || ""}${has(v) ? "" : " off"}" data-l="${x[0]}">${has(v) ? (x[2] === "t" ? v : h`<div class="cv">${v}</div>`) : ""}</td>`; })}</tr>`)}</tbody>${foot ? h`<tfoot><tr>${c.map((x, i) => h`<td class="${x[2] || ""}${has(foot[x[0]]) || !i ? "" : " off"}" data-l="${x[0]}">${i ? foot[x[0]] ?? "" : foot[x[0]] ?? "Kul"}</td>`)}</tr></tfoot>` : ""}</table></div>`; };
  const notes = (a) => (a.length ? h`<div class="anotes">${a.map((x) => h`<p>${x}</p>`)}</div>` : "");
  const box = (title, orig, body, tag) => h`<section class="panel"><div class="ph"><div class="grow"><h2>${title}</h2>${orig && orig !== title ? h`<div class="stat wrap">${orig}</div>` : ""}</div>${tag || ""}</div>${body}</section>`;
  const parts = (v) => { const i = v.indexOf(" ("); return i < 1 || !v.endsWith(")") ? [v, ""] : [v.slice(0, i), v.slice(i + 2, -1).replace(/\) \(/g, " · ").replace(/ \| /g, " · ")]; };
  const facts = (a, cls = "") => h`<dl class="facts ${cls}">${a.filter((x) => x && x[1] !== undefined && x[1] !== "" && x[1] !== null).map(([k, v, c]) => { const [m, s] = typeof v === "string" ? parts(v) : [v, ""], col = c || (/^BULL\b/.test(m) ? "up" : /^BEAR\b/.test(m) ? "down" : ""); return h`<div><dt>${k}</dt><dd class="${col}">${m}</dd>${s ? h`<dd class="sub">${s}</dd>` : ""}</div>`; })}</dl>`;
  const meter = (w, max) => h`<svg class="meter" viewBox="0 0 100 10" preserveAspectRatio="none" aria-hidden="true"><rect class="track" width="100" height="10" rx="2"/><rect class="barh" width="${((100 * w) / (max || 1)).toFixed(1)}" height="10" rx="2"/></svg>`;
  const no = (s) => parseFloat(String(s).replace(/,/g, "")) || 0;
  const gotCol = (rows) => { const n = [...new Set(rows.map((r) => r.gn).filter(Boolean))]; return n.length === 1 ? { foot: h`<p class="anote sub">Haath me: NAV ka %, ${n[0]}.</p>`, sub: () => "" } : { foot: n.length ? h`<p class="anote sub">Haath me: NAV ka %.</p>` : "", sub: (r) => (r.gn ? h`<div class="sub">${r.gn}</div>` : "") }; };

  const DRAW = {
    exit: (s) => { const g = gotCol(s.rows); return h`${table([["Stock", (r) => stock({ s: `${r.i}. ${r.s}` }, r.sub), "t"], ["Order", (r) => h`<span class="tag sell">${r.ord}</span>`], ["Kharida", (r) => r.from, "num"], ["Abhi", (r) => r.px, "num"], ["P&L", (r) => pl(r.pl), "num"], ["Haath me", (r) => (r.got ? h`<b class="b">${r.got}</b>${g.sub(r)}` : ""), "num"], ["Wajah", (r) => h`<span class="sub">${r.why}</span>`, "w"]], s.rows)}${g.foot}`; },
    delev: (s) => { const g = gotCol(s.rows); return h`${table([["Stock", (r) => h`${stock(r)} ${prod(r.b)}`, "t"], ["SELL", (r) => h`<b class="b">${r.w}</b>`, "num"], ["Daam", (r) => r.px, "num"], ["PnL", (r) => pl(r.pl), "num"], ["Haath me", (r) => (r.got ? h`<b class="b">${r.got}</b>${g.sub(r)}` : ""), "num"], ["Wajah", (r) => h`<span class="sub">${r.why}</span>`, "w"]], s.rows)}${g.foot}`; },
    conv: (s) => table([["Stock", (r) => stock(r), "t"], ["MTF", (r) => h`<b class="b">${r.w}</b>`, "num"], ["Kya karna hai: CNC banayein", (r) => r.how, "w"]], s.rows),
    trim: (s) => { const g = gotCol(s.rows); return h`${table([["Stock", (r) => stock(r, r.mtf ? `MTF ${r.mtf} first` : ""), "t"], ["Pehle", (r) => r.from, "num"], ["Baad me", (r) => h`<b class="b">${r.to}</b>`, "num"], ["Becho", (r) => h`~${r.w}`, "num"], ["Daam", (r) => r.px, "num"], ["P&L", (r) => pl(r.pl), "num"], ["Rank", (r) => `#${r.rk}`, "num"], ["Haath me", (r) => (r.got ? h`<b class="b">${r.got}</b>${g.sub(r)}` : ""), "num"]], s.rows)}${g.foot}`; },
    buy: (s) => h`${table([["Stock", (r) => stock({ s: `${r.i}. ${r.s}`, tag: r.el }, r.sec), "t"], ["Order", (r) => h`<b class="b">${r.w}</b><div class="sub">${r.b}</div>`, "num"], ["Cash lagega", (r) => h`${r.cash}<div class="sub">kharcha ${r.fee}</div>`, "num"], ["Daam", (r) => r.px, "num"], ["Rank", (r) => `#${r.rk}`, "num"], ["Score", (r) => r.sc, "num"], ["Vol", (r) => r.vol, "num"], ["FIP", (r) => r.fip, "num"], ["52WH", (r) => r.wh, "num"], ["12/6/3M", (r) => r.mom, "num"]], s.rows)}<p class="anote sub">Cash lagega: NAV ka %, order + 0.5% kharcha.</p>`,
    topup: (s) => h`${table([["Stock", (r) => stock(r), "t"], ["MTF BUY ORDER", (r) => h`<b class="b">${r.w}</b>`, "num"], ["Daam", (r) => r.px, "num"], ["Held PnL", (r) => pl(r.pl), "num"], ["Margin", (r) => (r.mg ? h`${r.mv}<div class="sub">${r.mg}</div>` : ""), "num"], ["Kharcha", (r) => (r.fee ? h`${r.fee}<div class="sub">pledge ${r.plg}</div>` : ""), "num"], ["Aapka cash", (r) => h`<b class="b">${r.cash}</b>`, "num"], ["Broker loan", (r) => (r.loan ? h`${r.loan}<div class="sub">${r.lp}</div>` : ""), "num"]], s.rows)}<p class="anote sub">Sab % NAV ke hain. ${s.rows[0].how.replace(/× \S+ ÷/, "× % ÷")}. Aapka cash = margin + 0.5% kharcha + ₹30 pledge.</p>`,
    etf: (s) => table([["ETF", (r) => stock(r), "t"], ["Order", (r) => h`<span class="tag ${/BUY|ADD/.test(r.act) ? "buy" : /SELL|EXIT|TRIM/.test(r.act) ? "sell" : ""}">${r.act}</span>`], ["Pehle", (r) => r.from, "num"], ["Baad me", (r) => h`<b class="b">${r.to}</b>`, "num"], ["Daam", (r) => r.px, "num"], ["Kitna", (r) => r.what, "w"], ["Wajah", (r) => h`<span class="sub">${r.why}</span>`, "w"]], s.rows),
    safe: (s) => table([["Stock", (r) => stock(r), "t"], ["Hissa", (r) => { const i = r.w.lastIndexOf(" = "); return i < 0 ? h`<b class="b">${r.w}</b>` : h`<b class="b">${r.w.slice(i + 3)}</b><div class="sub">${r.w.slice(0, i)}</div>`; }, "num"], ["P&L", (r) => pl(r.pl), "num"], ["Daam", (r) => r.px, "num"], ["Stop-loss se doori", (r) => r.buf, "num"]], s.rows),
    port: (s) => { const mx = Math.max(...s.rows.map((r) => no(r.w))); return table([["Stock", (r) => stock({ ...r, s: r.i ? `${r.i}. ${r.s}` : r.s }, r.sec), "t"], ["Hissa", (r) => h`<b class="b">${r.w}</b>${r.mix ? h`<div class="sub">${r.mix}</div>` : ""}`, "num"], [" ", (r) => meter(no(r.w), mx), "mt"], ["Daam", (r) => r.px, "num"]], s.rows); },
    basket: (s) => { const mx = Math.max(...s.rows.map((r) => no(r.w))); return table([["Stock", (r) => h`${stock(r)} <span class="tag">${r.b}</span>`, "t"], ["Order", (r) => h`<b class="b">${r.w}</b>`, "num"], [" ", (r) => meter(no(r.w), mx), "mt"], ["Daam", (r) => r.px, "num"]], s.rows); },
    tax: (s) => table([["Stock", (r) => h`${stock(r)} ${prod(r.b)}`, "t"], ["Loss", (r) => pl(r.pl), "num"], ["Held", (r) => r.held, "num"], ["Rank", (r) => `#${r.rk}`, "num"], ["Daam", (r) => r.px, "num"]], s.rows),
  };
  const section = (s) => box(s.title, s.orig, h`${s.kv.length ? facts(s.kv, "grid") : ""}${s.raw.length ? h`<div class="pb">${s.raw.map(([k, v]) => h`<div class="kv"><span>${k}</span><span class="r">${v}</span></div>`)}</div>` : ""}${s.rows.length ? DRAW[s.key](s) : ""}${notes(s.notes)}`, s.rows.length ? h`<span class="tag">${s.rows.length}</span>` : "");
  function system(b, known = {}) {
    const r = readMaster(b);
    return h`${known.top ? "" : facts([["Signal close", r.signal], ["Execution", r.exec], ["Haalat", r.mode]])}${r.facts.length ? h`<section class="panel">${facts(r.facts, "grid")}</section>` : ""}${r.safe ? h`<div class="note good"><div class="grow"><b>${r.safe}</b></div></div>` : ""}${r.secs.map(section)}${r.tail.length ? box("Dhyan rakhein", "", notes(r.tail)) : ""}`;
  }
  function ticket(b, nav) { // one client's orders in a box of their own
    const r = readNow(b), sum = (a) => a.reduce((x, o) => x + (o.amt || 0), 0), id = clientId(r.name), nm = id ? h`<a href="#/client/${id}">${r.name}</a>` : r.name;
    const rows = (a, buy) => table([["Stock", (o) => h`${stock(o)} ${prod(o.b)}${o.fl ? h` <span class="tag wait" title="NSE ki nigrani. Broker MTF na de ya zyada margin maange.">${o.fl}</span>` : ""}`, "t"], ["Qty", (o) => h`<b class="b">${qty(o.q)}</b>`, "num"], ...(buy ? [["Limit", (o) => lim(o.lim), "num"]] : []), [buy ? "Cash lagega" : "Paisa aayega", (o) => `~${money(o.amt)}`, "num"], ...(buy ? [["MTF margin", (o) => o.mg || "", "num"], ["Broker loan", (o) => (o.loan ? money(o.loan) : ""), "num"]] : []), ["Wajah", (o) => h`<span class="sub">${o.why}</span>`, "w"]], a, { Stock: "Kul", [buy ? "Cash lagega" : "Paisa aayega"]: `~${money(sum(a))}` });
    return h`<section class="panel tk" id="tk"><div class="ph"><h2 class="grow">${nm}</h2>${r.off ? h`<span class="tag">MTF off</span>` : ""}${r.run ? h`<span class="sub">run ${r.run}</span>` : ""}${r.now ? h`<span class="tag wait">nayi qty</span>` : ""}${nav || ""}</div>
      ${r.now ? h`<div class="pb sub">Alert ke baad is client ka paisa ya margin badla. Yahan abhi ke order dikh rahe hain.</div>` : ""}${r.nav === undefined ? "" : facts([["Net NAV", money(r.nav)], ["Bechne se", r.sells.length ? `~${money(sum(r.sells))}` : ""], ["Kharidne me", r.buys.length ? `~${money(sum(r.buys))}` : ""], ["Kharcha", r.fee === undefined ? "" : `~${money(r.fee)}`], ["Baad me cash", r.after === undefined ? "" : `~${money(r.after)}`], ["MTF loan", r.loan ? `~${money(r.loan)}` : ""]])}
      ${r.none ? h`<div class="empty"><b>Koi order nahi.</b></div>` : ""}${r.sells.length ? h`<div class="sh"><span class="tag sell">SELL</span><b>pehle bechein</b><span class="sub">${r.sells.length} order</span></div>${rows(r.sells, false)}` : ""}${r.buys.length ? h`<div class="sh"><span class="tag buy">BUY</span><b>phir kharidein</b><span class="sub">${r.buys.length} order · ${r.rule || ""}</span></div>${rows(r.buys, true)}` : ""}
      ${r.plain.length ? table([["Stock", (o) => h`<span class="tag ${o.side === "BUY" ? "buy" : "sell"}">${o.side}</span> ${stock(o)} ${prod(o.b)}`, "t"], ["Qty", (o) => h`<b class="b">${qty(o.q)}</b>`, "num"]], r.plain) : ""}${notes(r.notes)}</section>`;
  }
  function clientsView(g, sel) {
    const i = Math.max(0, g.clients.findIndex((r) => r.id === sel)), cur = g.clients[i], many = g.clients.length > 1;
    if (!cur) return h`<section class="panel empty"><b>Is alert me kisi client ka order nahi bana</b></section>`;
    const step = (d, icon, label) => { const x = g.clients[i + d]; return h`<button class="iconbtn sm" data-a="go" data-to="#/alerts/${x?.id || ""}" aria-label="${label}" ${x ? "" : h`disabled`}>${ic(icon)}</button>`; };
    const all = many ? g.clients.map((r) => ({ ...readNow(r.body), go: `#/alerts/${r.id}`, on: r.id === cur.id })) : [], sum = (a) => a.reduce((x, o) => x + (o.amt || 0), 0), tot = (f) => all.reduce((x, r) => x + (f(r) || 0), 0);
    return h`${many ? box("Sab clients", "Naam dabayein, uske order neeche khulenge", all[0].nav === undefined ? table([["Client", (r) => h`<b class="b">${r.name}</b>`, "t"], ["Order baaki", (r) => r.plain.length, "num"], ["Run", (r) => r.run, "num"]], all)
      : table([["Client", (r) => h`<b class="b">${r.name}</b>${r.off ? h` <span class="tag">MTF off</span>` : ""}`, "t"], ["Net NAV", (r) => money(r.nav), "num"], ["Bechna", (r) => (r.sells.length ? h`~${money(sum(r.sells))}<div class="sub">${r.sells.length} order</div>` : "–"), "num"], ["Kharidna", (r) => (r.buys.length ? h`~${money(sum(r.buys))}<div class="sub">${r.buys.length} order</div>` : "–"), "num"], ["Kharcha", (r) => `~${money(r.fee)}`, "num"], ["Baad me cash", (r) => `~${money(r.after)}`, "num"], ["MTF loan", (r) => (r.loan ? `~${money(r.loan)}` : ""), "num"]], all,
        { Client: `${all.length} clients`, "Net NAV": money(tot((r) => r.nav)), Bechna: tot((r) => sum(r.sells)) ? `~${money(tot((r) => sum(r.sells)))}` : "–", Kharidna: tot((r) => sum(r.buys)) ? `~${money(tot((r) => sum(r.buys)))}` : "–", Kharcha: `~${money(tot((r) => r.fee))}`, "Baad me cash": `~${money(tot((r) => r.after))}`, "MTF loan": `~${money(tot((r) => r.loan))}` }), h`<span class="tag">${all.length}</span>`) : ""}${ticket(cur.body, many ? h`<span class="sub">${i + 1} / ${g.clients.length}</span>${step(-1, "back", "Pichhla client")}${step(1, "next", "Agla client")}` : "")}`;
  }
  // the cash fund and the ledger, client by client: the model itself is 100% in shares
  function cashBox(g) {
    const a = g.clients.map((r) => ({ ...readNow(r.body), id: r.id })).filter((r) => r.nav > 0 && r.after !== undefined), f = (x, side) => x[side].filter((o) => o.b === "LIQ"), q = (o) => o.reduce((x, y) => x + Number(String(y.q).replace(/,/g, "")), 0), v = (o) => o.reduce((x, y) => x + (y.amt || 0), 0); if (!a.length || !a.some((r) => r.buys.length)) return "";
    return box("Clients me LIQUIDBEES aur ledger cash", "", h`${notes(["System ka portfolio 100% stocks me hai (Cash/Liq 0%). Client ke account me 3% cash ledger me rakha jata hai, taaki daam upar khule tab bhi order lag jaye. Poore share lene ke baad isse 1% se zyada (aur kam se kam ₹5,000) bache tabhi LIQUIDBEES ka order banta hai. Isliye kuch clients me hai, kuch me nahi."])}${table([["Client", (r) => { const id = clientId(r.name); return h`<b class="b">${id ? h`<a href="#/client/${id}/ord">${r.name}</a>` : r.name}</b>`; }, "t"], ["LIQUIDBEES", (r) => { const b = f(r, "buys"), s = f(r, "sells"); return b.length ? h`<b class="b">${q(b).toLocaleString("en-IN")} qty</b><div class="sub">~${money(v(b))}</div>` : s.length ? h`${q(s).toLocaleString("en-IN")} qty<div class="sub">bechna hai</div>` : "–"; }, "num"], ["Ledger me bachega", (r) => h`~${money(r.after)}<div class="sub">${((100 * r.after) / r.nav).toFixed(1)}%</div>`, "num"]], a, { Client: `${a.length} clients`, LIQUIDBEES: `${a.reduce((x, r) => x + q(f(r, "buys")), 0).toLocaleString("en-IN")} qty`, "Ledger me bachega": `~${money(a.reduce((x, r) => x + r.after, 0))}` })}`, h`<span class="tag">${a.filter((r) => f(r, "buys").length).length} / ${a.length}</span>`);
  }
  function daily(b) {
    const r = readDaily(b);
    return h`<section class="panel">${facts([["Clients", r.n], ["Kul value", money(r.nav)], ["Aaj", sg(r.d)], ["Kul P&L", sg(r.all)]])}${r.rows.length ? table([["Client", (x) => h`<b class="b">${x.s}</b>${x.wait ? h` <span class="tag wait">${x.wait}</span>` : ""}`, "t"], ["Value", (x) => money(x.nav), "num"], ["Aaj", (x) => sg(x.d), "num"], ["Kul", (x) => sg(x.all), "num"]], r.rows) : ""}${notes(r.notes)}</section>`;
  }
  function plain(b, skipFirst) { // system messages and the bot's answers: label and value side by side, orders as a table, the rest as text
    const kv = [], ords = [], rest = [];
    for (const l of lines(b).slice(skipFirst ? 1 : 0)) { const t = txt(l), m = /^(BUY|SELL) (\S+) (CNC|MTF|ETF|LIQ) — (\S+) qty(?: ≤ (₹[\d,.]+))? \(~(-?₹[\d,]+)(?:, margin (.+))?\)$/.exec(t), k = /^([^:.]{3,34}): (.+)$/.exec(t);
      if (m) ords.push({ side: m[1], s: m[2], b: m[3], q: m[4], lim: m[5], amt: rs(m[6]), mg: m[7] }); else if (skipFirst && k) kv.push([k[1], k[2]]); else rest.push(rich(l)); }
    const top = ords.length ? rest.slice(0, 2) : rest, end = ords.length ? rest.slice(2) : [];
    return h`${kv.length ? h`<div class="pb">${kv.map(([k, v]) => h`<div class="kv"><span>${k}</span><b class="b">${v}</b></div>`)}</div>` : ""}${notes(top)}${ords.length ? table([["Order", (o) => h`<span class="tag ${o.side === "BUY" ? "buy" : "sell"}">${o.side}</span> ${stock(o)} ${prod(o.b)}`, "t"], ["Qty", (o) => h`<b class="b">${qty(o.q)}</b>`, "num"], ["Limit", (o) => lim(o.lim), "num"], ["Paisa", (o) => `~${money(o.amt)}`, "num"], ["MTF margin", (o) => o.mg || "", "num"]], ords) : ""}${notes(end)}`;
  }

  const find = (gs, id) => { const g = gs.find((x) => x.ids.includes(id)); return g ? { g, tab: g.master?.id === id ? "sys" : "", sel: id } : null; }; // any message's number opens its report
  // pick: undefined = open on tap; true / false = the list is being ticked for deleting
  const listRow = (g, on, pick) => h`<button ${pick === undefined ? h`data-a="go" data-to="#/alerts/${g.clients[0]?.id || g.id}"` : h`data-a="alPick" data-id="${g.id}" role="checkbox" aria-checked="${String(pick)}"`} ${on ? h`aria-current="true"` : ""}>${pick === undefined ? "" : h`<i class="ck">${pick ? ic("check") : ""}</i>`}<b>${g.title}</b><span class="sub">${when(g.at)}</span><span class="row tags">${g.kind === "run" ? h`<span class="tag ${g.live ? "buy" : "wait"}">${g.live ? "LIVE" : "PREVIEW"}</span>` : ""}${g.bad ? h`<span class="tag sell">Dekhein</span>` : ""}${g.kind === "run" || g.kind === "remind" ? h`<span class="sub">${g.n ? `${g.n} client${g.orders === null || g.orders === undefined ? "" : ` · ${g.orders} order`}` : "client order nahi"}</span>` : g.sub ? h`<span class="sub">${g.sub}</span>` : ""}</span></button>`;
  function page(g, tab, sel) {
    const m = g.master ? readMaster(g.master.body) : null, hd = g.sum, c0 = g.kind === "run" && g.clients[0] ? readClient(g.clients[0].body) : null, sys = !!g.master && (tab === "sys" || !g.clients.length), exec = m?.exec || hd?.exec || c0?.exec;
    const cs = g.kind === "run" ? g.clients.map((r) => readNow(r.body)) : [], fresh = cs.some((r) => r.now); // the sums follow the orders as they stand now
    const top = h`<section class="panel"><div class="ph at"><div class="grow"><h2>${g.title}</h2><div class="stat wrap">${g.orig}</div></div>${g.kind === "run" ? h`<span class="tag ${g.live ? "buy" : "wait"}">${m?.mode || (hd ? hd.mode : "")}</span>` : ""}</div>
      ${facts([["Signal close", m?.signal || c0?.alert], ["Execution", exec], ["Haalat", hd && !g.live ? tidy(hd.mode) : ""], ["Clients", hd ? String(hd.n) : ""], ["Orders", fresh ? String(cs.reduce((a, r) => a + r.sells.length + r.buys.length, 0)) : hd ? String(hd.orders) : ""], ["Kul Net NAV", fresh ? `~${money(cs.reduce((a, r) => a + (r.nav || 0), 0))}` : hd ? `~${money(hd.nav)}` : ""], ["Alert aaya", when(g.at)], ["Bheja gaya", [g.tg ? "Telegram" : "", g.mail ? "email" : ""].filter(Boolean).join(", ") || "sirf website"]])}
      ${hd ? notes(hd.notes) : ""}${g.master && g.clients.length ? h`<div class="of"><div class="seg" role="group"><button data-a="go" data-to="#/alerts/${g.clients[0].id}" aria-pressed="${String(!sys)}">Client ke orders (${g.clients.length})</button><button data-a="go" data-to="#/alerts/${g.master.id}" aria-pressed="${String(sys)}">System ka poora alert</button></div>${g.open ? h`<a class="btn sm" href="#/orders/todo">Orders confirm karo</a>` : ""}</div>` : ""}</section>`;
    const body = g.kind === "run" ? (sys ? h`${g.clients.length ? cashBox(g) : ""}${system(g.master.body, { top: true })}` : clientsView(g, sel)) : g.kind === "remind" ? h`${g.msg ? h`<section class="panel">${notes(lines(g.msg.body).slice(1).map(rich))}</section>` : ""}${g.clients.length ? clientsView(g, sel) : ""}` : g.kind === "daily" ? daily(g.msg.body) : /TAX-LOSS HARVEST/.test(g.orig) ? system(g.msg.body) : h`<section class="panel">${plain(g.msg.body, true)}</section>`;
    return h`<div class="stack">${top}${body}</div>`;
  }
  const message = (b) => (kindOf(b) === "client" ? ticket(b) : h`<div class="panel flat">${plain(b, false)}</div>`);
  return { groups, find, page, listRow, message, kindOf, readClient, readMaster, readDaily, readHead };
};
