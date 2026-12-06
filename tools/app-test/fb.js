// Firebase finto in memoria (database + auth) per i test dell'app
const DB = (window.__MOCKDB = window.__MOCKDB || {});
const listeners = [];
const parts = p => String(p || '').split('/').filter(Boolean);
const getAt = p => parts(p).reduce((o, k) => (o == null ? undefined : o[k]), DB);
const clone = v => v === undefined ? null : JSON.parse(JSON.stringify(v));
function setAt(p, v) {
  const ks = parts(p); if (!ks.length) { Object.keys(DB).forEach(k => delete DB[k]); Object.assign(DB, v || {}); return; }
  let o = DB; for (const k of ks.slice(0, -1)) { if (typeof o[k] !== 'object' || o[k] == null) o[k] = {}; o = o[k]; }
  if (v === null || v === undefined) delete o[ks.at(-1)]; else o[ks.at(-1)] = clone(v);
}
const snap = (p) => { const v = clone(getAt(p)); return { key: parts(p).at(-1) || null, val: () => v, exists: () => v !== null, forEach(cb) { if (v && typeof v === 'object') for (const k of Object.keys(v)) if (cb(snap(p + '/' + k))) return true; return false; }, child: c => snap(p + '/' + c), ref: { key: parts(p).at(-1) } }; };
function notify(p) { const a = parts(p).join('/'); setTimeout(() => listeners.slice().forEach(l => { const b = l.path; if (a.startsWith(b) || b.startsWith(a) || !b || !a) l.cb(snap(b)); }), 0); }
export const initializeApp = () => ({}), getDatabase = () => ({});
export const ref = (db, p) => ({ path: parts(p).join('/'), key: parts(p).at(-1) || null, toString() { return this.path; } });
export const query = (r) => r, orderByChild = () => ({}), limitToLast = () => ({}), limitToFirst = () => ({}), equalTo = () => ({}), child = (r, c) => ref(null, r.path + '/' + c);
// window.__MOCKSLOW = { 'players': 3000 }: quei nodi arrivano in ritardo (per vedere i riquadri di caricamento)
export function onValue(r, cb) { const l = { path: r.path, cb }; listeners.push(l); const slow = Object.entries(window.__MOCKSLOW || {}).find(([k]) => r.path.startsWith(k)); setTimeout(() => cb(snap(r.path)), 5 + (slow ? slow[1] : 0)); return () => { const i = listeners.indexOf(l); if (i >= 0) listeners.splice(i, 1); }; }
export const off = () => {};
export async function get(r) { return snap(r.path); }
export async function set(r, v) { setAt(r.path, v); notify(r.path); }
export async function update(r, obj) { for (const [k, v] of Object.entries(obj)) setAt((r.path ? r.path + '/' : '') + k, v); notify(r.path); }
export async function remove(r) { setAt(r.path, null); notify(r.path); }
export function push(r, v) { const k = 'k' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6); const nr = ref(null, r.path + '/' + k); if (v !== undefined) set(nr, v); const pr = Promise.resolve(nr); return Object.assign(pr, nr); }
export const serverTimestamp = () => Date.now(), runTransaction = async () => {};
export const onDisconnect = () => ({ set: async () => {}, remove: async () => {} });
// auth
const USER = window.__MOCKUSER === undefined ? { uid: 'u1', email: 'test@example.com' } : window.__MOCKUSER;
const auth = { currentUser: USER };
export const getAuth = () => auth;
export const onAuthStateChanged = (a, cb) => { setTimeout(() => cb(auth.currentUser), 20); return () => {}; };
export const signInWithEmailAndPassword = async () => ({ user: USER }), createUserWithEmailAndPassword = async () => ({ user: USER });
export const signOut = async () => { auth.currentUser = null; }, sendPasswordResetEmail = async () => {};
export const getMessaging = () => ({}), getToken = async () => '', onMessage = () => () => {}, isSupported = async () => false, deleteToken = async () => {};
