import { $, toast, flash, theme, busy, eyes, network, passwordTools } from "./ui.js";
import { connect, explain, wrongLogin } from "./backend.js";
import { pattern } from "./pattern.js";

theme(); eyes(); network(); flash.show();
sessionStorage.removeItem("demo");
const art = pattern($("art"), { colors: ["#8fd8bf", "#b8a2f0", "#f2f0d8", "#ff9374"], cx: 0.62, cy: 0.4, size: 0.62 });
const validEmail = (v) => /^\S+@\S+\.\S+$/.test(v);

/* ---------- views, kept in the address so Back works ---------- */
const VIEWS = {
  signin: ["Sign in", "Welcome back.", 'New here? <a href="#create">Create an account</a>'],
  create: ["Create your account", "We will email you a link to confirm it.", 'Already have an account? <a href="#signin">Sign in</a>'],
  reset: ["Reset your password", "Enter your email and we will send you a link.", '<a href="#signin">Back to sign in</a>'],
};
let redraw = () => {};
function show(first) {
  const v = VIEWS[location.hash.slice(1)] ? location.hash.slice(1) : "signin";
  for (const k in VIEWS) $(k).hidden = k !== v;
  $("done").hidden = true; $("others").hidden = v === "reset"; $("demoBox").hidden = v !== "signin"; $("swap").hidden = false;
  [$("title").textContent, $("lead").textContent, $("swap").innerHTML] = VIEWS[v]; document.title = "AuthFlow: " + VIEWS[v][0].toLowerCase();
  document.querySelectorAll(".error").forEach((e) => (e.textContent = "")); $("caps").hidden = true;
  const seed = $("newEmail").value || $("email").value; if (v === "create") redraw(); else art.rich(0.45);
  if (v === "reset" && !$("resetEmail").value) $("resetEmail").value = seed;
  if (!first && matchMedia("(hover: hover)").matches) $(v).querySelector("input").focus();
}
function done(title, text) { for (const k in VIEWS) $(k).hidden = true; for (const k of ["others", "demoBox", "swap"]) $(k).hidden = true; $("title").textContent = title; $("lead").textContent = ""; $("doneText").textContent = text; $("done").hidden = false; }
addEventListener("hashchange", () => show()); show(true);
$("done").querySelector("a").onclick = (e) => { if (!location.hash || location.hash === "#signin") { e.preventDefault(); show(); } };

for (const id of ["email", "newEmail", "resetEmail"]) $(id).addEventListener("input", (e) => art.seed(validEmail(e.target.value) ? e.target.value.trim().toLowerCase() : ""));
redraw = passwordTools("newPass", (s) => { if (!$("create").hidden) art.rich(s.score ? 0.12 + 0.88 * s.rich : 0.12); }); show(true);
addEventListener("keydown", caps); addEventListener("keyup", caps);
function caps(e) { if (e.getModifierState) $("caps").hidden = !(e.getModifierState("CapsLock") && document.activeElement?.closest?.(".pw")); }

/* ---------- Firebase loads in the background; the demo works without it ---------- */
let working = false;
const ready = connect().then((b) => { b.onUser((u) => { if (u && !working && (u.method !== "password" || u.verified)) location.replace("dashboard.html"); }); return b; });
ready.catch(() => {});
const go = () => location.assign("dashboard.html");
async function run(btn, errorBox, fn) {
  errorBox.textContent = ""; working = true;
  await busy(btn, async () => { let b; try { b = await ready; } catch { errorBox.textContent = "Could not reach the sign-in service. Reload the page to try again."; return; }
    try { await fn(b); } catch (e) { fn.onError?.(e); errorBox.textContent ||= explain(e); } });
  working = false;
}
const bad = (box, input, text) => { box.textContent = text; input.setAttribute("aria-invalid", "true"); input.focus(); input.addEventListener("input", () => input.removeAttribute("aria-invalid"), { once: true }); };

/* ---------- a short pause after 5 wrong passwords, kept across reloads ---------- */
const tries = { get: () => JSON.parse(sessionStorage.getItem("tries") || '{"n":0,"until":0}'), set: (v) => sessionStorage.setItem("tries", JSON.stringify(v)) };
let tick; function cool() {
  clearInterval(tick); const btn = $("signin").querySelector("[type=submit]");
  const f = () => { const left = Math.ceil((tries.get().until - Date.now()) / 1000); if (left > 0) { btn.disabled = true; btn.textContent = `Try again in ${left}s`; } else { clearInterval(tick); btn.textContent = "Sign in"; if (btn.getAttribute("aria-busy") !== "true") btn.disabled = false; } };
  f(); tick = setInterval(f, 500);
}
if (tries.get().until > Date.now()) cool();

$("signin").onsubmit = async (e) => {
  e.preventDefault(); const box = $("signinError"), email = $("email").value.trim(), pass = $("pass").value;
  if (tries.get().until > Date.now()) return;
  if (!validEmail(email)) return bad(box, $("email"), "Enter a valid email address."); if (!pass) return bad(box, $("pass"), "Enter your password.");
  const fn = async (b) => { const r = await b.signIn(email, pass, $("remember").checked); tries.set({ n: 0, until: 0 }); if (r.verify) return done("Confirm your email", `We sent a link to ${email}. Open it, then sign in.`); go(); };
  fn.onError = (err) => { if (!wrongLogin(err)) return; const n = tries.get().n + 1; if (n >= 5) { tries.set({ n: 0, until: Date.now() + 30000 }); box.textContent = "Five wrong tries. Wait 30 seconds, or reset your password."; } else { tries.set({ n, until: 0 }); if (n >= 3) box.textContent = `The email or password is not right. ${5 - n} ${n === 4 ? "try" : "tries"} left before a short pause.`; } };
  await run($("signin").querySelector("[type=submit]"), box, fn); if (tries.get().until > Date.now()) cool();
};
$("create").onsubmit = (e) => {
  e.preventDefault(); const box = $("createError"), email = $("newEmail").value.trim(), pass = $("newPass").value;
  if (!validEmail(email)) return bad(box, $("newEmail"), "Enter a valid email address."); if (pass.length < 8) return bad(box, $("newPass"), "Use at least 8 characters.");
  run($("create").querySelector("[type=submit]"), box, async (b) => { await b.signUp($("name").value.trim(), email, pass); $("newPass").value = ""; done("Check your email", `Account created. We sent a link to ${email}. Open it, then sign in.`); });
};
$("reset").onsubmit = (e) => {
  e.preventDefault(); const box = $("resetError"), email = $("resetEmail").value.trim(); if (!validEmail(email)) return bad(box, $("resetEmail"), "Enter a valid email address.");
  run($("reset").querySelector("[type=submit]"), box, async (b) => { await b.reset(email); done("Check your email", `If ${email} has an account, a reset link is on its way. Look in spam too.`); });
};
$("google").onclick = () => run($("google"), $("create").hidden ? $("signinError") : $("createError"), async (b) => { await b.google(); go(); });
$("demo").onclick = () => { sessionStorage.setItem("demo", "1"); go(); };
if ("serviceWorker" in navigator) navigator.serviceWorker.register("sw.js").catch(() => {});
