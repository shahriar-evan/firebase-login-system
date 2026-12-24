// One set of account actions with two versions behind it: Firebase, or a demo that stays in this tab.
export const isDemo = () => sessionStorage.getItem("demo") === "1";
export function device() {
  const u = navigator.userAgent, has = (r) => r.test(u);
  const browser = has(/Edg/) ? "Edge" : has(/OPR|Opera/) ? "Opera" : has(/Firefox|FxiOS/) ? "Firefox" : has(/Chrome|CriOS/) ? "Chrome" : has(/Safari/) ? "Safari" : "Unknown browser";
  const os = has(/iPhone|iPad/) ? "iOS" : has(/Android/) ? "Android" : has(/Windows/) ? "Windows" : has(/Mac/) ? "macOS" : has(/Linux/) ? "Linux" : "Unknown system";
  return { browser, os, device: has(/iPad|Tablet/) ? "Tablet" : has(/Mobi|iPhone/) ? "Mobile" : "Desktop" };
}
const ERR = {
  "auth/invalid-credential": "The email or password is not right.", "auth/wrong-password": "The email or password is not right.", "auth/user-not-found": "The email or password is not right.",
  "auth/email-already-in-use": "This email already has an account. Sign in instead.", "auth/weak-password": "Choose a longer password.", "auth/invalid-email": "Enter a valid email address.",
  "auth/too-many-requests": "Too many tries. Wait a few minutes, or reset your password.", "auth/network-request-failed": "Could not connect. Check your internet.",
  "auth/popup-closed-by-user": "The Google window was closed before you finished.", "auth/cancelled-popup-request": "The Google window was closed before you finished.", "auth/popup-blocked": "Your browser blocked the Google window. Allow pop-ups and try again.",
  "auth/unauthorized-domain": "Google sign-in is not set up for this web address yet. Use your email instead.", "auth/operation-not-allowed": "This way of signing in is turned off.",
  "auth/requires-recent-login": "Sign out, sign in again, then repeat this.", "auth/user-disabled": "This account is turned off.", "auth/account-exists-with-different-credential": "This email already uses another way to sign in.",
};
export const explain = (e) => ERR[e?.code] || "Something went wrong. Try again.";
export const wrongLogin = (e) => ["auth/invalid-credential", "auth/wrong-password", "auth/user-not-found"].includes(e?.code);
const soon = (p, ms = 6000) => Promise.race([p, new Promise((_, no) => setTimeout(() => no(new Error("timeout")), ms))]);

async function firebase() {
  const V = "https://www.gstatic.com/firebasejs/10.12.0/";
  const [{ initializeApp }, A, F] = await Promise.all([import(V + "firebase-app.js"), import(V + "firebase-auth.js"), import(V + "firebase-firestore.js")]);
  // These values identify the project and are public by design. Access is controlled by Firebase rules.
  const app = initializeApp({ apiKey: "AIzaSyDnB4OjNWKQPgFCiy9Uf_Kr8FBOeOhkib0", authDomain: "login-system-fccb1.firebaseapp.com", projectId: "login-system-fccb1",
    storageBucket: "login-system-fccb1.firebasestorage.app", messagingSenderId: "1019662868923", appId: "1:1019662868923:web:f57fe56dc6b1e72c35649e" });
  const auth = A.getAuth(app), db = F.getFirestore(app), me = () => auth.currentUser;
  const userDoc = () => F.doc(db, "users", me().uid), hist = () => F.collection(db, "users", me().uid, "loginHistory");
  const shape = (u) => u && { uid: u.uid, name: u.displayName || "", email: u.email || "", photo: u.photoURL || "", verified: u.emailVerified, method: u.providerData[0]?.providerId || "password", created: u.metadata.creationTime, lastLogin: u.metadata.lastSignInTime };
  // Saving the record must never stop someone from signing in.
  async function record(method) {
    try {
      const now = new Date().toISOString(), u = me(), old = await soon(F.getDoc(userDoc()));
      await soon(F.setDoc(userDoc(), old.exists() ? { lastLogin: now } : { uid: u.uid, email: u.email || "", displayName: u.displayName || "", username: "", photoURL: u.photoURL || "", provider: method, createdAt: now, lastLogin: now }, { merge: true }));
      await soon(F.addDoc(hist(), { timestamp: now, ...device(), method }));
    } catch (e) { console.warn("Sign-in record was not saved:", e.message); }
  }
  const again = async (pw) => (shape(me()).method === "password" ? A.reauthenticateWithCredential(me(), A.EmailAuthProvider.credential(me().email, pw)) : A.reauthenticateWithPopup(me(), new A.GoogleAuthProvider()));
  return {
    onUser: (cb) => A.onAuthStateChanged(auth, (u) => cb(shape(u))), user: () => shape(me()),
    async signIn(email, pw, remember) {
      await A.setPersistence(auth, remember ? A.browserLocalPersistence : A.browserSessionPersistence);
      const { user } = await A.signInWithEmailAndPassword(auth, email, pw);
      if (!user.emailVerified) { try { await A.sendEmailVerification(user); } catch { /* one was sent moments ago */ } await A.signOut(auth); return { verify: true }; }
      await record("password"); return {};
    },
    async signUp(name, email, pw) {
      const { user } = await A.createUserWithEmailAndPassword(auth, email, pw);
      try { if (name) await A.updateProfile(user, { displayName: name }); await A.sendEmailVerification(user); await record("password"); } finally { await A.signOut(auth); }
    },
    async google() { await A.signInWithPopup(auth, new A.GoogleAuthProvider()); await record("google.com"); },
    reset: (email) => A.sendPasswordResetEmail(auth, email).catch((e) => { if (e.code !== "auth/user-not-found") throw e; }),
    signOut: () => A.signOut(auth), resend: () => A.sendEmailVerification(me()),
    async details() { const d = await soon(F.getDoc(userDoc())); return d.exists() ? d.data() : {}; },
    async history() { const s = await soon(F.getDocs(F.query(hist(), F.orderBy("timestamp", "desc"), F.limit(100)))); return s.docs.map((d) => d.data()); },
    async save({ name, photo, username }) { await A.updateProfile(me(), { displayName: name, photoURL: photo || "" }); await soon(F.setDoc(userDoc(), { displayName: name, photoURL: photo || "", username }, { merge: true })); },
    async password(old, next) { await again(old); await A.updatePassword(me(), next); try { await soon(F.setDoc(userDoc(), { passwordChangedAt: new Date().toISOString() }, { merge: true })); } catch { /* the password itself did change */ } },
    async remove(pw) {
      await again(pw); let clean = true;
      try { const s = await soon(F.getDocs(hist())); await Promise.all(s.docs.map((d) => soon(F.deleteDoc(d.ref)))); } catch { clean = false; }
      try { await soon(F.deleteDoc(userDoc())); } catch { clean = false; }
      await A.deleteUser(me()); return clean;
    },
  };
}

function demo() {
  const K = "demo.account", ago = (d, h) => new Date(Date.now() - d * 864e5 - h * 36e5).toISOString();
  const start = () => ({ user: { uid: "DEMO7K2QX9PLM4RT", name: "Demo User", email: "demo@example.com", photo: "", verified: true, method: "password", created: ago(64, 3), lastLogin: new Date().toISOString() },
    doc: { username: "demo_user", passwordChangedAt: ago(22, 5) },
    log: [{ timestamp: new Date().toISOString(), ...device(), method: "password" }, ...[[1, 2, 0], [1, 9, 1], [2, 5, 0], [4, 1, 0], [5, 7, 1], [6, 3, 0], [6, 11, 2], [8, 4, 0], [9, 2, 1], [11, 6, 0], [12, 8, 0], [13, 1, 1]].map(([d, h, k]) => ({ timestamp: ago(d, h), method: k === 1 ? "google.com" : "password", ...[{ browser: "Chrome", os: "macOS", device: "Desktop" }, { browser: "Safari", os: "iOS", device: "Mobile" }, { browser: "Firefox", os: "Windows", device: "Desktop" }][k] }))] });
  let s; try { s = JSON.parse(sessionStorage.getItem(K)); } catch { /* start again */ } s ||= start();
  const keep = () => sessionStorage.setItem(K, JSON.stringify(s)); keep();
  const end = () => { sessionStorage.removeItem(K); sessionStorage.removeItem("demo"); };
  return { onUser: (cb) => { queueMicrotask(() => cb(s.user)); return () => {}; }, user: () => s.user, signOut: async () => end(), resend: async () => {}, details: async () => s.doc, history: async () => s.log,
    async save({ name, photo, username }) { Object.assign(s.user, { name, photo }); s.doc.username = username; keep(); }, async password() { s.doc.passwordChangedAt = new Date().toISOString(); keep(); }, async remove() { end(); return true; } };
}
export const connect = async () => (isDemo() ? demo() : firebase());
