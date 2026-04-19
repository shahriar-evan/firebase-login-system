/* ================================================================
   app.js — AuthFlow Premium Firebase Auth
   Features: Email/Password · Google · GitHub · Facebook
             Email Verification · Reset Password · Rate Limiting
             Firestore User Storage · Login History · Session Timeout
             Device Detection · Account Delete · Data Export
             Offline Detection · Multi-step Signup · Username System
             Auto-redirect · PWA Service Worker Registration
   ================================================================ */

import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.0/firebase-app.js";

import {
  getAuth,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  signOut,
  GoogleAuthProvider,
  GithubAuthProvider,
  FacebookAuthProvider,
  signInWithPopup,
  onAuthStateChanged,
  setPersistence,
  browserLocalPersistence,
  browserSessionPersistence,
  sendEmailVerification,
  sendPasswordResetEmail,
  updateProfile,
  deleteUser,
} from "https://www.gstatic.com/firebasejs/10.12.0/firebase-auth.js";

import {
  getFirestore,
  doc,
  setDoc,
  getDoc,
  collection,
  addDoc,
  getDocs,
  query,
  orderBy,
  limit,
  where,
  deleteDoc,
} from "https://www.gstatic.com/firebasejs/10.12.0/firebase-firestore.js";

/* ── Firebase Config ──────────────────────────────────────────── */
const firebaseConfig = {
  apiKey:            "AIzaSyDnB4OjNWKQPgFCiy9Uf_Kr8FBOeOhkib0",
  authDomain:        "login-system-fccb1.firebaseapp.com",
  projectId:         "login-system-fccb1",
  storageBucket:     "login-system-fccb1.firebasestorage.app",
  messagingSenderId: "1019662868923",
  appId:             "1:1019662868923:web:f57fe56dc6b1e72c35649e",
};

const app  = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db   = getFirestore(app);

/* ================================================================
   PWA — Register Service Worker (optional, requires sw.js)
   ================================================================ */
if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('sw.js')
      .then(reg  => console.log('[SW] Registered:', reg.scope))
      .catch(err => console.warn('[SW] Registration skipped:', err.message));
  });
}

/* ================================================================
   RATE LIMITING — blocks login after 5 failed attempts for 30s
   ================================================================ */
let loginAttempts = 0;
let lockoutUntil  = null;
const MAX_ATTEMPTS = 5;
const LOCKOUT_MS   = 30_000; // 30 seconds

function isRateLimited() {
  if (lockoutUntil && Date.now() < lockoutUntil) {
    const secs = Math.ceil((lockoutUntil - Date.now()) / 1000);
    showToast(`Too many attempts. Try again in ${secs}s`, 'error');
    return true;
  }
  if (lockoutUntil && Date.now() >= lockoutUntil) {
    loginAttempts = 0;
    lockoutUntil  = null;
  }
  return false;
}

function recordFailedAttempt() {
  loginAttempts++;
  if (loginAttempts >= MAX_ATTEMPTS) {
    lockoutUntil = Date.now() + LOCKOUT_MS;
    showToast('Account locked for 30 seconds after too many failed attempts.', 'error');
    // Disable login button visually
    const btn = document.getElementById('loginBtn');
    if (btn) {
      btn.disabled = true;
      setTimeout(() => { btn.disabled = false; }, LOCKOUT_MS);
    }
  } else {
    const remaining = MAX_ATTEMPTS - loginAttempts;
    showToast(`Incorrect credentials. ${remaining} attempt${remaining > 1 ? 's' : ''} remaining.`, 'warning');
  }
}

/* ================================================================
   FRIENDLY ERROR MESSAGES
   ================================================================ */
function getErrorMsg(code) {
  const map = {
    'auth/user-not-found':                              'No account found with this email.',
    'auth/wrong-password':                              'Incorrect password. Please try again.',
    'auth/email-already-in-use':                        'This email is already registered. Try signing in.',
    'auth/weak-password':                               'Password must be at least 6 characters.',
    'auth/invalid-email':                               'Please enter a valid email address.',
    'auth/too-many-requests':                           'Too many requests. Account temporarily locked.',
    'auth/network-request-failed':                      'Network error. Please check your connection.',
    'auth/popup-closed-by-user':                        'Sign-in popup was closed before completing.',
    'auth/popup-blocked':                               'Popup blocked by browser. Please allow popups.',
    'auth/account-exists-with-different-credential':    'An account already exists with this email using a different sign-in method.',
    'auth/invalid-credential':                          'Invalid credentials. Please check and try again.',
    'auth/operation-not-allowed':                       'This sign-in method is not enabled.',
    'auth/requires-recent-login':                       'Please sign out and sign in again to continue.',
    'auth/cancelled-popup-request':                     'Only one popup may be open at a time.',
    'auth/credential-already-in-use':                   'This account is already linked to another user.',
  };
  return map[code] || 'Something went wrong. Please try again.';
}

/* ================================================================
   TOAST NOTIFICATIONS
   ================================================================ */
window.showToast = function (message, type = 'info') {
  const container = document.getElementById('toastContainer');
  if (!container) return;

  const icons = { success: '✅', error: '❌', info: 'ℹ️', warning: '⚠️' };

  const toast = document.createElement('div');
  toast.className = `toast toast-${type}`;
  toast.innerHTML = `<span class="toast-icon">${icons[type] || 'ℹ️'}</span><span>${message}</span>`;
  container.appendChild(toast);

  // Animate in (double rAF ensures transition fires)
  requestAnimationFrame(() => requestAnimationFrame(() => toast.classList.add('show')));

  // Auto-dismiss after 3.5 seconds
  setTimeout(() => {
    toast.classList.remove('show');
    setTimeout(() => toast.remove(), 420);
  }, 3500);
};

/* ================================================================
   LOADER HELPERS
   ================================================================ */
function showLoader() {
  document.getElementById('loader')?.classList.add('active');
}
function hideLoader() {
  document.getElementById('loader')?.classList.remove('active');
}

/* ================================================================
   OFFLINE DETECTION — disables auth buttons when offline
   ================================================================ */
function initOfflineDetection() {
  const banner = document.getElementById('offlineBanner');

  const update = () => {
    const isOffline = !navigator.onLine;

    // Show/hide banner
    if (banner) banner.classList.toggle('visible', isOffline);

    // Disable all auth action buttons when offline
    document.querySelectorAll(
      '.btn-primary, .social-btn, .btn-logout, .btn-save, .btn-danger, .btn-export'
    ).forEach(btn => {
      btn.disabled = isOffline;
    });

    if (isOffline) {
      showToast('You are offline. Please check your connection.', 'warning');
    }
  };

  window.addEventListener('online',  update);
  window.addEventListener('offline', update);
  update(); // Check immediately on page load
}

/* ================================================================
   DEVICE / BROWSER DETECTION
   ================================================================ */
function detectDeviceInfo() {
  const ua = navigator.userAgent;
  let browser = 'Unknown';
  let os      = 'Unknown';
  let device  = 'Desktop';

  // Browser
  if      (/Chrome/.test(ua)  && !/Edg/.test(ua) && !/OPR/.test(ua)) browser = 'Chrome';
  else if (/Firefox/.test(ua))                                          browser = 'Firefox';
  else if (/Safari/.test(ua)  && !/Chrome/.test(ua))                   browser = 'Safari';
  else if (/Edg/.test(ua))                                              browser = 'Edge';
  else if (/OPR|Opera/.test(ua))                                        browser = 'Opera';

  // OS & Device type
  if      (/Windows/.test(ua))                     { os = 'Windows';  }
  else if (/Macintosh/.test(ua))                   { os = 'macOS';    }
  else if (/Linux/.test(ua) && !/Android/.test(ua)){ os = 'Linux';    }
  else if (/Android/.test(ua))                     { os = 'Android';  device = 'Mobile'; }
  else if (/iPad/.test(ua))                        { os = 'iOS';      device = 'Tablet'; }
  else if (/iPhone/.test(ua))                      { os = 'iOS';      device = 'Mobile'; }

  return {
    browser,
    os,
    device,
    screen: `${screen.width}×${screen.height}`,
  };
}

/* ================================================================
   SESSION TIMEOUT — auto-logout after 15 min of inactivity
   ================================================================ */
const INACTIVITY_WARN_MS   = 13 * 60 * 1000; // Warn  at 13 minutes
const INACTIVITY_LOGOUT_MS = 15 * 60 * 1000; // Logout at 15 minutes

let activityWarningTimer;
let activityLogoutTimer;
let warningToastShown = false;

function resetActivityTimers() {
  clearTimeout(activityWarningTimer);
  clearTimeout(activityLogoutTimer);
  warningToastShown = false;

  // Show warning toast at 13 minutes
  activityWarningTimer = setTimeout(() => {
    if (!warningToastShown) {
      showToast('⚠️ You will be signed out in 2 minutes due to inactivity.', 'warning');
      warningToastShown = true;
    }
  }, INACTIVITY_WARN_MS);

  // Auto-logout at 15 minutes
  activityLogoutTimer = setTimeout(async () => {
    try {
      await signOut(auth);
      localStorage.setItem('logoutReason', 'inactivity');
      window.location.href = 'index.html';
    } catch (err) {
      console.error('[Inactivity Logout Error]', err);
    }
  }, INACTIVITY_LOGOUT_MS);
}

function initActivityTracker() {
  const events = ['mousemove', 'keydown', 'click', 'touchstart', 'scroll'];
  events.forEach(e => document.addEventListener(e, resetActivityTimers, { passive: true }));
  resetActivityTimers(); // Start the timers immediately
}

/* ================================================================
   FIRESTORE HELPERS
   ================================================================ */

/**
 * Create or update user document in Firestore.
 * On first login, sets all fields; on subsequent logins, only updates lastLogin.
 */
async function saveUserToFirestore(user, username = '', method = 'password') {
  try {
    const userRef  = doc(db, 'users', user.uid);
    const userSnap = await getDoc(userRef);
    const now      = new Date().toISOString();

    if (!userSnap.exists()) {
      // First time — create full document
      await setDoc(userRef, {
        uid:         user.uid,
        email:       user.email || '',
        displayName: user.displayName || '',
        username:    username.toLowerCase() || '',
        photoURL:    user.photoURL || '',
        provider:    method,
        createdAt:   now,
        lastLogin:   now,
      });
    } else {
      // Subsequent login — just update lastLogin
      await setDoc(userRef, { lastLogin: now }, { merge: true });
    }

    // Always record a login history entry
    await saveLoginHistory(user.uid, method);
  } catch (err) {
    console.error('[Firestore saveUserToFirestore Error]', err);
  }
}

/**
 * Append a login event to the user's loginHistory subcollection.
 */
async function saveLoginHistory(uid, method) {
  try {
    const info    = detectDeviceInfo();
    const histRef = collection(db, 'users', uid, 'loginHistory');
    await addDoc(histRef, {
      timestamp: new Date().toISOString(),
      browser:   info.browser,
      os:        info.os,
      device:    info.device,
      method,
    });
  } catch (err) {
    console.error('[Firestore saveLoginHistory Error]', err);
  }
}

/**
 * Load the last 5 login history entries and render them in the dashboard.
 */
async function loadLoginHistory(uid) {
  try {
    const histRef = collection(db, 'users', uid, 'loginHistory');
    const q       = query(histRef, orderBy('timestamp', 'desc'), limit(5));
    const snap    = await getDocs(q);

    const listEl = document.getElementById('loginHistoryList');
    if (!listEl) return;

    if (snap.empty) {
      listEl.innerHTML = '<p class="no-history">No login history recorded yet.</p>';
      return;
    }

    const methodIcons = {
      'google.com':   '🔵',
      'github.com':   '⚫',
      'facebook.com': '🔷',
      'password':     '🔑',
    };

    listEl.innerHTML = snap.docs.map(d => {
      const data   = d.data();
      const icon   = methodIcons[data.method] || '🔐';
      const date   = (() => {
        try {
          return new Date(data.timestamp).toLocaleString(undefined, {
            dateStyle: 'medium',
            timeStyle: 'short',
          });
        } catch {
          return data.timestamp;
        }
      })();
      return `
        <div class="history-item">
          <div class="history-icon">${icon}</div>
          <div class="history-info">
            <div class="history-date">${date}</div>
            <div class="history-detail">${data.browser} · ${data.os} · ${data.device}</div>
          </div>
        </div>
      `;
    }).join('');
  } catch (err) {
    console.error('[loadLoginHistory Error]', err);
  }
}

/**
 * Check if a username is available in Firestore.
 * Returns true if available, false if taken.
 */
async function checkUsernameAvailability(username) {
  if (!username || username.length < 3) return false;
  try {
    const usersRef = collection(db, 'users');
    const q        = query(usersRef, where('username', '==', username.toLowerCase()));
    const snap     = await getDocs(q);
    return snap.empty; // empty = username not taken
  } catch {
    return true; // Allow on Firestore error (fails open)
  }
}

/* ================================================================
   MULTI-STEP SIGNUP — Step 2 transition (Step 1 is in index.html)
   ================================================================ */
window.goToStep2 = function () {
  const email = document.getElementById('signupEmail')?.value.trim() || '';
  const pass  = document.getElementById('signupPassword')?.value     || '';
  const conf  = document.getElementById('signupConfirm')?.value      || '';

  // Validate step 1 fields before advancing
  if (!email || !pass)              return showToast('Please fill in all required fields.', 'error');
  if (!/^\S+@\S+\.\S+$/.test(email)) return showToast('Please enter a valid email address.', 'error');
  if (pass.length < 6)              return showToast('Password must be at least 6 characters.', 'error');
  if (pass !== conf)                return showToast('Passwords do not match.', 'error');

  // Advance to step 2
  document.getElementById('signupStep1').classList.add('hidden');
  document.getElementById('signupStep2').classList.remove('hidden');

  // Update step indicator
  const dot1  = document.getElementById('stepDot1');
  const dot2  = document.getElementById('stepDot2');
  const fill  = document.getElementById('stepTrackFill');
  const lbl1  = document.getElementById('stepLabel1');
  const lbl2  = document.getElementById('stepLabel2');
  if (dot1)  { dot1.className = 'step-dot done'; }
  if (dot2)  { dot2.className = 'step-dot active'; }
  if (fill)  { fill.style.width = '100%'; }
  if (lbl1)  { lbl1.classList.remove('active'); }
  if (lbl2)  { lbl2.classList.add('active'); }

  // Auto-focus username field
  setTimeout(() => document.getElementById('signupUsername')?.focus(), 120);
};

/* ================================================================
   SIGN UP — creates account, sends verification email
   ================================================================ */
window.signup = async function () {
  const name     = document.getElementById('signupName')?.value.trim()            || '';
  const email    = document.getElementById('signupEmail')?.value.trim()           || '';
  const pass     = document.getElementById('signupPassword')?.value               || '';
  const conf     = document.getElementById('signupConfirm')?.value                || '';
  const username = document.getElementById('signupUsername')?.value.trim()        || '';
  const terms    = document.getElementById('termsCheck')?.checked                 || false;

  // ── Validation ──────────────────────────────────────────────
  if (!email || !pass)               return showToast('Please fill in all required fields.', 'error');
  if (pass !== conf)                 return showToast('Passwords do not match.', 'error');
  if (pass.length < 6)               return showToast('Password must be at least 6 characters.', 'error');
  if (!/^\S+@\S+\.\S+$/.test(email)) return showToast('Please enter a valid email address.', 'error');
  if (!terms)                        return showToast('Please accept the Terms & Privacy Policy to continue.', 'error');

  // ── Username validation (if provided) ───────────────────────
  if (username) {
    if (username.length < 3 || username.length > 20 || !/^[a-z0-9_]+$/i.test(username)) {
      return showToast('Username: 3–20 characters, letters/numbers/underscores only.', 'error');
    }
    showLoader();
    const available = await checkUsernameAvailability(username);
    if (!available) {
      hideLoader();
      return showToast('Username is already taken. Please choose another.', 'error');
    }
  } else {
    showLoader();
  }

  try {
    // Create account
    const cred = await createUserWithEmailAndPassword(auth, email, pass);

    // Set display name if provided
    if (name) await updateProfile(cred.user, { displayName: name });

    // Send email verification
    await sendEmailVerification(cred.user);

    // Save to Firestore before signing out
    await saveUserToFirestore(cred.user, username, 'password');

    // Sign out so they must verify before accessing dashboard
    await signOut(auth);

    showToast('Account created! ✅ Check your email to verify before signing in.', 'success');

    // Switch back to login tab
    if (typeof switchTab === 'function') switchTab('login');

  } catch (err) {
    console.error('[Signup Error]', err.code, err.message);
    showToast(getErrorMsg(err.code), 'error');
  } finally {
    hideLoader();
  }
};

/* ================================================================
   LOGIN — email/password with Remember Me & email verification gate
   ================================================================ */
window.login = async function () {
  if (isRateLimited()) return;

  const email      = document.getElementById('loginEmail')?.value.trim() || '';
  const pass       = document.getElementById('loginPassword')?.value     || '';
  const rememberMe = document.getElementById('rememberMe')?.checked      || false;

  if (!email || !pass) return showToast('Please enter your email and password.', 'error');

  showLoader();
  try {
    // Set persistence based on Remember Me toggle
    const persistence = rememberMe ? browserLocalPersistence : browserSessionPersistence;
    await setPersistence(auth, persistence);

    const cred = await signInWithEmailAndPassword(auth, email, pass);

    // ⛔ Block unverified email/password accounts
    if (!cred.user.emailVerified) {
      await signOut(auth);
      hideLoader();
      showToast('Please verify your email before signing in. Check your inbox.', 'warning');
      return;
    }

    // Save to Firestore + login history
    await saveUserToFirestore(cred.user, '', 'password');
    localStorage.setItem('lastLogin', new Date().toISOString());

    // Reset rate limiter on success
    loginAttempts = 0;
    lockoutUntil  = null;

    window.location.href = 'dashboard.html';

  } catch (err) {
    console.error('[Login Error]', err.code, err.message);
    recordFailedAttempt();
    hideLoader();
  }
};

/* ================================================================
   GOOGLE LOGIN
   ================================================================ */
window.googleLogin = async function () {
  showLoader();
  try {
    const cred = await signInWithPopup(auth, new GoogleAuthProvider());
    await saveUserToFirestore(cred.user, '', 'google.com');
    localStorage.setItem('lastLogin', new Date().toISOString());
    window.location.href = 'dashboard.html';
  } catch (err) {
    console.error('[Google Login Error]', err.code, err.message);
    showToast(getErrorMsg(err.code), 'error');
    hideLoader();
  }
};

/* ================================================================
   GITHUB LOGIN
   NOTE: Enable GitHub provider in Firebase Console →
         Authentication → Sign-in method → GitHub
   ================================================================ */
window.githubLogin = async function () {
  showLoader();
  try {
    const cred = await signInWithPopup(auth, new GithubAuthProvider());
    await saveUserToFirestore(cred.user, '', 'github.com');
    localStorage.setItem('lastLogin', new Date().toISOString());
    window.location.href = 'dashboard.html';
  } catch (err) {
    console.error('[GitHub Login Error]', err.code, err.message);
    showToast(getErrorMsg(err.code), 'error');
    hideLoader();
  }
};

/* ================================================================
   FACEBOOK LOGIN
   NOTE: Enable Facebook provider in Firebase Console →
         Authentication → Sign-in method → Facebook
         You also need a Facebook App ID & Secret.
   ================================================================ */
window.facebookLogin = async function () {
  showLoader();
  try {
    const cred = await signInWithPopup(auth, new FacebookAuthProvider());
    await saveUserToFirestore(cred.user, '', 'facebook.com');
    localStorage.setItem('lastLogin', new Date().toISOString());
    window.location.href = 'dashboard.html';
  } catch (err) {
    console.error('[Facebook Login Error]', err.code, err.message);
    showToast(getErrorMsg(err.code), 'error');
    hideLoader();
  }
};

/* ================================================================
   RESET PASSWORD — sends Firebase password-reset email
   ================================================================ */
window.resetPassword = async function () {
  const email = document.getElementById('resetEmail')?.value.trim() || '';

  if (!email)                          return showToast('Please enter your email address.', 'error');
  if (!/^\S+@\S+\.\S+$/.test(email))  return showToast('Please enter a valid email address.', 'error');

  showLoader();
  try {
    await sendPasswordResetEmail(auth, email);
    showToast('Password reset email sent! Check your inbox (and spam folder).', 'success');
    if (typeof switchView === 'function') switchView('login');
  } catch (err) {
    console.error('[Reset Password Error]', err.code, err.message);
    showToast(getErrorMsg(err.code), 'error');
  } finally {
    hideLoader();
  }
};

/* ================================================================
   LOGOUT — clears session and redirects with back-nav prevention
   ================================================================ */
window.logout = async function () {
  showLoader();
  try {
    await signOut(auth);
    // Replace current history entry so back button goes to login, not dashboard
    window.location.replace('index.html');
  } catch (err) {
    console.error('[Logout Error]', err.code, err.message);
    showToast(getErrorMsg(err.code), 'error');
    hideLoader();
  }
};

/* ================================================================
   UPDATE PROFILE — display name & photo URL (Auth + Firestore)
   ================================================================ */
window.updateUserProfile = async function () {
  const user = auth.currentUser;
  if (!user) return showToast('Not signed in.', 'error');

  const newName  = document.getElementById('updateName')?.value.trim()  || '';
  const newPhoto = document.getElementById('updatePhoto')?.value.trim() || '';

  if (!newName && !newPhoto) {
    return showToast('Enter a new name or photo URL to update.', 'warning');
  }

  showLoader();
  try {
    const updates = {};
    if (newName)  updates.displayName = newName;
    if (newPhoto) updates.photoURL    = newPhoto;

    // Update Firebase Auth profile
    await updateProfile(user, updates);

    // Sync to Firestore
    await setDoc(doc(db, 'users', user.uid), updates, { merge: true });

    // Update dashboard UI immediately
    if (newName) {
      const nameEl = document.getElementById('userName');
      if (nameEl) nameEl.textContent = newName;
    }
    if (newPhoto) {
      const photoEl  = document.getElementById('userPhoto');
      const avatarEl = document.getElementById('userAvatar');
      if (photoEl) {
        photoEl.src           = newPhoto;
        photoEl.style.display = 'block';
        if (avatarEl) avatarEl.style.display = 'none';
      }
    }

    // Clear inputs
    const nameInput  = document.getElementById('updateName');
    const photoInput = document.getElementById('updatePhoto');
    if (nameInput)  nameInput.value  = '';
    if (photoInput) photoInput.value = '';

    showToast('Profile updated successfully! ✅', 'success');
  } catch (err) {
    console.error('[Update Profile Error]', err.code, err.message);
    showToast(getErrorMsg(err.code), 'error');
  } finally {
    hideLoader();
  }
};

/* ================================================================
   RESEND VERIFICATION EMAIL
   ================================================================ */
window.resendVerification = async function () {
  const user = auth.currentUser;
  if (!user) return;
  showLoader();
  try {
    await sendEmailVerification(user);
    showToast('Verification email sent! Please check your inbox.', 'success');
  } catch (err) {
    console.error('[Resend Verification Error]', err.code, err.message);
    showToast(getErrorMsg(err.code), 'error');
  } finally {
    hideLoader();
  }
};

/* ================================================================
   DELETE ACCOUNT — modal → confirmation → delete Auth + Firestore
   ================================================================ */
window.deleteAccount = function () {
  document.getElementById('deleteModal')?.classList.remove('hidden');
};

window.closeDeleteModal = function () {
  document.getElementById('deleteModal')?.classList.add('hidden');
};

window.confirmDeleteAccount = async function () {
  const user = auth.currentUser;
  if (!user) return;

  window.closeDeleteModal();
  showLoader();

  try {
    // Delete Firestore user document
    // Note: loginHistory subcollection must be batch-deleted separately in production
    await deleteDoc(doc(db, 'users', user.uid));

    // Delete Firebase Auth account
    await deleteUser(user);

    localStorage.removeItem('lastLogin');
    localStorage.removeItem('logoutReason');

    showToast('Your account has been permanently deleted.', 'success');
    window.location.replace('index.html');

  } catch (err) {
    console.error('[Delete Account Error]', err.code, err.message);
    hideLoader();

    if (err.code === 'auth/requires-recent-login') {
      showToast('For security, please sign out and sign in again, then try deleting your account.', 'warning');
    } else {
      showToast(getErrorMsg(err.code), 'error');
    }
  }
};

/* ================================================================
   EXPORT USER DATA — downloads a JSON file with all user info
   ================================================================ */
window.exportUserData = async function () {
  const user = auth.currentUser;
  if (!user) return showToast('Not signed in.', 'error');

  showLoader();
  try {
    // Fetch Firestore document
    const userSnap = await getDoc(doc(db, 'users', user.uid));
    const fsData   = userSnap.exists() ? userSnap.data() : {};

    // Fetch login history
    const histSnap = await getDocs(
      query(collection(db, 'users', user.uid, 'loginHistory'), orderBy('timestamp', 'desc'), limit(50))
    );
    const history = histSnap.docs.map(d => d.data());

    // Combine Auth + Firestore + history
    const exportData = {
      exportedAt: new Date().toISOString(),
      profile: {
        uid:           user.uid,
        email:         user.email,
        displayName:   user.displayName,
        photoURL:      user.photoURL,
        emailVerified: user.emailVerified,
        ...fsData,
      },
      loginHistory: history,
    };

    // Trigger download
    const blob = new Blob([JSON.stringify(exportData, null, 2)], { type: 'application/json' });
    const url  = URL.createObjectURL(blob);
    const a    = Object.assign(document.createElement('a'), {
      href:     url,
      download: `authflow-data-${user.uid.slice(0, 8)}.json`,
    });
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);

    showToast('Your data has been exported successfully! ✅', 'success');
  } catch (err) {
    console.error('[Export Error]', err);
    showToast('Failed to export data. Please try again.', 'error');
  } finally {
    hideLoader();
  }
};

/* ================================================================
   AUTH STATE OBSERVER
   — Auto-redirect logged-in users from login → dashboard
   — Protects dashboard (unauthenticated → redirect to login)
   — Populates all dashboard UI, loads history, inits trackers
   ================================================================ */
onAuthStateChanged(auth, async (user) => {
  const onDashboard = window.location.pathname.includes('dashboard');
  const onIndex     = !onDashboard;

  /* ── Auto-redirect logged-in users from login page ── */
  if (onIndex && user) {
    const isEmailUser = user.providerData?.[0]?.providerId === 'password';
    // Only redirect email users if they are verified; social logins always redirect
    if (!isEmailUser || user.emailVerified) {
      window.location.replace('dashboard.html');
      return;
    }
  }

  /* ── Show inactivity logout message on login page ── */
  if (onIndex) {
    const reason = localStorage.getItem('logoutReason');
    if (reason === 'inactivity') {
      localStorage.removeItem('logoutReason');
      setTimeout(() => showToast('You were signed out due to inactivity.', 'info'), 400);
    }
    initOfflineDetection();
    return;
  }

  /* ── Dashboard: redirect if no user ── */
  if (onDashboard && !user) {
    window.location.replace('index.html');
    return;
  }

  /* ── Dashboard: user is authenticated — populate UI ── */
  hideLoader();

  // ── Save login data + history to Firestore ──────────────────
  const providerId   = user.providerData?.[0]?.providerId || 'password';
  await saveUserToFirestore(user, '', providerId);

  /* ── Display Name ──────────────────────────────────────────── */
  const nameEl = document.getElementById('userName');
  if (nameEl) nameEl.textContent = user.displayName || 'Welcome!';

  /* ── Email ─────────────────────────────────────────────────── */
  const emailEl = document.getElementById('userEmail');
  if (emailEl) emailEl.textContent = user.email || '';

  /* ── Profile Photo ─────────────────────────────────────────── */
  const photoEl  = document.getElementById('userPhoto');
  const avatarEl = document.getElementById('userAvatar');
  if (user.photoURL && photoEl) {
    photoEl.src           = user.photoURL;
    photoEl.style.display = 'block';
    if (avatarEl) avatarEl.style.display = 'none';
  } else {
    if (avatarEl) avatarEl.style.display = 'flex';
    if (photoEl)  photoEl.style.display  = 'none';
  }

  /* ── Email Verified Badge ──────────────────────────────────── */
  const verifiedEl = document.getElementById('verifiedBadge');
  if (verifiedEl) {
    if (user.emailVerified) {
      verifiedEl.className    = 'verified-badge';
      verifiedEl.innerHTML    = '✓ Verified';
      verifiedEl.style.cursor = 'default';
      verifiedEl.onclick      = null;
    } else {
      verifiedEl.className = 'unverified-badge';
      verifiedEl.innerHTML = '⚠ Not Verified — Click to resend';
      verifiedEl.onclick   = () => window.resendVerification();
    }
  }

  /* ── Auth Provider ─────────────────────────────────────────── */
  const providerMap = {
    'google.com':   '🔵 Google',
    'github.com':   '⚫ GitHub',
    'facebook.com': '🔷 Facebook',
    'password':     '🔑 Email / Password',
  };
  const providerName = providerMap[providerId] || providerId;
  const providerChip = document.getElementById('userProvider');
  if (providerChip) providerChip.textContent = providerName;

  const providerLabel = document.getElementById('providerLabel');
  if (providerLabel) {
    const shortMap = {
      'google.com': 'Google', 'github.com': 'GitHub',
      'facebook.com': 'Facebook', 'password': 'Email',
    };
    providerLabel.textContent = shortMap[providerId] || providerId;
  }

  /* ── Last Login Time ───────────────────────────────────────── */
  const lastLoginEl = document.getElementById('lastLogin');
  if (lastLoginEl) {
    const raw = localStorage.getItem('lastLogin');
    try {
      lastLoginEl.textContent = raw
        ? new Date(raw).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })
        : 'This session';
    } catch {
      lastLoginEl.textContent = 'This session';
    }
  }

  /* ── Email (stat card, truncated) ──────────────────────────── */
  const emailShortEl = document.getElementById('emailShort');
  if (emailShortEl) {
    const em = user.email || '';
    emailShortEl.textContent = em.length > 18 ? em.slice(0, 16) + '…' : em;
    emailShortEl.title       = em;
  }

  /* ── UID (truncated) ───────────────────────────────────────── */
  const uidEl = document.getElementById('uidShort');
  if (uidEl) {
    uidEl.textContent = user.uid ? user.uid.slice(0, 8) + '…' : '—';
    uidEl.title       = user.uid || '';
  }

  /* ── Device & Browser Info ─────────────────────────────────── */
  const info = detectDeviceInfo();
  const deviceBrowserEl = document.getElementById('deviceBrowser');
  const deviceOSEl      = document.getElementById('deviceOS');
  const deviceTypeEl    = document.getElementById('deviceType');
  const deviceScreenEl  = document.getElementById('deviceScreen');
  if (deviceBrowserEl) deviceBrowserEl.textContent = info.browser;
  if (deviceOSEl)      deviceOSEl.textContent      = info.os;
  if (deviceTypeEl)    deviceTypeEl.textContent     = info.device;
  if (deviceScreenEl)  deviceScreenEl.textContent   = info.screen;

  /* ── Login History ─────────────────────────────────────────── */
  await loadLoginHistory(user.uid);

  /* ── Session Timeout Tracker ───────────────────────────────── */
  initActivityTracker();

  /* ── Offline Detection ─────────────────────────────────────── */
  initOfflineDetection();
});