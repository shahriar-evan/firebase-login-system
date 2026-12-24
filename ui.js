export const $ = (id) => document.getElementById(id);
export const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
export const local = {
  get(k, d) { try { return localStorage.getItem(k) ?? d; } catch { return d; } },
  set(k, v) { try { localStorage.setItem(k, v); } catch { /* storage blocked */ } },
};
export function toast(text, tone = "") {
  const el = document.createElement("p"); el.className = "toast " + tone; el.textContent = text; $("toasts").append(el);
  requestAnimationFrame(() => el.classList.add("on")); setTimeout(() => { el.classList.remove("on"); setTimeout(() => el.remove(), 300); }, 4500);
}
// A message that survives moving to another page.
export const flash = { set: (t) => sessionStorage.setItem("flash", t), show() { const t = sessionStorage.getItem("flash"); if (t) { sessionStorage.removeItem("flash"); toast(t); } } };
export function theme() {
  const root = document.documentElement, b = $("theme"), paint = () => b.setAttribute("aria-label", root.dataset.theme === "dark" ? "Switch to light mode" : "Switch to dark mode");
  b.onclick = () => { root.dataset.theme = root.dataset.theme === "dark" ? "light" : "dark"; local.set("theme", root.dataset.theme); paint(); }; paint();
}
export async function busy(btn, fn) {
  if (btn.getAttribute("aria-busy") === "true") return; btn.setAttribute("aria-busy", "true"); btn.disabled = true;
  try { return await fn(); } finally { btn.removeAttribute("aria-busy"); btn.disabled = false; }
}
export function eyes() {
  document.querySelectorAll(".eye").forEach((b) => (b.onclick = () => {
    const i = $(b.dataset.for), show = i.type === "password"; i.type = show ? "text" : "password"; b.textContent = show ? "Hide" : "Show"; b.setAttribute("aria-label", show ? "Hide password" : "Show password"); i.focus();
  }));
}
export function network() {
  const f = () => { $("offline").hidden = navigator.onLine; }; addEventListener("online", f); addEventListener("offline", f); f();
}

/* passwords */
const COMMON = /^(password|passw0rd|qwerty|letmein|welcome|admin|iloveyou|abc123|bangladesh|111111|123456|monkey|dragon)/i;
export function strength(p) {
  if (!p) return { score: 0, word: "", tip: "" };
  const kinds = [/[a-z]/, /[A-Z]/, /\d/, /[^A-Za-z0-9]/].filter((r) => r.test(p)).length;
  let bits = p.length * Math.log2([0, 26, 52, 62, 90][kinds] || 26);
  if (/(.)\1{2,}/.test(p)) bits *= 0.7; if (/(0123|1234|2345|3456|4567|5678|6789|abcd|qwer)/i.test(p)) bits *= 0.65; if (COMMON.test(p)) bits = Math.min(bits, 18);
  if (new Set(p).size < 5) bits = Math.min(bits, 15);
  const score = p.length < 8 ? Math.min(1, Math.ceil(bits / 30)) : bits < 42 ? 1 : bits < 58 ? 2 : bits < 78 ? 3 : 4;
  const tip = p.length < 8 ? `Add ${8 - p.length} more character${8 - p.length > 1 ? "s" : ""}.` : COMMON.test(p) ? "Avoid common words." : score < 3 ? "Make it longer, or mix in numbers and symbols." : "";
  return { score, word: ["", "Weak", "Fair", "Good", "Strong"][score], tip, rich: Math.min(1, bits / 100) };
}
export function makePassword() {
  const sets = ["abcdefghijkmnpqrstuvwxyz", "ABCDEFGHJKLMNPQRSTUVWXYZ", "23456789", "!@#$%&*?-_"], all = sets.join("");
  const pick = (s) => { const n = new Uint32Array(1), max = Math.floor(2 ** 32 / s.length) * s.length; do crypto.getRandomValues(n); while (n[0] >= max); return s[n[0] % s.length]; };
  for (;;) { const p = Array.from({ length: 18 }, () => pick(all)).join(""); if (sets.every((s) => [...p].some((c) => s.includes(c)))) return p; }
}
// Only the first 5 characters of the hash leave this page, so the password itself is never sent.
export async function leaks(p) {
  const h = [...new Uint8Array(await crypto.subtle.digest("SHA-1", new TextEncoder().encode(p)))].map((b) => b.toString(16).padStart(2, "0")).join("").toUpperCase();
  const r = await fetch("https://api.pwnedpasswords.com/range/" + h.slice(0, 5), { headers: { "Add-Padding": "true" } }); if (!r.ok) throw new Error("leak check failed");
  const row = (await r.text()).split("\n").find((l) => l.startsWith(h.slice(5))); return row ? +row.split(":")[1] : 0;
}
/* A password field with a meter, a generator and a leak check. */
export function passwordTools(id, onChange = () => {}) {
  const i = $(id), box = $(id + "Meter");
  box.innerHTML = `<div class="bars" aria-hidden="true"><i></i><i></i><i></i><i></i></div><p role="status"></p><div class="mini"><button type="button">Suggest a password</button><button type="button">Check for leaks</button></div>`;
  const [make, check] = box.querySelectorAll("button"), msg = box.querySelector("p");
  const paint = () => { const s = strength(i.value); box.dataset.score = s.score; msg.textContent = s.word ? `${s.word}. ${s.tip}` : "Use at least 8 characters."; onChange(s); };
  i.addEventListener("input", paint);
  make.onclick = async () => { i.value = makePassword(); i.type = "text"; const e = document.querySelector(`.eye[data-for=${id}]`); e.textContent = "Hide"; e.setAttribute("aria-label", "Hide password"); i.dispatchEvent(new Event("input"));
    try { await navigator.clipboard.writeText(i.value); toast("Password copied. Save it in your password manager."); } catch { toast("Save this password in your password manager."); } };
  check.onclick = () => busy(check, async () => { if (!i.value) { i.focus(); return toast("Type a password first."); }
    try { const n = await leaks(i.value); toast(n ? `Found in ${n.toLocaleString()} known leaks. Choose another password.` : "Not found in any known leak.", n ? "bad" : ""); } catch { toast("The leak check is not available right now.", "bad"); } });
  paint(); return paint;
}
