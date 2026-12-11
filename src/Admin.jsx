import { useEffect, useState } from "react";
import { api, mmss } from "./api.js";

const rank = (a, b) => (a.late - b.late) || (b.score - a.score) || (a.timeTaken - b.timeTaken) || (a.submittedAt - b.submittedAt);

export default function Admin() {
  const [password, setPassword] = useState("");
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [tab, setTab] = useState("results");
  const [search, setSearch] = useState("");
  const [paymentQr, setPaymentQr] = useState(null);
  const [qrBusy, setQrBusy] = useState(false);
  const headers = { "x-admin-password": password };

  const load = async () => {
    try { setData(await api("admin/students", null, headers)); setError(""); }
    catch (e) { setError(e.message); }
  };
  useEffect(() => {
    if (!data) return;
    const t = setInterval(load, 15000);
    return () => clearInterval(t);
  }, [!!data]);

  const loadPaymentQr = async () => {
    try {
      const result = await api("admin/internship-qr", null, headers);
      setPaymentQr(result.qr);
      setError("");
    } catch (e) { setError(e.message); }
  };
  useEffect(() => {
    if (data) loadPaymentQr();
  }, [!!data]);

  const uploadPaymentQr = async event => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    if (file.size > 2 * 1024 * 1024) return setError("Payment QR image must be under 2 MB");
    setQrBusy(true);
    setError("");
    try {
      const image = await new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve({ name: file.name, data: String(reader.result).split(",")[1] });
        reader.onerror = () => reject(new Error("Could not read payment QR image"));
        reader.readAsDataURL(file);
      });
      const result = await api("admin/internship-qr", { image }, headers);
      setPaymentQr(result.qr);
    } catch (e) { setError(e.message); }
    setQrBusy(false);
  };
  const removePaymentQr = async () => {
    if (!confirm("Remove the internship payment QR? Students will not be able to submit the internship form until a new QR is uploaded.")) return;
    setQrBusy(true);
    try {
      await api("admin/internship-qr", { remove: true }, headers);
      setPaymentQr(null);
      setError("");
    } catch (e) { setError(e.message); }
    setQrBusy(false);
  };

  if (!data) return (
    <main>
      <form className="card" onSubmit={e => { e.preventDefault(); load(); }}>
        <h1>Admin Login</h1>
        {error && <div className="error">{error}</div>}
        <label>Admin Password<input type="password" value={password} onChange={e => setPassword(e.target.value)} required /></label>
        <button>Open Dashboard</button>
      </form>
    </main>
  );

  const all = data.students;
  const done = all.filter(s => s.submittedAt).sort(rank);

  const download = async (s, kind) => {
    const r = await fetch(`/api/admin/file?id=${s.mobile}&kind=${kind}`, { headers });
    if (!r.ok) return setError("Download failed");
    save(await r.blob(), `${s.roll}-${s[kind]}`);
  };
  const downloadPaymentProof = async s => {
    const r = await fetch(`/api/admin/internship-proof?id=${encodeURIComponent(s.mobile)}`, { headers });
    if (!r.ok) return setError("Payment proof download failed");
    save(await r.blob(), `${s.roll}-payment-proof-${s.internship.proofName}`);
  };
  const save = (blob, name) => {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob); a.download = name; a.click();
    URL.revokeObjectURL(a.href);
  };
  const csv = () => {
    const cell = v => { v = String(v ?? ""); if (/^[=+\-@]/.test(v)) v = "'" + v; return `"${v.replace(/"/g, '""')}"`; };
    const ordered = [...done, ...all.filter(s => !s.submittedAt)];
    const lines = [["Rank", "Name", "Roll", "Class", "College", "Mobile", "Email", "Score", "Time", "Late"],
      ...ordered.map((s, i) => [s.submittedAt ? i + 1 : "", s.name, s.roll, s.year, s.college, s.mobile, s.email, s.score, s.submittedAt ? mmss(s.timeTaken) : "", s.late ? "Yes" : ""])];
    save(new Blob(["﻿" + lines.map(l => l.map(cell).join(",")).join("\n")], { type: "text/csv" }), "quiz-results.csv");
  };
  const remove = async s => {
    if (!confirm(`Delete ${s.name}? Their form, files and result will be removed and they can register again.`)) return;
    try { await api("admin/delete", { id: s.mobile }, headers); load(); } catch (e) { setError(e.message); }
  };
  const updatePaymentStatus = async (s, status) => {
    try {
      await api("admin/internship-status", { id: s.mobile, status }, headers);
      await load();
    } catch (e) { setError(e.message); }
  };

  const internshipRows = all.filter(s => s.internship?.submittedAt);
  return (
    <main className="full">
      {error && <div className="error">{error}</div>}
      <div className="stats">
        {[["Forms Filled", all.length], ["Quiz Submitted", done.length], ["Pending", all.length - done.length], ["Top Score", done.length ? `${Math.max(...done.map(s => s.score))}/${data.total}` : "-"]]
          .map(([k, v]) => <div className="stat" key={k}><span>{k}</span><b>{v}</b></div>)}
      </div>
      {done.length > 0 && <div className="podium">{done.slice(0, 3).map((s, i) => <div key={s.mobile}><em>{["🥇", "🥈", "🥉"][i]}</em><b>{s.name}</b><span>{s.score}/{data.total} · {mmss(s.timeTaken)}</span></div>)}</div>}
      <div className="card internship-admin">
        <h2>Internship Payment QR</h2>
        <p>Upload or replace the QR students use to pay the ₹350 internship fee.</p>
        <div className="internship-qr-tools">
          {paymentQr && <img className="internship-qr-preview" src={`data:${paymentQr.type};base64,${paymentQr.data}`} alt="Current internship payment QR" />}
          <label>Payment QR image<input type="file" accept="image/jpeg,image/png,image/webp" onChange={uploadPaymentQr} disabled={qrBusy} /><small>JPG, PNG or WEBP, max 2 MB</small></label>
          {paymentQr && <button className="ghost" onClick={removePaymentQr} disabled={qrBusy}>Remove QR</button>}
          {qrBusy && <small>Saving QR...</small>}
        </div>
      </div>
      <div className="card">
        <div className="toolbar">
          <button className={tab === "results" ? "" : "ghost"} onClick={() => setTab("results")}>Result List</button>
          <button className={tab === "forms" ? "" : "ghost"} onClick={() => setTab("forms")}>All Registrations</button>
          <button className={tab === "internships" ? "" : "ghost"} onClick={() => setTab("internships")}>Internship Payments ({internshipRows.length})</button>
          <input placeholder="Search name, roll, college..." value={search} onChange={e => setSearch(e.target.value)} />
          <button className="ghost" onClick={load}>↻ Refresh</button>
          <button className="green" onClick={csv}>⬇ Export CSV</button>
        </div>
        <div className="scroll">
          {tab === "internships" ? (
            <table>
              <thead><tr><th>Name</th><th>Email</th><th>Class</th><th>Fee</th><th>Proof</th><th>Payment status</th></tr></thead>
              <tbody>
                {internshipRows.filter(s => `${s.internship.name} ${s.internship.email} ${s.internship.year} ${s.roll}`.toLowerCase().includes(search.toLowerCase())).map(s => (
                  <tr key={s.mobile}>
                    <td>{s.internship.name}<small>Roll: {s.roll}</small></td>
                    <td>{s.internship.email}</td>
                    <td>{s.internship.year}</td>
                    <td>₹{s.internship.fee}</td>
                    <td><button className="link" onClick={() => downloadPaymentProof(s)}>{s.internship.proofName}</button></td>
                    <td className="payment-status">
                      <span className={`tag payment-${s.internship.paymentStatus}`}>{s.internship.paymentStatus}</span>
                      <select aria-label={`Payment status for ${s.internship.name}`} value={s.internship.paymentStatus} onChange={e => updatePaymentStatus(s, e.target.value)}>
                        <option value="pending">Pending</option><option value="verified">Verified</option><option value="rejected">Rejected</option>
                      </select>
                    </td>
                  </tr>
                ))}
                {!internshipRows.length && <tr><td colSpan="6" className="center">No internship forms submitted yet.</td></tr>}
              </tbody>
            </table>
          ) : (
            <table>
              <thead><tr><th>{tab === "results" ? "Rank" : "#"}</th><th>Name</th><th>Roll / Class</th><th>College</th><th>Contact</th><th>Score</th><th>Time</th><th>Files</th><th></th></tr></thead>
              <tbody>
                {(tab === "results" ? done.map((s, i) => ({ ...s, rank: i + 1 })) : [...all].sort((a, b) => a.registeredAt - b.registeredAt))
                  .filter(s => `${s.name} ${s.roll} ${s.college} ${s.mobile}`.toLowerCase().includes(search.toLowerCase()))
                  .map((s, i) => (
                    <tr key={s.mobile}>
                      <td>{s.rank || i + 1}</td><td>{s.name}</td><td>{s.roll}<small>{s.year}</small></td><td>{s.college}</td>
                      <td>{s.mobile}<small>{s.email}</small></td>
                      <td>{s.submittedAt ? `${s.score}/${data.total}` : <span className="tag">{s.startedAt ? "In progress" : "Not started"}</span>}</td>
                      <td>{s.submittedAt ? mmss(s.timeTaken) : "-"}{s.late && <span className="tag">Late</span>}</td>
                      <td><button className="link" onClick={() => download(s, "resume")}>Resume</button>{s.document && <button className="link" onClick={() => download(s, "document")}>Document</button>}</td>
                      <td><button className="link red" onClick={() => remove(s)}>Delete</button></td>
                    </tr>
                  ))}
                {!(tab === "results" ? done.length : all.length) && <tr><td colSpan="9" className="center">No records yet.</td></tr>}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </main>
  );
}
