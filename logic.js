// Czysta logika ruchu pociągu, bez ekranu i bez bazy. Każda funkcja dostaje pociąg i zwraca nowy albo undefined (niedozwolone).
// t.at   = {st, tr}                       stoi na stacji (tr = tor, może być pusty)
// t.leg  = {from, to, via, lt, ack, t}    jedzie szlakiem (ack = odjazd potwierdzony przez stację docelową)
// via    = stacje bez dyżurnego po drodze (działają jak szlak), może nie istnieć
// t.clr  = {from, to, via, lt, pass, s, t} pytanie o drogę: s = asked | granted | refused
(function (g) {
  const holder = t => t.at ? t.at.st : t.leg ? t.leg.to : null; // kto pyta o dalszą drogę
  const L = {
    holder,
    state(t) { return t.at ? "at" : t.leg ? "leg" : "plan"; },
    ready(t, st, tr, driver) {
      if (t.at || t.leg) return;
      const n = { ...t, at: { st, tr: tr || "" } }; delete n.clr;
      if (driver) n.driver = driver;
      return n;
    },
    ask(t, from, to, lt, pass, now, via) {
      if (holder(t) !== from || (t.clr && t.clr.s !== "refused")) return;
      return { ...t, clr: { from, to, lt: lt || 1, pass: !!pass, s: "asked", t: now, ...(via && via.length ? { via } : {}) } };
    },
    answer(t, st, ok, now) {
      if (!t.clr || t.clr.to !== st || t.clr.s !== "asked") return;
      return { ...t, clr: { ...t.clr, s: ok ? "granted" : "refused", t: now } };
    },
    cancel(t, st) {
      if (!t.clr || t.clr.from !== st) return;
      const n = { ...t }; delete n.clr; return n;
    },
    depart(t, st, now) {
      const c = t.clr;
      if (!c || c.s !== "granted" || c.from !== st || holder(t) !== st) return;
      const n = { ...t, leg: { from: st, to: c.to, lt: c.lt, pass: c.pass, ack: false, t: now, ...(c.via ? { via: c.via } : {}) } };
      delete n.at; delete n.clr; return n;
    },
    ack(t, st) {
      if (!t.leg || t.leg.to !== st || t.leg.ack) return;
      return { ...t, leg: { ...t.leg, ack: true } };
    },
    arrive(t, st, tr) {
      if (!t.leg || t.leg.to !== st) return;
      const n = { ...t, at: { st, tr: tr || "" } }; delete n.leg; return n;
    },
    track(t, st, tr) {
      if (!t.at || t.at.st !== st) return;
      return { ...t, at: { st, tr: tr || "" } };
    },
    finish(t) {
      const n = { ...t }; delete n.at; delete n.leg; delete n.clr; return n;
    },
    // pola pociągu do wyczyszczenia, gdy znika stacja st: pociąg na niej albo na szlaku od niej lub do niej wraca na listę,
    // a pociąg stojący gdzie indziej traci tylko pytanie lub zgodę związaną z tą stacją
    evict(t, st) {
      const on = x => x && L.path(x).includes(st);
      return (t.at && t.at.st === st) || on(t.leg) ? ["at", "leg", "clr"] : on(t.clr) ? ["clr"] : [];
    },
    // kto zajmuje tor na stacji (bez pociągu "skip")
    onTrack(trains, st, tr, skip) {
      return Object.entries(trains || {}).filter(([k, t]) => k !== skip && t.at && t.at.st === st && t.at.tr === tr).map(e => e[1])[0];
    },
    // pociągi, które stoją na stacji; z "coming" także te, które jadą do niej lub mają już zgodę na wjazd
    using(trains, st, coming, skip) {
      return Object.entries(trains || {}).filter(([k, t]) => k !== skip && ((t.at && t.at.st === st) ||
        (coming && ((t.leg && t.leg.to === st) || (t.clr && t.clr.to === st && t.clr.s === "granted"))))).map(e => e[1]);
    },
    neighbours(lines, st) {
      return Object.values(lines || {}).flatMap(l => l.a === st ? [{ st: l.b, n: l.n || 1 }] : l.b === st ? [{ st: l.a, n: l.n || 1 }] : []);
    },
    path: x => [x.from, ...Object.values(x.via || {}), x.to],
    // czy stacja ma jeszcze coś do zrobienia: pociąg na niej, w drodze do niej albo z pytaniem lub zgodą na wjazd
    bound: (trains, st) => Object.values(trains || {}).some(t => (t.at && t.at.st === st) || (t.leg && t.leg.to === st) || (t.clr && t.clr.to === st && t.clr.s !== "refused")),
    // sąsiedzi stacji; przez stacje, dla których open(st) = false, przechodzi się jak przez szlak. n = najmniejsza liczba torów po drodze
    routes(lines, st, open) {
      const out = [], seen = new Set([st]), q = [{ st, n: 2, via: [] }];
      while (q.length) {
        const c = q.shift();
        for (const x of L.neighbours(lines, c.st)) {
          if (seen.has(x.st)) continue; seen.add(x.st);
          const r = { st: x.st, n: Math.min(c.n, x.n), via: c.via };
          if (open(x.st)) out.push(r); else q.push({ ...r, via: [...c.via, x.st] });
        }
      }
      return out;
    },
    // blokada liniowa: pociąg w drodze i pociąg ze zgodą zajmują swój tor na każdym odcinku trasy (w obu kierunkach) oraz przejazd przez stacje bez dyżurnego
    // wynik: [{t, go, fwd}], go = w drodze (nie tylko zgoda), fwd = jedzie w tę samą stronę co path
    busy(trains, path, lt, skip) {
      const legs = p => p.slice(1).map((b, i) => [p[i], b]), eq = (x, y) => x[0] === y[0] && x[1] === y[1], n = lt || 1, out = [];
      const hit = x => {
        if (!x || (x.lt || 1) !== n) return;
        const p = L.path(x), mine = legs(path), his = legs(p);
        if (his.some(h => mine.some(m => eq(h, m)))) return { fwd: true };
        if (his.some(h => mine.some(m => eq([h[1], h[0]], m)))) return { fwd: false };
        if (p.slice(1, -1).some(v => path.slice(1, -1).includes(v))) return { fwd: true };
      };
      for (const [k, t] of Object.entries(trains || {})) {
        if (k === skip) continue;
        const a = hit(t.leg), b = !a && t.clr && t.clr.s === "granted" && hit(t.clr);
        if (a || b) out.push({ t, go: !!a, fwd: (a || b).fwd });
      }
      return out;
    }
  };
  g.Logic = L; if (typeof module !== "undefined") module.exports = L;
})(typeof window !== "undefined" ? window : globalThis);
