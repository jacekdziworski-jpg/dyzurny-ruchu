// Dostęp do danych: Firebase albo tryb demo (localStorage, działa między kartami jednej przeglądarki).
import { initializeApp } from "firebase/app";
import { getAuth, signInAnonymously, signInWithEmailAndPassword, signOut, onAuthStateChanged } from "firebase/auth";
import { getDatabase, ref, onValue, set, update, remove, runTransaction, onDisconnect, serverTimestamp } from "firebase/database";

const clean = v => v === undefined ? null : JSON.parse(JSON.stringify(v));

function firebaseStore(cfg) {
  const app = initializeApp(cfg), auth = getAuth(app), db = getDatabase(app);
  let off = 0;
  onValue(ref(db, ".info/serverTimeOffset"), s => { off = s.val() || 0; });
  const user = () => new Promise(r => { const u = onAuthStateChanged(auth, x => { u(); r(x); }); });
  let stopPresence = null;
  return {
    demo: false, now: () => Date.now() + off,
    async join() { if (!(await user())) await signInAnonymously(auth); },
    async isAdmin() { const u = await user(); return !!u && !u.isAnonymous; },
    async loginAdmin(e, p) { await signInWithEmailAndPassword(auth, e, p); },
    async logout() { await signOut(auth); },
    watch(path, cb, err) { return onValue(ref(db, path), s => cb(s.val()), err); },
    online(cb) { return onValue(ref(db, ".info/connected"), s => cb(!!s.val())); },
    set: (p, v) => set(ref(db, p), clean(v)),
    update: (p, v) => update(ref(db, p), clean(v)),
    remove: p => remove(ref(db, p)),
    async tx(p, fn) {
      const r = await runTransaction(ref(db, p), c => { if (c === null) return null; const n = fn(c); return n === undefined ? undefined : clean(n); }, { applyLocally: false });
      return r.committed && r.snapshot.exists();
    },
    presence(p, v) {
      if (stopPresence) stopPresence();
      const me = ref(db, p);
      const un = onValue(ref(db, ".info/connected"), async s => { if (s.val()) { await onDisconnect(me).remove(); set(me, { ...v, t: serverTimestamp() }); } });
      stopPresence = () => { un(); onDisconnect(me).cancel(); remove(me); stopPresence = null; };
      return stopPresence;
    }
  };
}

function demoStore() {
  const KEY = "dyzurny-demo", subs = new Set();
  let mem = null;
  const read = () => { try { const s = localStorage.getItem(KEY); if (s) return JSON.parse(s); } catch (e) {} return mem || window.DEMO_DATA(); };
  const write = d => { mem = d; try { localStorage.setItem(KEY, JSON.stringify(d)); } catch (e) {} fire(); };
  const get = (d, p) => p.split("/").reduce((o, k) => o == null ? null : o[k] ?? null, d);
  const put = (d, p, v) => {
    const k = p.split("/"), last = k.pop(); let o = d;
    for (const x of k) o = o[x] = o[x] || {};
    if (v === null || v === undefined) delete o[last]; else o[last] = clean(v);
  };
  const fire = () => { const d = read(); subs.forEach(s => s.cb(get(d, s.path))); };
  window.addEventListener("storage", e => { if (e.key === KEY || e.key === null) fire(); });
  return {
    demo: true, now: () => Date.now(), async join() {}, async isAdmin() { return true; }, async loginAdmin() {}, async logout() {},
    watch(path, cb) { const s = { path, cb }; subs.add(s); cb(get(read(), path)); return () => subs.delete(s); },
    online(cb) { cb(true); return () => {}; },
    async set(p, v) { const d = read(); put(d, p, v); write(d); },
    async update(p, v) { const d = read(); for (const k in v) put(d, p + "/" + k, v[k]); write(d); },
    async remove(p) { const d = read(); put(d, p, null); write(d); },
    async tx(p, fn) { const d = read(), c = get(d, p); if (c === null) return false; const n = fn(c); if (n === undefined) return false; put(d, p, n); write(d); return true; },
    presence() { return () => {}; },
    reset() { write(window.DEMO_DATA()); }
  };
}
window.Store = window.FIREBASE ? firebaseStore(window.FIREBASE) : demoStore();
