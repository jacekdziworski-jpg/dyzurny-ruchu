"use strict";
const S = window.Store, L = window.Logic, LIB = window.STATIONS, TYPES = window.TYPES, LATE = 60000;
const DRIVERS = false; // rola maszynisty jest na razie wyłączona; true przywraca ją w całej aplikacji
const $ = s => document.querySelector(s);
const esc = v => String(v ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const id = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const mem = { get(k) { try { return JSON.parse(sessionStorage.getItem(k) || localStorage.getItem(k)); } catch (e) { return null; } },
  set(k, v) { for (const s of [sessionStorage, localStorage]) try { v ? s.setItem(k, JSON.stringify(v)) : s.removeItem(k); } catch (e) {} } };
const dev = id();

let ev = null, code = "", me = null, screen = "start", online = true, events = null, stopEv = null, stopEvs = null, stopPres = null, roster = null, stopRos = null;
const ui = { code: "", tab: "layout" }; // wartości pól formularzy, przeżywają odświeżenie ekranu

const stName = s => LIB[s] ? LIB[s].name : s;
const trName = t => "tor " + t[0] + (t[2] ? ", " + t[2] : "");
// komunikat, gdy na stacji nie ma miejsca na pociąg "skip"; pusty, gdy miejsce jest
const full = (st, coming, skip) => {
  const n = (LIB[st] || { tracks: [] }).tracks.length, u = n ? L.using(ev.trains, st, coming, skip) : [];
  return n && u.length >= n ? `${stName(st)}: brak wolnego toru (${u.map(t => t.no + (t.at && t.at.st === st ? " stoi" : t.leg && t.leg.to === st ? " w drodze" : " ma już zgodę")).join(", ")}).` : "";
};
const IDLE = 600000; // po tylu ms bez znaku od telefonu pusta stacja działa jak szlak
const claim = st => { const c = ev.presence && ev.presence["st_" + st]; return c && c.name && !c.off ? c : null; };
// staffed = ktoś wziął tę stację; open = stacja jest w układzie (ma dyżurnego albo są z nią związane pociągi)
const staffed = st => { const c = claim(st); return !!c && (S.now() - c.t < IDLE || L.bound(ev.trains, st)); };
const open = st => staffed(st) || L.bound(ev.trains, st);
const routes = st => L.routes(ev.lines, st, open);
const viaTxt = v => v && v.length ? "przez " + v.map(stName).join(", ") : "";
const lineBusy = (path, lt, skip) => {
  const u = L.busy(ev.trains, path, lt, skip);
  return u.length ? `Szlak ${stName(path[0])} – ${stName(path[path.length - 1])} jest zajęty (${u.map(x => x.t.no + (x.go ? " w drodze" : " ma już zgodę")).join(", ")}).` : "";
};
// trasa ominęła stację, która w międzyczasie dostała dyżurnego
const oldWay = c => { const v = L.path(c).slice(1, -1).find(open); return v ? `${stName(v)} ma już dyżurnego. Trzeba zapytać od nowa.` : ""; };
const noWay = (c, skip) => oldWay(c) || lineBusy(L.path(c), c.lt, skip) || full(c.to, true, skip); // dlaczego nie można dać drogi
const taken = (st, tr, skip) => { const o = tr && L.onTrack(ev.trains, st, tr, skip); return o ? `Tor ${tr} jest zajęty przez pociąg ${o.no}. Wybierz inny tor.` : ""; };
const trains = () => Object.entries((ev && ev.trains) || {}).map(([k, t]) => ({ ...t, id: k })).sort((a, b) => a.no.localeCompare(b.no, "pl", { numeric: true }));
// pełna nazwa pociągu: numer, typ, lokomotywa, np. "10001 IC EU07"; starsze pociągi mogą nie mieć typu ani lokomotywy
const nm = t => [t.no, t.typ, t.loc].filter(Boolean).join(" ");
const typName = t => (TYPES.find(x => x[0] === t.typ) || [])[1] || "";
const about = t => [typName(t), t.note].filter(Boolean).join(", ");
const locos = () => (ev && ev.locos ? Object.values(ev.locos) : window.LOCOS);
const late = t => t && S.now() - t > LATE;
const ago = t => { const s = Math.max(0, Math.round((S.now() - t) / 1000)); return s < 60 ? s + " s" : Math.floor(s / 60) + " min"; };

function toast(m) { const e = $("#toast"); e.textContent = m; e.classList.add("on"); clearTimeout(toast.t); toast.t = setTimeout(() => e.classList.remove("on"), 3500); }
/* ---------- dźwięki ---------- */
// nagrania są w dzwieki.json (źródła i licencje: DZWIEKI.md); poniższe nuty to zapas, gdy nagranie się nie wczyta
// nuta: [częstotliwość, początek, długość, kształt fali, głośność, częstotliwość końcowa]
const horn = (t, d) => [[370, t, d, "sawtooth", .12], [466, t, d, "sawtooth", .1], [554, t, d, "sawtooth", .1]];
const SND = {
  ask: ["Pytanie o drogę", [0, .12, .24, .36, .75, .87, .99, 1.11].map((t, i) => [i % 2 ? 1100 : 880, t, .11, "triangle", .5])],
  yes: ["Droga wolna", [[523, 0, .16, "triangle", .5], [659, .15, .16, "triangle", .5], [784, .3, .4, "triangle", .5]]],
  no: ["Odmowa", [[440, 0, .3, "square", .16, 415], [330, .34, .6, "square", .16, 294]]],
  cancel: ["Wycofanie pytania", [[784, 0, .15, "sine", .4], [523, .16, .3, "sine", .4]]],
  depart: ["Odjazd", [...horn(0, .3), ...horn(.42, .9)]],
  ack: ["Potwierdzenie odjazdu", [[988, 0, .09, "sine", .45], [1319, .11, .25, "sine", .45]]],
  arrive: ["Przyjazd", [[659, 0, .5, "sine", .5], [523, .35, .5, "sine", .5], [587, .7, .5, "sine", .5], [784, 1.05, .8, "sine", .5]]],
  ready: ["Pociąg gotowy", [[587, 0, .14, "triangle", .5], [587, .2, .14, "triangle", .5], [880, .4, .35, "triangle", .5]]],
  finish: ["Koniec biegu", [[784, 0, .2, "sine", .45], [659, .2, .2, "sine", .45], [523, .4, .5, "sine", .45]]],
  late: ["Brak odpowiedzi", [0, .25, .5].map(t => [880, t, .2, "square", .3])]
};
const rec = {}; let heard; // heard = ostatnio puszczone nagranie
(async () => {
  try {
    const files = await (await fetch("dzwieki.json")).json(), dec = new OfflineAudioContext(1, 1, 44100);
    for (const k in files) if (SND[k]) try { rec[k] = await dec.decodeAudioData(Uint8Array.from(atob(files[k]), c => c.charCodeAt(0)).buffer); } catch (e) {}
  } catch (e) {}
})();
let ac, busyTo = 0, vol = mem.get("dyzurny-vol") || "2";
function unlock() { try { ac = ac || new AudioContext(); if (ac.state === "suspended") ac.resume(); } catch (e) {} }
function play(name) {
  try { navigator.vibrate && navigator.vibrate(200); } catch (e) {}
  if (vol === "0") return;
  try {
    unlock(); const t0 = Math.max(ac.currentTime + .02, busyTo), k = vol === "1" ? .3 : 1; let end = t0;
    if (t0 - ac.currentTime > 4) return; // nie układaj długiej kolejki dźwięków
    if (rec[name]) {
      const o = ac.createBufferSource(), a = ac.createGain(); o.buffer = rec[name]; a.gain.value = k; heard = o;
      o.connect(a).connect(ac.destination); o.start(t0); busyTo = t0 + Math.max(.6, rec[name].duration - .5); return; // cichy koniec może się nałożyć na następny dźwięk
    }
    for (const [f, at, d, type, g, f2] of SND[name][1]) {
      const o = ac.createOscillator(), a = ac.createGain(), t = t0 + at;
      o.type = type; o.frequency.setValueAtTime(f, t); if (f2) o.frequency.linearRampToValueAtTime(f2, t + d);
      a.gain.setValueAtTime(.0001, t); a.gain.linearRampToValueAtTime(g * k, t + .015); a.gain.setValueAtTime(g * k, t + d * .6); a.gain.exponentialRampToValueAtTime(.0001, t + d);
      o.connect(a).connect(ac.destination); o.start(t); o.stop(t + d + .02); end = Math.max(end, t + d);
    }
    busyTo = end + .15;
  } catch (e) {}
}
document.addEventListener("pointerdown", unlock);
const soundBox = () => `<section class="full"><h2>Dźwięki</h2><div class="row"><label>Głośność na tym urządzeniu <select data-act2="vol">${[["2", "głośno"], ["1", "cicho"], ["0", "wyłączone"]].map(o => `<option value="${o[0]}" ${o[0] === vol ? "selected" : ""}>${o[1]}</option>`).join("")}</select></label></div><p></p><p class="muted">Naciśnij, aby posłuchać:</p><div class="row">${Object.keys(SND).map(k => btn("play", SND[k][0], "", { id: k })).join("")}</div><p class="muted"><a href="https://github.com/jacekdziworski-jpg/dyzurny-ruchu/blob/main/DZWIEKI.md" target="_blank" rel="noopener">Autorzy nagrań</a></p></section>`;
let lock; async function awake() { try { if (!lock || lock.released) lock = await navigator.wakeLock.request("screen"); } catch (e) {} }

/* ---------- pola formularzy ---------- */
const inp = (k, a = "") => `<input data-f="${k}" value="${esc(ui[k])}" ${a}>`;
const sel = (k, opts, a = "") => { if (!opts.some(o => o[0] === String(ui[k] ?? ""))) ui[k] = opts.length ? opts[0][0] : ""; return `<select data-f="${k}" ${a}>${opts.map(o => `<option value="${esc(o[0])}" ${o[0] === String(ui[k]) ? "selected" : ""}>${esc(o[1])}</option>`).join("")}</select>`; };
const btn = (act, txt, cls = "", d = {}) => `<button type="button" class="${cls}" data-act="${act}" ${Object.entries(d).map(([k, v]) => `data-${k}="${esc(v)}"`).join(" ")}>${esc(txt)}</button>`;

/* ---------- rysunki ---------- */
function stationSvg(st) {
  const tr = (LIB[st] || { tracks: [] }).tracks, nar = innerWidth < 600, W = nar ? 440 : 700, lx = nar ? W / 2 - 62 : W / 2 - 129, bx = nar ? W / 2 + 38 : W / 2 + 20, gap = 46, H = tr.length * gap + 24;
  const mi = Math.max(0, tr.findIndex(t => t[1] === "main")), y = i => 34 + i * gap;
  const deep = Math.max(1, mi, tr.length - 1 - mi), q = Math.min(nar ? 26 : 45, (lx - 105) / deep); // przy wielu torach stromiej, żeby każdy sięgał opisu
  const occ = {}; trains().forEach(t => { if (t.at && t.at.st === st) (occ[t.at.tr] = occ[t.at.tr] || []).push(nm(t)); });
  let s = "", tags = "";
  tr.forEach(([n, k, note], i) => {
    const d = Math.abs(i - mi), x0 = 40 + d * q, x1 = W - 40 - d * q, from = i < mi ? i + 1 : i - 1, o = occ[n], c = o ? "#ff7a5c" : "#d9e4df";
    const join = Math.max(x0 - 6, d > 1 ? x0 + 34 - q : 0);
    const p = k === "main" ? `M10 ${y(i)}H${W - 10}` : `M${join} ${y(from)}L${x0 + 30} ${y(i)}H${k === "dead" ? x1 - (nar ? 35 : 60) : x1 - 30}` + (k === "dead" ? `m0 -9v18` : `L${W - join} ${y(from)}`);
    s += `<path d="${p}" fill="none" stroke="${c}" stroke-width="5" stroke-linejoin="round"/>`;
    s += `<rect x="${lx - 31}" y="${y(i) - 14}" width="62" height="28" rx="4" fill="#1d2b28"/><text x="${lx}" y="${y(i) + 6}" fill="#d9e4df" font-size="17" text-anchor="middle">tor ${esc(n)}</text>`;
    if (o) { const label = o.join(", "), l0 = lx + 38, fs = Math.min(20, (W - 12 - l0 - 20) / (label.length * .62)), w = Math.max(80, label.length * fs * .62 + 20), cx = Math.max(bx, l0 + w / 2); tags += `<rect x="${cx - w / 2}" y="${y(i) - 16}" width="${w}" height="32" rx="5" fill="#ff7a5c"/><text x="${cx}" y="${y(i) + 7}" text-anchor="middle" font-size="${fs}" font-weight="700" fill="#1d1210">${esc(label)}</text>`; }
    else if (note) { const w = note.length * 7.5 + 12; s += `<rect x="${bx - w / 2}" y="${y(i) - 11}" width="${w}" height="22" fill="#1d2b28"/><text x="${bx}" y="${y(i) + 5}" text-anchor="middle" font-size="14" fill="#9db3ab">${esc(note)}</text>`; }
  });
  return `<div class="plan"><svg viewBox="0 0 ${W} ${H + 12}" role="img" aria-label="Schemat: ${esc(stName(st))}">${s}${tags}</svg></div>`;
}
// położenie stacji na podglądzie układu: [kolumna, wiersz]
function netPos() {
  const st = Object.keys(ev.stations || {}), ln = Object.values(ev.lines || {}).filter(l => ev.stations[l.a] && ev.stations[l.b]);
  const bfs = r => { const d = { [r]: 0 }, q = [r]; let far = r; while (q.length) { const c = q.shift(); far = c; L.neighbours(ln, c).forEach(n => { if (!(n.st in d)) { d[n.st] = d[c] + 1; q.push(n.st); } }); } return { d, far }; };
  const pos = {}, left = new Set(st); let row0 = 0;
  while (left.size) {
    const r = bfs(bfs([...left][0]).far).d, col = {};
    Object.keys(r).sort((a, b) => r[a] - r[b]).forEach(k => { const c = r[k]; col[c] = col[c] || 0; pos[k] = [c, row0 + col[c]++]; left.delete(k); });
    row0 += Math.max(...Object.values(col));
  }
  return { st, ln, pos };
}
// pociągi na torze szlakowym: go = w drodze (inaczej zgoda, jeszcze przed odjazdem), fwd = jadą w stronę końca trasy path
const onTrackLine = (path, lt) => L.busy(ev.trains, path, lt).map(x => ({ no: x.t.no, nm: nm(x.t), go: x.go, fwd: x.fwd }));
const GO = "#ff7a5c", CLR = "#ffd27a"; // w drodze, zgoda
// tabliczka z numerem pociągu i strzałką obróconą o "deg" stopni (0 = w prawo)
function tag(x, y, o, deg, txt = o.no) {
  const w = txt.length * 11.5 + 44, back = Math.abs(deg) > 90, ax = back ? x - w / 2 + 18 : x + w / 2 - 18, c = o.go ? GO : CLR;
  return `<g data-line="${esc(o.no)}"><rect x="${x - w / 2}" y="${y - 15}" width="${w}" height="30" rx="5" fill="${c}"/><text x="${x + (back ? 12 : -12)}" y="${y + 7}" text-anchor="middle" font-size="19" font-weight="700" fill="#1d1210">${esc(txt)}</text><path d="M-9 -8L9 0L-9 8Z" transform="translate(${ax} ${y}) rotate(${deg})" fill="#1d1210"/></g>`;
}
// szlaki dochodzące do stacji: sąsiad po tej samej stronie co na podglądzie układu
function linesSvg(st) {
  const { pos } = netPos(), nb = routes(st).filter(n => pos[n.st]); if (!nb.length || !pos[st]) return "";
  const nar = innerWidth < 600, W = nar ? 440 : 700, side = [[], []], gap = 62;
  nb.forEach(n => { const d = pos[n.st][0] - pos[st][0], k = d < 0 ? 0 : d > 0 ? 1 : side[0].length > side[1].length ? 1 : 0; for (let lt = 1; lt <= n.n; lt++) side[k].push({ ...n, lt }); });
  const one = nar || !side[0].length || !side[1].length, half = one ? W : W / 2; let s = "";
  const row = (n, k, x0, i) => {
    const x1 = x0 + half - 10, y = 44 + i * gap, a = x0 + 10, oc = onTrackLine([st, ...n.via, n.st], n.lt), mid = [n.n > 1 ? "tor " + n.lt : "", viaTxt(n.via)].filter(Boolean).join(", "), c = oc.length ? (oc.some(o => o.go) ? GO : CLR) : "#d9e4df", names = [stName(n.st), stName(st)]; if (k) names.reverse();
    s += `<text x="${a}" y="${y - 17}" fill="#d9e4df" font-size="15">${esc(names[0])}</text><text x="${x1}" y="${y - 17}" fill="#d9e4df" font-size="15" text-anchor="end">${esc(names[1])}</text>` + (mid ? `<text x="${(a + x1) / 2}" y="${y - 19}" fill="#9db3ab" font-size="13" text-anchor="middle">${esc(mid)}</text>` : "");
    s += `<path d="M${a} ${y}H${x1}M${a} ${y - 8}v16M${x1} ${y - 8}v16" stroke="${c}" stroke-width="5" fill="none"${oc.length && !oc.some(o => o.go) ? ' stroke-dasharray="12 7"' : ""}/>`;
    oc.forEach((o, q) => { s += tag((a + x1) / 2 + (q - (oc.length - 1) / 2) * 115, y, o, o.fwd === !!k ? 0 : 180, oc.length > 1 ? o.no : o.nm); });
  };
  side[0].forEach((n, i) => row(n, 0, 0, i)); side[1].forEach((n, i) => row(n, 1, one ? 0 : half, one ? side[0].length + i : i));
  const H = (one ? side[0].length + side[1].length : Math.max(side[0].length, side[1].length)) * gap + 10;
  return `<h2 style="margin-top:14px">Szlaki</h2><div class="plan"><svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Szlaki stacji ${esc(stName(st))}">${s}</svg></div><p class="muted">Czerwony: pociąg w drodze. Żółty: jest zgoda, pociąg jeszcze nie odjechał. Strzałka pokazuje kierunek jazdy.</p>`;
}
function netSvg() {
  const { st, ln, pos } = netPos(); if (!st.length) return "";
  const X = k => 90 + pos[k][0] * 290, Y = k => 40 + pos[k][1] * 120, W = Math.max(...st.map(X)) + 90, H = Math.max(...st.map(Y)) + 40; let l = "", tg = "";
  ln.forEach(e => { for (let lt = 1; lt <= (e.n || 1); lt++) {
    const o = e.n > 1 ? (lt === 1 ? -8 : 8) : 0, oc = onTrackLine([e.a, e.b], lt), x1 = X(e.a), y1 = Y(e.a) + o, x2 = X(e.b), y2 = Y(e.b) + o;
    l += `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${oc.length ? (oc.some(q => q.go) ? "#d9482b" : "#d99a1c") : "#14304f"}" stroke-width="${oc.length ? 6 : 3}"/>`;
    oc.forEach(q => { const g = q.fwd ? 1 : -1; tg += tag((x1 + x2) / 2, (y1 + y2) / 2 + (e.n > 1 ? o : 0), q, Math.round(Math.atan2((y2 - y1) * g, (x2 - x1) * g) * 180 / Math.PI)); });
  } });
  const n = st.map(k => `<rect x="${X(k) - 72}" y="${Y(k) - 20}" width="144" height="40" rx="6" ${open(k) ? 'fill="#14304f"' : 'fill="#fff" stroke="#8a97a3" stroke-width="2" stroke-dasharray="6 5"'}/><text x="${X(k)}" y="${Y(k) + 6}" fill="${open(k) ? "#fff" : "#526170"}" text-anchor="middle" font-size="15">${esc(stName(k).slice(0, 18))}</text>`).join("");
  return `<div class="net"><svg width="${W}" style="min-width:${Math.min(W, 640)}px" viewBox="0 0 ${W} ${H}" role="img" aria-label="Podgląd układu stacji">${l}${n}${tg}</svg></div>`;
}

/* ---------- ekrany ---------- */
function head(t, sub, back) { return `<header><h1>${esc(t)}${sub ? `<small>${esc(sub)}</small>` : ""}</h1>${back ? btn(back, back === "leave" ? "Wyjdź" : "Wróć") : ""}</header>` + strips(); }
function strips() {
  let s = "";
  if (!online) s += `<div class="strip bad">Brak połączenia. Zmiany nie docierają do innych stacji.</div>`;
  if (S.demo) s += `<div class="strip">Tryb demo: dane zostają na tym urządzeniu. Kod imprezy: DEMO</div>`;
  const m = /DyzurnyApp\/(\d+)/.exec(navigator.userAgent);
  if (m && +m[1] < window.APK_LATEST) s += `<div class="strip">Jest nowa wersja aplikacji. <a href="${esc(window.APK_URL)}" target="_blank" rel="noopener">Pobierz</a></div>`;
  return s;
}
const V = {
  start: () => head("Dyżurny ruchu") + `<main class="narrow"><section><h2>Dołącz do imprezy</h2><label>Kod imprezy ${inp("code", 'autocapitalize="characters" autocomplete="off" maxlength="12"')}</label><p></p>${btn("join", "Dalej", "pri")}</section><section>${btn("admin", "Panel administratora", "link")}</section></main>`,
  who: () => {
    const p = Object.entries(ev.people || {}).filter(x => DRIVERS || x[1].role === "disp").sort((a, b) => a[1].name.localeCompare(b[1].name, "pl"));
    return head(ev.meta.name, "Kim jesteś?", "home") + `<main><section>${p.length ? `<div class="people">${p.map(([k, x]) => `<button type="button" data-act="pick" data-id="${esc(k)}">${esc(x.name)}<small>${x.role === "disp" ? esc("Dyżurny: " + stName(x.st)) : "Maszynista"}</small></button>`).join("")}</div>` : `<div class="empty">Administrator nie dodał jeszcze ${DRIVERS ? "uczestników" : "dyżurnych"}.</div>`}</section>
    <section>${DRIVERS ? `<h2>Nie ma cię na liście?</h2><div class="row"><label>Imię ${inp("guest", 'maxlength="40"')}</label>${btn("guest", "Wejdź jako maszynista")}</div>` : `<p class="muted">Nie ma cię na liście? Poproś administratora, żeby przydzielił ci stację.</p>`}</section></main>`;
  },
  disp: () => {
    const st = me.st, all = trains(), nb = routes(st), tr = (LIB[st] || { tracks: [] }).tracks;
    const ask = all.filter(t => t.clr && t.clr.to === st && t.clr.s === "asked"), inc = all.filter(t => t.leg && t.leg.to === st),
      soon = all.filter(t => t.clr && t.clr.to === st && t.clr.s === "granted"), here = all.filter(t => t.at && t.at.st === st), out = all.filter(t => t.leg && t.leg.from === st);
    const num = t => `<div class="top"><span><span class="num">${esc(nm(t))}</span> ${esc(about(t))}</span><span class="muted">${esc(t.driver)}</span></div>`;
    const lt = (a, b, n) => (nb.find(x => x.st === (a === st ? b : a)) || {}).n > 1 ? `, tor szlakowy ${n}` : "";
    const onward = t => {
      const c = t.clr;
      if (!nb.length) return `<p class="muted">${L.neighbours(ev.lines, st).length ? "Na żadnej sąsiedniej stacji nie ma dyżurnego." : "Ta stacja nie ma jeszcze szlaków."}</p>`;
      if (!c || c.s === "refused") {
        const kt = "to_" + t.id, kl = "lt_" + t.id, opts = nb.filter(n => !(t.leg && t.leg.from === n.st && nb.length > 1)).map(n => [n.st, stName(n.st) + (n.via.length ? ` (${viaTxt(n.via)})` : "")]);
        const s = sel(kt, opts), n = nb.find(x => x.st === ui[kt]), two = n && n.n > 1, ls = two ? sel(kl, [["1", "1"], ["2", "2"]]) : "";
        const busy = n && !staffed(n.st) ? `${stName(n.st)}: nie ma dyżurnego, a na stacji czekają pociągi.` : n ? lineBusy([st, ...n.via, n.st], two ? +ui[kl] : 1, t.id) : "";
        return (c ? `<p class="warn">${esc(stName(c.to))}: odmowa.</p>` : "") + `<div class="row"><label>Kierunek ${s}</label>${two ? `<label>Tor szlakowy ${ls}</label>` : ""}</div><label class="check"><input type="checkbox" data-f="ps_${t.id}" ${ui["ps_" + t.id] ? "checked" : ""}> Przelot bez zatrzymania</label>${busy ? `<p class="warn">${esc(busy)}${n && staffed(n.st) ? " Zapytasz o drogę, gdy się zwolni." : ""}</p>` : `<div class="row">${btn("ask", "Zapytaj o drogę", "pri", { id: t.id })}</div>`}`;
      }
      if (c.s === "asked") return `<p>Czekam na zgodę: <b>${esc(stName(c.to))}</b> (${ago(c.t)})</p><div class="row">${btn("cancel", "Wycofaj pytanie", "", { id: t.id })}</div>`;
      return `<p class="ok">${esc(stName(c.to))}: droga wolna${lt(st, c.to, c.lt)}.</p>${oldWay(c) ? `<p class="warn">${esc(oldWay(c))} Naciśnij „Rezygnuję”.</p>` : ""}<div class="row">${btn("depart", t.leg ? "Przejechał, zgłoś odjazd" : "Zgłoś odjazd", "go", { id: t.id })}${btn("cancel", "Rezygnuję", "", { id: t.id })}</div>`;
    };
    const cls = t => { const c = t.clr; return c && c.from === st && c.s === "asked" ? (late(c.t) ? "late" : "wait") : ""; };
    const occ = n => all.find(t => t.at && t.at.st === st && t.at.tr === n);
    const freeFirst = tr.map(t => [t[0], trName(t) + (occ(t[0]) ? ` (zajęty: ${occ(t[0]).no})` : "")]);
    const preset = t => { const k = "tr_" + t.id; if (!ui[k]) { const f = tr.find(([n]) => !occ(n)); if (f) ui[k] = f[0]; } return sel(k, freeFirst); };
    return head(stName(st), "Dyżurny: " + me.name, "leave") + `<main class="desk">
    <section class="full">${stationSvg(st)}${LIB[st] && LIB[st].example ? `<p class="muted">Układ torów jest przykładowy.</p>` : ""}${here.some(t => !t.at.tr) ? `<p class="warn">Bez wybranego toru: ${esc(here.filter(t => !t.at.tr).map(t => t.no).join(", "))}. Wybierz tor na karcie pociągu.</p>` : ""}${linesSvg(st)}</section>
    <section><h2>Do ciebie</h2><div class="list">
    ${ask.map(t => `<div class="train ${late(t.clr.t) ? "late" : "wait"}">${num(t)}<p><b>${esc(stName(t.clr.from))}</b> pyta o ${t.clr.pass ? "<b>przelot</b>" : "drogę"}${lt(t.clr.from, st, t.clr.lt)} (${ago(t.clr.t)})</p>${noWay(t.clr, t.id) ? `<p class="warn">${esc(noWay(t.clr, t.id))} Nie możesz teraz dać drogi.</p>` : ""}<div class="row">${noWay(t.clr, t.id) ? "" : btn("yes", "Droga wolna", "go", { id: t.id })}${btn("no", "Odmawiam", "no", { id: t.id })}</div></div>`).join("")}
    ${inc.map(t => `<div class="train ${!t.leg.ack ? (late(t.leg.t) ? "late" : "wait") : cls(t)}">${num(t)}<p>Jedzie z: <b>${esc(stName(t.leg.from))}</b>${lt(t.leg.from, st, t.leg.lt)}${t.leg.pass ? ", <b>przelot</b>" : ""} (${ago(t.leg.t)})</p>${!t.leg.ack ? `<div class="row">${btn("ack", "Potwierdzam odjazd", "go", { id: t.id })}</div>` : full(st, false, t.id) ? `<p class="warn">${esc(full(st, false, t.id))} Zwolnij tor, żeby przyjąć pociąg.</p>` : `<div class="row"><label>Przyjmij na ${preset(t)}</label>${btn("arrive", "Przyjechał", "go", { id: t.id })}</div>${t.leg.pass || t.clr ? onward(t) : ""}`}</div>`).join("")}
    ${soon.map(t => `<div class="train">${num(t)}<p class="muted">Dałeś zgodę: ${esc(stName(t.clr.from))}. Czeka na odjazd.</p></div>`).join("")}
    ${ask.length + inc.length + soon.length ? "" : `<div class="empty">Nic nie nadjeżdża.</div>`}</div></section>
    <section><h2>Na stacji</h2><div class="list">
    ${here.map(t => `<div class="train ${cls(t)}">${num(t)}<label>Stoi na <select data-act2="track" data-id="${esc(t.id)}">${[["", "tor nieokreślony"], ...tr.map(t => [t[0], trName(t)])].map(o => `<option value="${esc(o[0])}" ${o[0] === t.at.tr ? "selected" : ""}>${esc(o[1])}</option>`).join("")}</select></label>${onward(t)}${t.typ && t.loc ? "" : `<p class="warn">Uzupełnij typ i lokomotywę tego pociągu.</p>`}<div class="row">${btn("edit", "Zmień typ lub lokomotywę", "link", { id: t.id })}${btn("finish", "Zakończ bieg pociągu", "link", { id: t.id })}</div>${editBox(t)}</div>`).join("") || `<div class="empty">Brak pociągów na stacji.</div>`}
    ${out.map(t => `<div class="train ${!t.leg.ack ? (late(t.leg.t) ? "late" : "wait") : ""}">${num(t)}<p>Odjechał do: <b>${esc(stName(t.leg.to))}</b> (${ago(t.leg.t)})</p><p class="${t.leg.ack ? "ok" : ""}">${t.leg.ack ? "Odjazd potwierdzony, w drodze." : "Czekam na potwierdzenie."}</p></div>`).join("")}
    </div></section>
    <section class="full"><h2>Wprowadź pociąg na tę stację</h2>${readyForm(st)}</section>${soundBox()}</main>`;
  },
  driver: () => {
    const mine = trains().filter(t => t.driver === me.name && L.state(t) !== "plan");
    const desc = t => t.at ? `Stoi: ${stName(t.at.st)}${t.at.tr ? ", tor " + t.at.tr : ""}` : `W drodze: ${stName(t.leg.from)} → ${stName(t.leg.to)}`;
    const sig = t => { const c = t.clr; return !c ? (t.at ? "Czekaj na dyżurnego." : "") : c.s === "granted" ? `<span class="ok">Droga wolna do: ${esc(stName(c.to))}. Ruszaj na polecenie dyżurnego.</span>` : c.s === "asked" ? `Dyżurny pyta o drogę do: ${esc(stName(c.to))}.` : `<span class="warn">Odmowa: ${esc(stName(c.to))}. Czekaj.</span>`; };
    return head(me.name, "Maszynista", "leave") + `<main class="desk"><section><h2>Moje pociągi</h2><div class="list">${mine.map(t => `<div class="train"><span><span class="num">${esc(nm(t))}</span> ${esc(about(t))}</span><p>${esc(desc(t))}</p><p>${sig(t)}</p></div>`).join("") || `<div class="empty">Nie masz jeszcze pociągu na makiecie. Zgłoś go w formularzu.</div>`}</div></section><section><h2>Zgłoś gotowy pociąg</h2>${readyForm(null)}</section>${soundBox()}</main>`;
  },
  login: () => head("Panel administratora", "", "home") + `<main class="narrow"><section><label>E-mail ${inp("email", 'type="email" autocomplete="username"')}</label><p></p><label>Hasło <input id="pw" type="password" autocomplete="current-password"></label><p></p>${btn("login", "Zaloguj", "pri")}</section></main>`,
  events: () => head("Imprezy", "Panel administratora", "home") + `<main class="narrow"><section>${Object.entries(events || {}).sort((a, b) => (b[1].meta?.t || 0) - (a[1].meta?.t || 0)).map(([k, e]) => `<div class="item"><span><b>${esc(e.meta?.name)}</b><br><span class="muted">Kod: ${esc(k)}</span></span>${btn("open", "Otwórz", "", { id: k })}</div>`).join("") || `<div class="empty">Nie ma jeszcze żadnej imprezy.</div>`}</section>
  <section><h2>Nowa impreza</h2><label>Nazwa ${inp("evname", 'maxlength="60"')}</label><p></p>${btn("newev", "Utwórz imprezę", "pri")}</section>${S.demo ? "" : `<section>${btn("logout", "Wyloguj", "link")}</section>`}</main>`,
  admin: () => {
    const st = Object.keys(ev.stations || {}), so = st.map(s => [s, stName(s)]), tab = ui.tab;
    const tabs = [["layout", "Układ"], ["people", "Ludzie"], ["trains", "Pociągi"], ["live", "Podgląd"]];
    const B = {
      layout: () => `<section><h2>Stacje</h2>${st.map(s => `<div class="item"><span>${esc(stName(s))}</span>${ui.del === s ? "" : btn("delst", "Usuń", "no", { id: s })}</div>${ui.del === s ? delBox(s) : ""}`).join("")}${(() => { const o = Object.keys(LIB).filter(k => !st.includes(k)).map(k => [k, LIB[k].name]); return o.length ? `<div class="row"><label>Z biblioteki ${sel("addst", o)}</label>${btn("addst", "Dodaj stację")}</div>` : ""; })()}</section>
      <section><h2>Szlaki</h2>${Object.entries(ev.lines || {}).map(([k, l]) => `<div class="item"><span>${esc(stName(l.a))} – ${esc(stName(l.b))}${l.n > 1 ? " (dwutorowy)" : ""}</span>${btn("delln", "Usuń", "no", { id: k })}</div>`).join("")}${so.length > 1 ? `<div class="row"><label>Od ${sel("la", so)}</label><label>Do ${sel("lb", so)}</label><label>Tory ${sel("ln", [["1", "jeden"], ["2", "dwa"]])}</label>${btn("addln", "Dodaj szlak")}</div>` : `<p class="muted">Dodaj co najmniej dwie stacje.</p>`}</section><section class="full"><h2>Podgląd układu</h2>${netSvg() || `<div class="empty">Pusto.</div>`}</section>`,
      people: () => `<section class="full"><h2>Kto dziś co robi</h2>${people().map(([k, p]) => { const c = (ev.people || {})[k], v = !c ? "" : c.role === "disp" ? "disp:" + c.st : "driver"; return `<div class="row"><label>${esc(p.name)} <select data-act2="role" data-id="${esc(k)}">${[["", "nie bierze udziału"], ...(DRIVERS || v === "driver" ? [["driver", "Maszynista" + (DRIVERS ? "" : " (wyłączony)")]] : []), ...so.map(o => ["disp:" + o[0], "Dyżurny: " + o[1]])].map(o => `<option value="${esc(o[0])}" ${o[0] === v ? "selected" : ""}>${esc(o[1])}</option>`).join("")}</select></label>${btn("delros", "Usuń z listy", "no", { id: k })}</div>`; }).join("") || `<div class="empty">Stała lista osób jest pusta.</div>`}${so.length ? "" : `<p class="muted">Aby wybrać dyżurnych, najpierw dodaj stacje w zakładce Układ.</p>`}<div class="row"><label>Dopisz do stałej listy (kilka imion oddziel przecinkami) ${inp("rosname", 'maxlength="300" autocomplete="off"')}</label>${btn("addros", "Dopisz", "pri")}</div></section><section><h2>Uczestnicy</h2>${Object.entries(ev.people || {}).map(([k, p]) => `<div class="item"><span><b>${esc(p.name)}</b><br><span class="muted">${p.role === "disp" ? "Dyżurny: " + esc(stName(p.st)) : "Maszynista" + (DRIVERS ? "" : " (wyłączony)")}</span></span>${btn("delpp", "Usuń", "no", { id: k })}</div>`).join("") || `<div class="empty">Nikogo jeszcze nie ma.</div>`}</section><section><h2>Dodaj gościa tylko na tę imprezę</h2><label>Imię ${inp("pname", 'maxlength="40"')}</label><div class="row">${DRIVERS ? `<label>Rola ${sel("prole", [["disp", "Dyżurny"], ["driver", "Maszynista"]])}</label>` : (ui.prole = "disp", "")}${ui.prole === "disp" ? `<label>Stacja ${sel("pst", so)}</label>` : ""}</div><p></p>${btn("addpp", "Dodaj", "pri")}</section>`,
      trains: () => `<section><h2>Lista pociągów</h2>${trains().map(t => `<div class="item"><span><b>${esc(nm(t))}</b> ${esc(about(t))}</span><span class="row" style="flex-wrap:nowrap">${btn("edit", t.typ && t.loc ? "Zmień" : "Uzupełnij", "", { id: t.id })}${btn("deltr", "Usuń", "no", { id: t.id })}</span></div>${editBox(t)}`).join("") || `<div class="empty">Lista jest pusta.</div>`}</section><section><h2>Dodaj pociąg</h2><div class="row"><label>Numer ${inp("ano", NUM)}</label>${nameSel("a", {})}${btn("addtr", "Dodaj", "pri")}</div><p></p><label>Albo kilka naraz, każdy w osobnym wierszu: numer, typ, lokomotywa <textarea data-f="bulk" rows="6" placeholder="10001 IC EU07&#10;44012 TM ET22">${esc(ui.bulk)}</textarea></label><p></p>${btn("bulk", "Dodaj wszystkie")}</section><section class="full"><h2>Baza lokomotyw</h2><p class="muted">Ta lista jest wspólna dla wszystkich imprez.</p><p>${esc(locos().join(", "))}</p><div class="row"><label>Dopisz lokomotywę (kilka oddziel przecinkami) ${inp("locname", 'maxlength="300" autocomplete="off"')}</label>${btn("addloc", "Dopisz", "pri")}</div><p></p><div class="row"><label>Usuń z bazy ${sel("lsel", locos().map(l => [l, l]))}</label>${btn("delloc", "Usuń", "no")}</div></section>`,
      live: () => { const on = Object.entries(ev.presence || {}).filter(e => !e[0].startsWith("st_")).map(e => e[1]); return `<section class="full">${netSvg()}</section><section><h2>Obsada stacji</h2>${st.map(s => `<div class="item"><span><b>${esc(stName(s))}</b><br><span class="muted">${esc(staffed(s) ? "Dyżurny: " + claim(s).name : open(s) ? "Bez dyżurnego, czekają pociągi" : "Bez dyżurnego, działa jak szlak")}</span></span>${staffed(s) ? btn("freest", "Zwolnij", "no", { id: s }) : ""}</div>`).join("") || `<div class="empty">Brak stacji.</div>`}</section><section><h2>Pociągi na makiecie</h2>${trains().filter(t => L.state(t) !== "plan").map(t => `<div class="item"><span><b>${esc(nm(t))}</b> ${esc(t.driver)}<br><span class="muted">${esc(t.at ? stName(t.at.st) + (t.at.tr ? ", tor " + t.at.tr : "") : stName(t.leg.from) + " → " + stName(t.leg.to))}</span></span>${btn("finish", "Zdejmij", "no", { id: t.id })}</div>`).join("") || `<div class="empty">Makieta jest pusta.</div>`}</section><section><h2>Połączeni</h2><p>${S.demo ? "Niedostępne w trybie demo." : esc(on.map(o => o.name).join(", ") || "Nikt.")}</p><h2>Dziennik</h2>${Object.values(ev.log || {}).sort((a, b) => b.t - a.t).slice(0, 40).map(l => `<div class="item"><span>${esc(l.m)}</span><span class="muted">${new Date(l.t).toLocaleTimeString("pl", { hour: "2-digit", minute: "2-digit" })}</span></div>`).join("") || `<p class="muted">Jeszcze nic się nie wydarzyło.</p>`}</section>`; }
    };
    return head(ev.meta.name, "Kod imprezy: " + code, "toevents") + `<main class="desk"><nav class="full">${tabs.map(t => `<button type="button" data-act="tab" data-id="${t[0]}" aria-current="${t[0] === tab}">${t[1]}</button>`).join("")}</nav>${B[tab]()}</main>`;
  },
  gone: () => head("Dyżurny ruchu", "", "home") + `<main class="narrow"><div class="empty">Tej imprezy już nie ma.</div></main>`
};
// potwierdzenie usunięcia stacji, z którą związane są pociągi
function delBox(st) {
  const hit = trains().map(t => [t, L.evict(t, st).length]).filter(x => x[1]), off = hit.filter(x => x[1] > 1).map(x => x[0]), clr = hit.filter(x => x[1] === 1).map(x => x[0]);
  const where = t => t.at ? "stoi na tej stacji" : `w drodze ${stName(t.leg.from)} → ${stName(t.leg.to)}`, disp = Object.values(ev.people || {}).filter(p => p.st === st).map(p => p.name);
  return `<div class="train late" style="animation:none"><p class="warn">Usunąć stację ${esc(stName(st))}?</p>${off.length ? `<p>Zejdą z makiety i wrócą na listę pociągów:</p><ul>${off.map(t => `<li><b>${esc(t.no)}</b> ${esc(where(t))}</li>`).join("")}</ul>` : ""}${clr.length ? `<p>Zostaną na swoim miejscu, ale stracą pytanie lub zgodę na drogę:</p><ul>${clr.map(t => `<li><b>${esc(t.no)}</b></li>`).join("")}</ul>` : ""}<p>Znikną też szlaki tej stacji${disp.length ? ` i rola dyżurnego: ${esc(disp.join(", "))}` : ""}.</p><div class="row">${btn("delstok", "Usuń stację", "no", { id: st })}${btn("delstno", "Anuluj")}</div></div>`;
}
const NUM = 'inputmode="numeric" maxlength="6" autocomplete="off"';
// listy wyboru typu i lokomotywy; "p" to początek nazw pól formularza, t = pociąg, którego dane pokazać na start
function nameSel(p, t) {
  for (const [k, v] of [["typ", t.typ], ["loc", t.loc]]) if (ui[p + k] === undefined) ui[p + k] = v || "";
  const ls = locos(), l = t.loc && !ls.includes(t.loc) ? [t.loc, ...ls] : ls;
  return `<label>Typ pociągu ${sel(p + "typ", [["", "wybierz"], ...TYPES.map(x => [x[0], x[0] + " – " + x[1]])])}</label><label>Lokomotywa ${sel(p + "loc", [["", "wybierz"], ...l.map(x => [x, x])])}</label>`;
}
const editBox = t => ui.ed !== t.id ? "" : `<div class="train"><b>Pociąg ${esc(t.no)}</b><div class="row">${nameSel("e", t)}</div><div class="row">${btn("editok", "Zapisz", "pri", { id: t.id })}${btn("editno", "Anuluj")}</div></div>`;
const clearName = p => { delete ui[p + "typ"]; delete ui[p + "loc"]; };
// czego brakuje w nazwie pociągu; pusty, gdy wszystko jest
const badName = (no, typ, loc) => !/^\d{1,6}$/.test(no) ? "Numer pociągu to same cyfry, najwyżej 6." : !TYPES.some(x => x[0] === typ) ? "Wybierz typ pociągu z listy." : !loc ? "Wybierz lokomotywę z listy." : "";
function readyForm(st) {
  const free = trains().filter(t => L.state(t) === "plan"), so = Object.keys(ev.stations || {}).map(s => [s, stName(s)]);
  if (!so.length) return `<div class="empty">Administrator nie ustawił jeszcze stacji.</div>`;
  const pick = sel("rt", [...free.map(t => [t.id, nm(t) + (t.typ || !t.note ? "" : " " + t.note)]), ["new", "Nowy pociąg…"]]), old = free.find(t => t.id === ui.rt), ask = !old || !old.typ || !old.loc, stSel = st ? "" : `<label>Stacja ${sel("rst", so)}</label>`, s = st || ui.rst;
  return `<div class="row"><label>Pociąg ${pick}</label>${ui.rt === "new" ? `<label>Numer ${inp("rno", NUM)}</label>` : ""}${ask ? nameSel("r", old || {}) : ""}${stSel}<label>Tor ${sel("rtr", [["", "nie wiem"], ...((LIB[s] || { tracks: [] }).tracks.map(t => [t[0], trName(t)]))])}</label>${btn("ready", "Pociąg gotowy", "pri", { st: st || "" })}</div>`;
}

function render() {
  if (["who", "disp", "driver", "admin"].includes(screen) && !(ev && ev.meta)) screen = "gone";
  const a = document.activeElement, k = a && a.dataset && a.dataset.f, pos = k && a.selectionStart, pw = $("#pw") && $("#pw").value, pwf = a && a.id === "pw", tx = $(".plan") ? $(".plan").scrollLeft : 0;
  $("#app").innerHTML = V[screen]();
  if (k) { const n = $(`[data-f="${CSS.escape(k)}"]`); if (n) { n.focus({ preventScroll: true }); try { n.setSelectionRange(pos, pos); } catch (e) {} } }
  if ($("#pw")) { $("#pw").value = pw || ""; if (pwf) $("#pw").focus(); }
  if ($(".plan")) $(".plan").scrollLeft = tx;
}
// nie przerysowuj, gdy ktoś ma rozwiniętą listę wyboru
let dirty = false;
const soft = () => { const a = document.activeElement; if (a && a.tagName === "SELECT") dirty = true; else render(); };
document.addEventListener("focusout", () => setTimeout(() => { if (dirty) { dirty = false; soft(); } }, 0));

/* ---------- zdarzenia ---------- */
let prev = null;
// porównuje poprzedni i nowy stan pociągów; dźwięk słyszą obie zainteresowane stacje i maszynista pociągu
function cues(old, cur) {
  const out = new Set(), st = screen === "disp" ? me.st : null;
  for (const k of new Set([...Object.keys(old), ...Object.keys(cur)])) {
    const o = old[k] || {}, n = cur[k] || {}, c = n.clr, oc = o.clr, l = n.leg, ol = o.leg, mine = !st && (n.driver || o.driver) === me.name;
    const by = (...s) => mine || (st && s.includes(st)), newLeg = l && (!ol || ol.t !== l.t);
    if (newLeg) { if (by(l.from, l.to)) out.add("depart"); }
    else if (l && l.ack && !ol.ack) { if (by(l.from, l.to)) out.add("ack"); }
    if (n.at && !o.at) { if (ol) { if (by(ol.from, n.at.st)) out.add("arrive"); } else if (by(n.at.st)) out.add("ready"); }
    const gone = (o.at || ol) && !n.at && !l;
    if (gone && by(o.at ? o.at.st : ol.from, ol && ol.to)) out.add("finish");
    if (c && (!oc || oc.s !== c.s || oc.t !== c.t)) { if (by(c.from, c.to)) out.add(c.s === "asked" ? "ask" : c.s === "granted" ? "yes" : "no"); }
    else if (oc && !c && !newLeg && !gone && by(oc.from, oc.to)) out.add("cancel");
  }
  return out;
}
function alerts() {
  if (screen !== "disp" && screen !== "driver") { prev = null; return; }
  const cur = (ev && ev.trains) || {};
  if (prev) cues(prev, cur).forEach(play);
  prev = cur;
}
function watchEvent(c, then) {
  if (stopEv) stopEv(); code = c; let first = true; prev = null;
  stopEv = S.watch("events/" + c, v => { ev = v; if (first) { first = false; then(!!(v && v.meta)); } else { alerts(); if (!lost()) soft(); } }, () => { toast("Brak dostępu do tej imprezy."); });
}
function go(s) { screen = s; prev = null; alerts(); render(); window.scrollTo(0, 0); }
// dyżurny, którego stację administrator właśnie usunął, wraca do wyboru osoby
function lost(p = me) {
  if (!(ev && ev.meta) || !p || p.role !== "disp" || (ev.stations || {})[p.st]) return false;
  A.leave(); toast(`Administrator usunął stację ${stName(p.st)}.`); return true;
}
// zajęcie stacji: wpis zostaje po utracie połączenia lub uśpieniu telefonu, znika po "Wyjdź"
const take = () => S.set(P("presence/st_" + me.st), { name: me.name, dev, t: S.now() }).catch(() => {});
async function beat() {
  if (screen !== "disp" || !online || !ev || !ev.meta) return; const st = me.st, c = ev.presence && ev.presence["st_" + st];
  if (c && c.off) { A.leave(); return toast("Administrator zwolnił tę stację. Wybierz osobę jeszcze raz."); }
  if (!c) return take();
  if (S.now() - c.t > 50000) S.tx(P("presence/st_" + st), x => x.off ? undefined : { ...x, t: S.now() }).catch(() => {});
}
function enter(p) {
  if (lost(p)) return;
  if (!DRIVERS && p.role !== "disp") { A.leave(); return toast("Aplikacja jest na razie tylko dla dyżurnych ruchu."); }
  me = p; mem.set("dyzurny-me", { code, p }); if (p.role === "disp") take(); go(p.role === "disp" ? "disp" : "driver"); awake();
  if (stopPres) stopPres(); stopPres = S.presence(`events/${code}/presence/${dev}`, { name: p.name });
}
const log = m => S.set(`events/${code}/log/${id()}`, { t: S.now(), m: m.slice(0, 200) }).catch(() => {});
async function move(tid, fn, msg) {
  const t = ev.trains[tid]; if (!t) return;
  const ok = await S.tx(`events/${code}/trains/${tid}`, fn);
  if (!ok) return toast("Stan pociągu zmienił się w międzyczasie. Sprawdź jeszcze raz.");
  if (msg) log(`${t.no}: ${msg}`);
}
const P = p => `events/${code}/${p}`;
// stała lista osób, wspólna dla wszystkich imprez; rola i stacja są zapisane w imprezie pod tym samym identyfikatorem
const people = () => Object.entries(roster || {}).sort((a, b) => a[1].name.localeCompare(b[1].name, "pl"));
const A = {
  async join() { const c = (ui.code || "").trim().toUpperCase(); if (!/^[A-Z0-9]{3,12}$/.test(c)) return toast("Wpisz kod imprezy."); await S.join(); watchEvent(c, ok => ok ? go("who") : toast("Nie ma imprezy o takim kodzie.")); },
  home() { if (stopEv) stopEv(); stopEv = null; ev = null; go("start"); },
  leave() { if (me && me.role === "disp" && ev && ev.meta) { const st = me.st, left = L.bound(ev.trains, st); S.tx(P("presence/st_" + st), x => x.dev === dev ? null : undefined).catch(() => {}); if (left) toast(`${stName(st)}: zostały pociągi, więc stacja czeka na nowego dyżurnego.`); } if (stopPres) stopPres(); stopPres = null; me = null; mem.set("dyzurny-me", null); go("who"); },
  pick(d) { const p = ev.people[d.id]; enter({ name: p.name, role: p.role, st: p.st || null }); },
  guest() { const n = (ui.guest || "").trim(); if (!n) return toast("Wpisz imię."); enter({ name: n, role: "driver", st: null }); },
  async admin() { if (await S.isAdmin()) A._events(); else go("login"); },
  async login() { try { await S.loginAdmin((ui.email || "").trim(), $("#pw").value); $("#pw").value = ""; A._events(); } catch (e) { toast("Nie udało się zalogować. Sprawdź e-mail i hasło."); } },
  async logout() { if (stopEvs) stopEvs(); if (stopRos) stopRos(); stopEvs = stopRos = roster = null; await S.logout(); go("start"); },
  _events() { if (stopRos) stopRos(); stopRos = S.watch("roster", v => { roster = v; if (screen === "admin") soft(); }, () => {}); if (stopEvs) stopEvs(); stopEvs = S.watch("events", v => { events = v; if (screen === "events") soft(); }, () => toast("To konto nie ma uprawnień administratora.")); go("events"); },
  toevents() { if (stopEv) stopEv(); stopEv = null; A._events(); },
  open(d) { ui.tab = "layout"; ui.del = null; watchEvent(d.id, () => go("admin")); },
  async newev() { const n = (ui.evname || "").trim(); if (!n) return toast("Wpisz nazwę imprezy."); const ab = "ABCDEFGHJKLMNPRSTUWXYZ23456789", r = crypto.getRandomValues(new Uint32Array(6)), c = [...r].map(x => ab[x % ab.length]).join(""); const last = Object.values(events || {}).filter(e => e.locos).sort((a, b) => (b.meta?.t || 0) - (a.meta?.t || 0))[0]; await S.update(`events/${c}`, { meta: { name: n, t: S.now() }, locos: last ? last.locos : null }); ui.evname = ""; A.open({ id: c }); },
  edit(d) { clearName("e"); ui.ed = d.id; render(); },
  editno() { ui.ed = null; render(); },
  async editok(d) { const t = ev.trains[d.id], typ = ui.etyp, loc = ui.eloc, err = !typ || !loc ? "Wybierz typ i lokomotywę z listy." : ""; if (err || !t) return toast(err || "Tego pociągu już nie ma."); await move(d.id, x => ({ ...x, typ, loc }), `teraz ${nm({ ...t, typ, loc })}`); ui.ed = null; render(); },
  async addtr() { const no = (ui.ano || "").trim(), err = badName(no, ui.atyp, ui.aloc) || (trains().some(t => t.no === no) ? "Pociąg o tym numerze już jest na liście." : ""); if (err) return toast(err); await S.set(P("trains/" + id()), { no, typ: ui.atyp, loc: ui.aloc, note: "" }); ui.ano = ""; render(); },
  // baza lokomotyw jest zapisana w każdej imprezie, bo tylko imprezę mogą czytać dyżurni
  async _locos(list) { const u = {}; new Set([...Object.keys(events || {}), code]).forEach(c => { u[c + "/locos"] = list; }); await S.update("events", u); render(); },
  async addloc() { const l = [...locos()], add = (ui.locname || "").split(/[,;\n]/).map(x => x.trim().slice(0, 12)).filter(x => x && !/\s/.test(x)); let n = 0; add.forEach(x => { if (!l.some(y => y.toLowerCase() === x.toLowerCase())) { l.push(x); n++; } }); if (!n) return toast("Wpisz typ, którego nie ma jeszcze na liście, bez spacji, np. EU07."); ui.locname = ""; await A._locos(l); },
  delloc() { const l = locos().filter(x => x !== ui.lsel); if (!l.length) return toast("Na liście musi zostać co najmniej jedna lokomotywa."); return A._locos(l); },
  tab(d) { ui.tab = d.id; ui.del = ui.ed = null; render(); },
  addst() { return S.set(P("stations/" + ui.addst), true); },
  delst(d) { if (trains().some(t => L.evict(t, d.id).length)) { ui.del = d.id; return render(); } return A.delstok(d); },
  freest: d => S.set(P("presence/st_" + d.id), { off: true, t: S.now() }),
  delstno() { ui.del = null; render(); },
  async delstok(d) {
    const u = { ["stations/" + d.id]: null, ["presence/st_" + d.id]: null }, hit = trains().map(t => [t, L.evict(t, d.id)]).filter(x => x[1].length);
    Object.entries(ev.lines || {}).forEach(([k, l]) => { if (l.a === d.id || l.b === d.id) u["lines/" + k] = null; });
    Object.entries(ev.people || {}).forEach(([k, p]) => { if (p.st === d.id) u["people/" + k] = null; });
    hit.forEach(([t, f]) => f.forEach(k => { u[`trains/${t.id}/${k}`] = null; }));
    await S.update("events/" + code, u); ui.del = null; log(`Usunięto stację ${stName(d.id)}${hit.length ? ` (pociągi: ${hit.map(x => x[0].no).join(", ")})` : ""}`); toast(`Usunięto stację ${stName(d.id)}.`); render();
  },
  addln() { if (ui.la === ui.lb) return toast("Wybierz dwie różne stacje."); if (L.neighbours(ev.lines, ui.la).some(n => n.st === ui.lb)) return toast("Taki szlak już jest."); return S.set(P("lines/" + id()), { a: ui.la, b: ui.lb, n: +ui.ln }); },
  delln: d => S.remove(P("lines/" + d.id)),
  async addpp() { const n = (ui.pname || "").trim(); if (!n) return toast("Wpisz imię."); if (Object.values(ev.people || {}).some(p => p.name.toLowerCase() === n.toLowerCase())) return toast("Takie imię już jest. Dodaj np. pierwszą literę nazwiska."); if (ui.prole === "disp" && !ui.pst) return toast("Najpierw dodaj stację w zakładce Układ."); ui.pname = ""; await S.set(P("people/" + id()), { name: n, role: ui.prole, st: ui.prole === "disp" ? ui.pst : null }); },
  async addros() { const have = new Set(people().map(p => p[1].name.toLowerCase())), u = {}; (ui.rosname || "").split(/[,;\n]/).map(n => n.trim().slice(0, 40)).forEach(n => { if (!n || have.has(n.toLowerCase())) return; have.add(n.toLowerCase()); u[id()] = { name: n }; }); if (!Object.keys(u).length) return toast("Wpisz imię, którego nie ma jeszcze na liście."); await S.update("roster", u); ui.rosname = ""; render(); },
  delros: d => S.remove("roster/" + d.id),
  delpp: d => S.remove(P("people/" + d.id)), deltr: d => { if (L.state(ev.trains[d.id]) !== "plan") return toast("Ten pociąg jest na makiecie. Zdejmij go w zakładce Podgląd."); return S.remove(P("trains/" + d.id)); },
  async bulk() {
    const have = new Set(trains().map(t => t.no)), u = {}, bad = []; let dup = 0;
    (ui.bulk || "").split("\n").forEach(l => {
      if (!l.trim()) return; const [no, ty = "", lo = "", ...rest] = l.trim().split(/[\s,;]+/);
      const typ = (TYPES.find(x => x[0].toLowerCase() === ty.toLowerCase()) || [])[0], loc = locos().find(x => x.toLowerCase() === lo.toLowerCase());
      if (badName(no, typ, loc)) return bad.push(l); if (have.has(no)) return dup++; have.add(no); u["trains/" + id()] = { no, typ, loc, note: rest.join(" ").slice(0, 80) };
    });
    const n = Object.keys(u).length; if (n) await S.update("events/" + code, u); ui.bulk = bad.join("\n");
    toast(`Dodano: ${n}${dup ? `, pominięto powtórzone: ${dup}` : ""}${bad.length ? `. Do poprawy: ${bad.length}. Sprawdź numer, typ i lokomotywę.` : ""}`); render();
  },
  async ready(d) {
    const err = full(d.st || ui.rst, true) || taken(d.st || ui.rst, ui.rtr); if (err) return toast(err);
    const st = d.st || ui.rst, tr = ui.rtr, drv = me.role === "driver" ? me.name : null; let tid = ui.rt;
    const old = ev.trains && ev.trains[tid], known = old && old.typ && old.loc, typ = known ? old.typ : ui.rtyp, loc = known ? old.loc : ui.rloc;
    if (tid !== "new" && !(typ && loc)) return toast("Wybierz typ i lokomotywę z listy.");
    if (tid === "new") { const no = (ui.rno || "").trim(), bad = badName(no, typ, loc); if (bad) return toast(bad); const x = trains().find(t => t.no === no); if (x && L.state(x) !== "plan") return toast("Pociąg o tym numerze jest już na makiecie."); if (x) tid = x.id; else { tid = id(); await S.set(P("trains/" + tid), { no, typ, loc, note: "" }); ev.trains = ev.trains || {}; ev.trains[tid] = ev.trains[tid] || { no, typ, loc }; } }
    await move(tid, t => { const n = L.ready(t, st, tr, drv); return n && typ && loc ? { ...n, typ, loc } : n; }, "gotowy, " + stName(st)); ui.rno = ""; ui.rt = null; clearName("r"); render();
  },
  ask: d => { const to = ui["to_" + d.id], n = routes(me.st).find(x => x.st === to), ps = ui["ps_" + d.id], lt = n && n.n > 1 ? +ui["lt_" + d.id] : 1, err = !n ? "Tego szlaku już nie ma. Wybierz inny kierunek." : !staffed(to) ? "Na tej stacji nie ma dyżurnego." : lineBusy([me.st, ...n.via, to], lt, d.id); if (err) return toast(err); return move(d.id, t => L.ask(t, me.st, to, lt, ps, S.now(), n.via), `${stName(me.st)} pyta ${stName(to)}${ps ? " (przelot)" : ""}`); },
  yes: d => { const c = ev.trains[d.id] && ev.trains[d.id].clr, err = c && noWay(c, d.id); if (err) return toast(err); return move(d.id, t => L.answer(t, me.st, true, S.now()), `${stName(me.st)}: droga wolna`); },
  no: d => move(d.id, t => L.answer(t, me.st, false, S.now()), `${stName(me.st)}: odmowa`),
  cancel: d => move(d.id, t => L.cancel(t, me.st), `${stName(me.st)} wycofuje pytanie`),
  async depart(d) { const c = ev.trains[d.id] && ev.trains[d.id].clr, err = c && noWay(c, d.id); if (err) return toast(err); await move(d.id, t => L.depart(t, me.st, S.now()), `odjazd, ${stName(me.st)}`); delete ui["ps_" + d.id]; },
  ack: d => move(d.id, t => L.ack(t, me.st), `${stName(me.st)} potwierdza odjazd`),
  async arrive(d) { const tr = ui["tr_" + d.id], err = full(me.st, false, d.id) || (tr ? taken(me.st, tr, d.id) : (LIB[me.st] || { tracks: [] }).tracks.length ? "Wybierz tor, na który przyjmujesz pociąg." : ""); if (err) return toast(err); await move(d.id, t => L.arrive(t, me.st, tr), `przyjazd, ${stName(me.st)}, tor ${tr}`); delete ui["tr_" + d.id]; },
  play: d => { if (vol === "0") toast("Dźwięki są wyłączone. Zmień głośność obok."); busyTo = 0; if (heard) heard.stop(); play(d.id); },
  finish: d => move(d.id, t => L.finish(t), "koniec biegu")
};
document.addEventListener("click", async e => {
  const b = e.target.closest("[data-act]"); if (!b || b.disabled) return; b.disabled = true;
  try { await A[b.dataset.act](b.dataset); } catch (x) { console.error(x); toast("Nie udało się zapisać. Sprawdź połączenie."); } finally { b.disabled = false; }
});
document.addEventListener("input", e => { const k = e.target.dataset.f; if (k) ui[k] = e.target.type === "checkbox" ? e.target.checked : e.target.value; });
document.addEventListener("change", e => {
  const d = e.target.dataset; if (e.target.tagName === "SELECT") { e.target.blur(); dirty = false; }
  if (d.act2 === "vol") { vol = e.target.value; mem.set("dyzurny-vol", vol); render(); if (vol !== "0") play("yes"); }
  else if (d.act2 === "role") {
    const v = e.target.value, n = roster[d.id].name, dup = Object.entries(ev.people || {}).some(([k, p]) => k !== d.id && p.name.toLowerCase() === n.toLowerCase());
    if (v && dup) { toast("Takie imię jest już wśród uczestników."); return render(); }
    S.set(P("people/" + d.id), !v ? null : v === "driver" ? { name: n, role: "driver", st: null } : { name: n, role: "disp", st: v.slice(5) }).catch(() => { toast("Nie udało się zapisać. Sprawdź połączenie."); render(); });
  } else if (d.act2 === "track") { const v = e.target.value, err = taken(me.st, v, d.id); if (err) { toast(err); return render(); } move(d.id, t => L.track(t, me.st, v), v ? "tor " + v : ""); } else if (e.target.tagName === "SELECT") render();
});
document.addEventListener("keydown", e => { if (e.key !== "Enter" || e.target.tagName !== "INPUT") return; const act = { code: "join", guest: "guest", evname: "newev", pname: "addpp", rosname: "addros", ano: "addtr", locname: "addloc" }[e.target.dataset.f] || (e.target.id === "pw" && "login"); if (act) { const b = $(`[data-act="${act}"]`); if (b) b.click(); } });
document.addEventListener("visibilitychange", () => { if (!document.hidden && me) { awake(); beat(); } });
let rw = innerWidth; addEventListener("resize", () => { if (innerWidth !== rw) { rw = innerWidth; soft(); } });
let tick = 0;
setInterval(() => {
  if (screen === "admin" && ui.tab === "live") return soft();
  if (screen !== "disp") return; beat(); if (screen !== "disp") return; soft();
  if (++tick % 3 === 0 && trains().some(t => (t.clr && t.clr.to === me.st && t.clr.s === "asked" && late(t.clr.t)) || (t.leg && t.leg.to === me.st && !t.leg.ack && late(t.leg.t)))) play("late");
}, 5000);

S.online(v => { online = v; if (screen !== "start" || v) soft(); });
if (S.demo) ui.code = "DEMO";
render();
(async () => { const s = mem.get("dyzurny-me"); if (s && s.code) { ui.code = s.code; try { await S.join(); watchEvent(s.code, ok => ok ? enter(s.p) : go("start")); } catch (e) {} } })();
if ("serviceWorker" in navigator && location.protocol === "https:") navigator.serviceWorker.register("sw.js").catch(() => {});
