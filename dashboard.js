import { $, esc, local, toast, flash, theme, busy, eyes, network, passwordTools } from "./ui.js";
import { connect, explain, isDemo } from "./backend.js";
import { pattern } from "./pattern.js";

theme(); eyes(); network(); flash.show();
const demo = isDemo(); $("demoBar").hidden = !demo;
const seal = pattern($("seal"), { colors: ["#8fd8bf", "#b8a2f0", "#f2f0d8", "#ff9374"], cx: 0.5, cy: 0.5, size: 0.5, rich: 0.8, live: false });
const when = (t, o = { dateStyle: "medium", timeStyle: "short" }) => { const d = new Date(t); return isNaN(d) ? "Unknown" : d.toLocaleString("en-GB", o); };
const METHOD = { password: "Email and password", "google.com": "Google", "github.com": "GitHub", "facebook.com": "Facebook" };
let b, user, info = {}, log = null, leaving = false;
const leave = () => { leaving = true; location.replace("./"); };

try { b = await connect(); b.onUser((u) => { if (leaving) return; if (!u) return leave(); if (!user) { user = u; start(); } }); }
catch { $("uName").textContent = "Could not connect"; $("uEmail").textContent = "Check your internet, then reload this page."; }

async function start() {
  person(); $("app").setAttribute("aria-busy", "false"); idle.start();
  const [d, h] = await Promise.allSettled([b.details(), b.history()]);
  info = d.value || {}; log = h.status === "fulfilled" ? h.value : null; fill(); overview(); history();
}

function person() {
  $("uName").textContent = user.name || "Your account"; $("uEmail").textContent = user.email; $("uid").textContent = user.uid; $("since").textContent = when(user.created, { dateStyle: "long" });
  $("uTag").textContent = `${user.verified ? "Verified" : "Not verified"} · ${METHOD[user.method] || user.method}`; seal.seed(user.uid);
  const f = $("face"); f.textContent = (user.name || user.email || "?").trim()[0].toUpperCase();
  if (/^https:\/\//.test(user.photo)) { const i = new Image(); i.alt = ""; i.referrerPolicy = "no-referrer"; i.onload = () => f.replaceChildren(i); i.src = user.photo; }
  document.querySelectorAll(".acct").forEach((i) => (i.defaultValue = user.email));
  $("passForm").hidden = user.method !== "password"; $("googleNote").hidden = user.method === "password"; $("delPassBox").hidden = user.method !== "password";
}
function fill() { $("pName").value = user.name; $("pUser").value = info.username || ""; $("pPhoto").value = user.photo; }

function overview() {
  const age = info.passwordChangedAt && Math.floor((Date.now() - new Date(info.passwordChangedAt)) / 864e5), seen = new Set((log || []).map((l) => `${l.browser} on ${l.os}`)), idleMin = idle.minutes();
  const rows = [
    [user.verified, "Email confirmed", user.verified ? user.email : "Confirm it so you can recover your account.", user.verified ? "" : "resend"],
    user.method === "password" ? [age == null || age < 180, "Password", age == null ? "No change on record yet." : age < 1 ? "Changed today." : `Changed ${age} day${age > 1 ? "s" : ""} ago.`, "security"] : [true, "Google sign-in", "Protected by your Google account.", ""],
    [idleMin > 0, "Automatic sign-out", idleMin ? `On, after ${idleMin === 60 ? "1 hour" : idleMin + " minutes"}.` : "Off. Turn it on if you share this computer.", "security"],
    log && [seen.size <= 3, "Devices", seen.size ? [...seen].slice(0, 3).join(", ") + (seen.size > 3 ? ` and ${seen.size - 3} more` : "") : "None recorded yet.", "activity"],
  ].filter(Boolean), good = rows.filter((r) => r[0]).length;
  $("score").textContent = good === rows.length ? "Everything looks good." : `${rows.length - good} thing${rows.length - good > 1 ? "s" : ""} to look at.`;
  $("checks").innerHTML = rows.map(([ok, t, s, act]) => `<li class="${ok ? "ok" : "warn"}"><svg viewBox="0 0 24 24" aria-hidden="true">${ok ? '<path d="m6 12.500 4 4 8-9"/>' : '<path d="M12 6v7M12 17v.1"/>'}</svg><div><b>${t}</b><span>${esc(s)}</span></div>${act ? `<button class="link" type="button" data-go="${act}" aria-label="${act === "resend" ? "Send the confirmation email again" : "Review " + t.toLowerCase()}">${act === "resend" ? "Send link" : "Review"}</button>` : ""}</li>`).join("");
  if (!log) { $("total").textContent = "History could not be loaded. Reload to try again."; $("bars").innerHTML = ""; return; }
  const days = Array.from({ length: 14 }, (_, i) => { const d = new Date(); d.setHours(12, 0, 0, 0); d.setDate(d.getDate() - 13 + i); return { d, n: log.filter((l) => new Date(l.timestamp).toDateString() === d.toDateString()).length }; });
  const max = Math.max(1, ...days.map((x) => x.n)), sum = days.reduce((a, x) => a + x.n, 0);
  $("total").textContent = `${sum} sign-in${sum === 1 ? "" : "s"}${log.length ? ". Latest: " + when(log[0].timestamp) : ""}`;
  $("bars").innerHTML = days.map((x, i) => `<div title="${when(x.d, { dateStyle: "medium" })}: ${x.n}"><span class="sr">${when(x.d, { dateStyle: "medium" })}: ${x.n}</span><b aria-hidden="true">${x.n || ""}</b><i class="${x.n ? "" : "zero"}" style="height:${x.n ? (x.n / max) * 100 : 3}%"></i><small aria-hidden="true">${i % 2 ? x.d.getDate() : ""}</small></div>`).join("");
}
function history() {
  if (!log) { $("log").innerHTML = '<li class="none">History could not be loaded. Reload to try again.</li>'; return; }
  const name = (l) => `${l.browser} on ${l.os}`, sel = $("fDevice"), old = sel.value;
  sel.innerHTML = '<option value="">All devices</option>' + [...new Set(log.map(name))].map((n) => `<option>${esc(n)}</option>`).join(""); sel.value = old; if (sel.selectedIndex < 0) sel.value = "";
  const list = log.filter((l) => !sel.value || name(l) === sel.value);
  $("log").innerHTML = list.map((l) => `<li><svg viewBox="0 0 24 24" aria-hidden="true">${l.device === "Desktop" ? '<rect x="3" y="5" width="18" height="11.500" rx="1.500"/><path d="M8 20h8"/>' : '<rect x="7" y="3" width="10" height="18" rx="2"/><path d="M11 18h2"/>'}</svg><div><b>${esc(name(l))}</b><span>${esc(METHOD[l.method] || l.method)}</span></div>${l === log[0] ? '<em>Latest</em>' : ""}<time>${esc(when(l.timestamp))}</time></li>`).join("") || '<li class="none">No sign-ins recorded yet.</li>';
}
$("fDevice").onchange = history;

/* ---------- tabs ---------- */
const tabs = [...document.querySelectorAll("[role=tab]")];
function open(id, focus) { const t = $("t-" + id) || tabs[0]; tabs.forEach((x) => { const on = x === t; x.setAttribute("aria-selected", on); x.tabIndex = on ? 0 : -1; $(x.getAttribute("aria-controls")).hidden = !on; }); if (focus) t.focus(); }
tabs.forEach((t, i) => { t.onclick = () => { const id = t.getAttribute("aria-controls"); window.history.replaceState(null, "", "#" + id); open(id); }; t.onkeydown = (e) => { const k = { ArrowRight: 1, ArrowLeft: -1 }[e.key]; if (k) { const n = tabs[(i + k + tabs.length) % tabs.length]; n.click(); n.focus(); } }; });
open(location.hash.slice(1)); addEventListener("hashchange", () => open(location.hash.slice(1)));
document.addEventListener("click", (e) => { const g = e.target.closest("[data-go]"); if (!g) return; if (g.dataset.go === "resend") busy(g, () => b.resend().then(() => toast("Link sent. Check your inbox."), (x) => toast(explain(x), "bad"))); else { window.history.replaceState(null, "", "#" + g.dataset.go); open(g.dataset.go, true); } });

/* ---------- forms ---------- */
async function send(form, errId, fn) { const box = $(errId); box.textContent = ""; await busy(form.querySelector("[type=submit]"), async () => { try { await fn(); } catch (e) { box.textContent = e.code === "auth/invalid-credential" || e.code === "auth/wrong-password" ? "The current password is not right." : explain(e); } }); }
$("profileForm").onsubmit = (e) => {
  e.preventDefault(); const name = $("pName").value.trim(), username = $("pUser").value.trim().toLowerCase(), photo = $("pPhoto").value.trim(), err = $("profileError");
  if (!name) return (err.textContent = "Enter your name."), $("pName").focus();
  if (username && !/^[a-z0-9_]{3,20}$/.test(username)) return (err.textContent = "Usernames use 3 to 20 letters, numbers or underscores."), $("pUser").focus();
  if (photo && !/^https:\/\/\S+$/.test(photo)) return (err.textContent = "The photo link must start with https://"), $("pPhoto").focus();
  send(e.target, "profileError", async () => { await b.save({ name, photo, username }); Object.assign(user, { name, photo }); info.username = username; person(); fill(); toast("Profile saved"); });
};
const meter = passwordTools("nextPass");
$("passForm").onsubmit = (e) => {
  e.preventDefault(); const old = $("oldPass").value, next = $("nextPass").value, err = $("passError");
  if (!old) return (err.textContent = "Enter your current password."), $("oldPass").focus(); if (next.length < 8) return (err.textContent = "Use at least 8 characters for the new password."), $("nextPass").focus(); if (old === next) return (err.textContent = "The new password must be different."), $("nextPass").focus();
  send(e.target, "passError", async () => { await b.password(old, next); info.passwordChangedAt = new Date().toISOString(); e.target.reset(); meter(); overview(); toast("Password changed"); });
};
$("export").onclick = () => busy($("export"), async () => {
  const file = new Blob([JSON.stringify({ exportedAt: new Date().toISOString(), demo: demo || undefined, account: user, profile: info, signIns: log ?? "could not be loaded" }, null, 2)], { type: "application/json" });
  const a = Object.assign(document.createElement("a"), { href: URL.createObjectURL(file), download: "authflow-my-data.json" }); a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000); toast("Download started");
});
$("askDelete").onclick = () => { $("delForm").reset(); $("delError").textContent = ""; $("del").showModal(); }; $("keep").onclick = () => $("del").close();
$("delForm").onsubmit = (e) => {
  e.preventDefault(); if (user.method === "password" && !$("delPass").value) return ($("delError").textContent = "Enter your password."), $("delPass").focus(); if ($("delWord").value.trim() !== "DELETE") return ($("delError").textContent = "Type DELETE in capital letters."), $("delWord").focus();
  leaving = true; send(e.target, "delError", async () => { const clean = await b.remove($("delPass").value); flash.set(clean ? (demo ? "Demo account deleted" : "Your account was deleted") : "Your account was deleted, but some saved history could not be removed."); leave(); }).then(() => { if (!$("delError").textContent) return; leaving = false; });
};
async function out(message) { leaving = true; try { await b.signOut(); if (message) flash.set(message); leave(); } catch (e) { leaving = false; toast(explain(e), "bad"); } }
$("out").onclick = () => busy($("out"), () => out("You are signed out")); $("leaveDemo").onclick = () => out();

/* ---------- automatic sign-out, measured by the clock so a sleeping laptop counts too ---------- */
const idle = (() => {
  let last = Date.now(), on = false; const box = $("idleBox"), sel = $("idle"), minutes = () => +local.get("auth.idle", "15"); sel.value = String(minutes());
  sel.onchange = () => { local.set("auth.idle", sel.value); last = Date.now(); overview(); toast(sel.value === "0" ? "Automatic sign-out is off" : "Automatic sign-out saved"); };
  const move = () => { if (!box.open) last = Date.now(); }; for (const e of ["pointerdown", "pointermove", "keydown", "scroll", "touchstart"]) addEventListener(e, move, { passive: true });
  const stay = () => { last = Date.now(); if (box.open) box.close(); }; $("stay").onclick = stay; box.addEventListener("cancel", stay);
  setInterval(() => { if (!on || leaving || !minutes()) return; const left = Math.ceil((last + minutes() * 60000 - Date.now()) / 1000); if (left <= 0) { on = false; return out("You were signed out because you were away."); } if (left <= 60) { $("left").textContent = left; if (!box.open) { document.querySelectorAll("dialog[open]").forEach((d) => d.close()); box.showModal(); } } }, 1000);
  return { minutes, start() { on = true; last = Date.now(); } };
})();
