// Przykładowa impreza dla trybu demo: B łączy się z A, C i D (stacja trójdrożna), szlak A-B dwutorowy.
window.DEMO_DATA = () => ({ events: { DEMO: {
  meta: { name: "Impreza przykładowa", t: 1 },
  stations: { jacek: true, grzesiek: true, marcin: true, czwarta: true },
  lines: { l1: { a: "grzesiek", b: "jacek", n: 2 }, l2: { a: "jacek", b: "marcin", n: 1 }, l3: { a: "jacek", b: "czwarta", n: 1 } },
  people: {
    p1: { name: "Jacek", role: "disp", st: "jacek" }, p2: { name: "Grzesiek", role: "disp", st: "grzesiek" },
    p3: { name: "Marcin", role: "disp", st: "marcin" }, p4: { name: "Dyżurny 4", role: "disp", st: "czwarta" },
    p5: { name: "Bogdan", role: "driver" }
  },
  trains: {
    t1: { no: "1234", note: "osobowy" }, t2: { no: "5601", note: "pospieszny" },
    t3: { no: "44012", note: "towarowy", at: { st: "jacek", tr: "3" }, driver: "Bogdan" }, t4: { no: "77", note: "luzak" }
  }
} } });
