// Czysta logika ruchu pociągu, bez ekranu i bez bazy. Każda funkcja dostaje pociąg i zwraca nowy albo undefined (niedozwolone).
// t.at   = {st, tr}                       stoi na stacji (tr = tor, może być pusty)
// t.leg  = {from, to, lt, ack, t}         jedzie szlakiem (ack = odjazd potwierdzony przez stację docelową)
// t.clr  = {from, to, lt, pass, s, t}     pytanie o drogę: s = asked | granted | refused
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
    ask(t, from, to, lt, pass, now) {
      if (holder(t) !== from || (t.clr && t.clr.s !== "refused")) return;
      return { ...t, clr: { from, to, lt: lt || 1, pass: !!pass, s: "asked", t: now } };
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
      const n = { ...t, leg: { from: st, to: c.to, lt: c.lt, pass: c.pass, ack: false, t: now } };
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
      const on = x => x && (x.from === st || x.to === st);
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
    // blokada liniowa: tor szlakowy zajmuje pociąg w drodze oraz pociąg, który dostał zgodę (w obu kierunkach)
    onLine(trains, a, b, lt, skip) {
      const on = x => x && (x.lt || 1) === (lt || 1) && ((x.from === a && x.to === b) || (x.from === b && x.to === a));
      return Object.entries(trains || {}).filter(([k, t]) => k !== skip && (on(t.leg) || (on(t.clr) && t.clr.s === "granted"))).map(e => e[1]);
    }
  };
  g.Logic = L; if (typeof module !== "undefined") module.exports = L;
})(typeof window !== "undefined" ? window : globalThis);
