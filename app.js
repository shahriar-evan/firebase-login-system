import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.0/firebase-app.js";
import {
  getAuth,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  signOut,
  GoogleAuthProvider,
  signInWithPopup,
  onAuthStateChanged,
  setPersistence,
  browserLocalPersistence,
  browserSessionPersistence
} from "https://www.gstatic.com/firebasejs/10.12.0/firebase-auth.js";

// 🔥 Firebase Config
const firebaseConfig = {
  apiKey: "AIzaSyDnB4OjNWKQPgFCiy9Uf_Kr8FBOeOhkib0",
  authDomain: "login-system-fccb1.firebaseapp.com",
  projectId: "login-system-fccb1",
  storageBucket: "login-system-fccb1.firebasestorage.app",
  messagingSenderId: "1019662868923",
  appId: "1:1019662868923:web:f57fe56dc6b1e72c35649e"
};

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);

// ✨ Loader Helpers
function showLoader() {
  document.getElementById('loader')?.classList.add('active');
}
function hideLoader() {
  document.getElementById('loader')?.classList.remove('active');
}

// ✅ SIGNUP
window.signup = function () {
  const email = document.getElementById("email").value;
  const pass  = document.getElementById("password").value;

  if (!email || !pass) return alert("Fill all fields");

  showLoader();
  createUserWithEmailAndPassword(auth, email, pass)
    .then(() => alert("Account created ✅"))
    .catch(err => alert(err.message))
    .finally(() => hideLoader());
};

// ✅ LOGIN (with 🔐 Remember Me)
window.login = function () {
  const email      = document.getElementById("email").value;
  const pass       = document.getElementById("password").value;
  const rememberMe = document.getElementById("rememberMe")?.checked;

  showLoader();

  const persistence = rememberMe ? browserLocalPersistence : browserSessionPersistence;

  setPersistence(auth, persistence)
    .then(() => signInWithEmailAndPassword(auth, email, pass))
    .then(() => window.location.href = "dashboard.html")
    .catch(err => {
      alert(err.message);
      hideLoader();
    });
};

// ✅ GOOGLE LOGIN
window.googleLogin = function () {
  const provider = new GoogleAuthProvider();
  showLoader();

  signInWithPopup(auth, provider)
    .then(() => window.location.href = "dashboard.html")
    .catch(err => {
      alert(err.message);
      hideLoader();
    });
};

// ✅ LOGOUT
window.logout = function () {
  showLoader();
  signOut(auth).then(() => window.location.href = "index.html");
};

// ✅ AUTH STATE — Page Protection + User Data
onAuthStateChanged(auth, (user) => {

  if (window.location.pathname.includes("dashboard")) {
    if (!user) {
      window.location.href = "index.html";
      return;
    }

    hideLoader();

    // Email
    const emailEl = document.getElementById("userEmail");
    if (emailEl) emailEl.innerText = user.email;

    // Display Name
    const nameEl = document.getElementById("userName");
    if (nameEl) nameEl.innerText = user.displayName || '';

    // 👤 Profile Photo
    const photoEl  = document.getElementById("userPhoto");
    const avatarEl = document.getElementById("userAvatar");

    if (user.photoURL && photoEl) {
      photoEl.src = user.photoURL;
      photoEl.style.display = "block";
      if (avatarEl) avatarEl.style.display = "none";
    } else {
      if (avatarEl) avatarEl.style.display = "block";
      if (photoEl)  photoEl.style.display  = "none";
    }
  }

});