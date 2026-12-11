export async function api(path, body, headers = {}) {
  const r = await fetch("/api/" + path, body
    ? { method: "POST", headers: { "Content-Type": "application/json", ...headers }, body: JSON.stringify(body) }
    : { headers });
  const data = await r.json().catch(() => ({}));
  if (!r.ok) throw Object.assign(new Error(data.error || "Server error. Please try again."), { status: r.status });
  return data;
}
export const store = {
  get(k) { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } },
  set(k, v) { try { v == null ? localStorage.removeItem(k) : localStorage.setItem(k, JSON.stringify(v)); } catch {} }
};
export const mmss = s => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
