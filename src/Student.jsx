import { useEffect, useRef, useState } from "react";
import { api, store, mmss } from "./api.js";
import Quiz from "./Quiz.jsx";

const STEPS = ["Login", "Registration", "Instructions", "Quiz", "Result", "Internship"];
const toFile = file => new Promise((res, rej) => {
  if (!file) return res(null);
  if (file.size > 2 * 1024 * 1024) return rej(new Error(`${file.name} is larger than 2 MB`));
  const r = new FileReader();
  r.onload = () => res({ name: file.name, data: r.result.split(",")[1] });
  r.onerror = () => rej(new Error("Could not read " + file.name));
  r.readAsDataURL(file);
});

export default function Student() {
  const [session, setSession] = useState(() => store.get("quizSession")); // {code,mobile,token}
  const [login, setLogin] = useState(null);
  const [info, setInfo] = useState(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [internshipConfig, setInternshipConfig] = useState(null);
  const [showPaymentQr, setShowPaymentQr] = useState(false);
  const loginSurface = useRef(null);

  const run = async fn => {
    setBusy(true); setError("");
    try { await fn(); } catch (e) {
      if (e.status === 403) { store.set("quizSession", null); setSession(null); setInfo(null); }
      setError(e.message);
    }
    setBusy(false);
  };
  const resume = () => run(async () => setInfo(await api("me", session)));
  useEffect(() => { if (session && !info) resume(); }, []);

  const doLogin = e => {
    e.preventDefault();
    const d = Object.fromEntries(new FormData(e.target));
    run(async () => { await api("login", d); setLogin(d); });
  };
  const register = e => {
    e.preventDefault();
    const fd = new FormData(e.target);
    const pick = k => (fd.get(k)?.size ? fd.get(k) : null);
    run(async () => {
      const body = { ...Object.fromEntries(fd), code: login.code, resume: await toFile(pick("resume")), document: await toFile(pick("document")) };
      const res = await api("register", body);
      const s = { code: login.code, mobile: body.mobile, token: res.token };
      store.set("quizSession", s); setSession(s); setInfo(res);
    });
  };
  const submitInternship = e => {
    e.preventDefault();
    const fd = new FormData(e.target);
    run(async () => {
      const body = {
        ...session,
        name: fd.get("name"),
        email: fd.get("email"),
        year: fd.get("year"),
        proof: await toFile(fd.get("proof"))
      };
      setInfo(await api("internship/submit", body));
    });
  };
  const start = () => run(async () => setInfo(await api("start", session)));
  const submit = answers => run(async () => {
    setInfo(await api("submit", { ...session, answers }));
    store.set("quizAnswers", null);
  });
  const logout = () => {
    store.set("quizSession", null); store.set("quizAnswers", null);
    setSession(null); setInfo(null); setLogin(null); setError("");
  };

  const flowStep = info ? { ready: 2, started: 3, result: 4, internship: 5, done: 6 }[info.status] : login ? 1 : 0;
  const isLoginScreen = !session && !login && !info;

  useEffect(() => {
    if (flowStep !== 5 || info?.status !== "internship" || !session) return;
    let active = true;
    setInternshipConfig(null);
    setShowPaymentQr(false);
    run(async () => {
      const config = await api("internship/config", session);
      if (active) setInternshipConfig(config);
    });
    return () => { active = false; };
  }, [flowStep, info?.status, session?.mobile]);

  useEffect(() => {
    if (!isLoginScreen || window.matchMedia("(pointer: coarse), (prefers-reduced-motion: reduce)").matches) return;
    const surface = loginSurface.current;
    if (!surface) return;

    let lastSpawn = 0;
    const onPointerMove = event => {
      const now = performance.now();
      if (now - lastSpawn < 48) return;
      lastSpawn = now;

      const count = Math.random() > 0.65 ? 2 : 1;
      for (let i = 0; i < count; i++) {
        const scrap = document.createElement("span");
        scrap.className = `cursor-scrap${Math.random() > 0.72 ? " cursor-scrap--warm" : ""}`;
        scrap.setAttribute("aria-hidden", "true");
        scrap.style.left = `${event.clientX + (Math.random() - 0.5) * 12}px`;
        scrap.style.top = `${event.clientY + (Math.random() - 0.5) * 12}px`;
        scrap.style.width = `${4 + Math.random() * 5}px`;
        scrap.style.height = `${7 + Math.random() * 6}px`;
        scrap.style.setProperty("--scrap-x", `${(Math.random() - 0.5) * 54}px`);
        scrap.style.setProperty("--scrap-y", `${-20 - Math.random() * 42}px`);
        scrap.style.setProperty("--scrap-rotation", `${(Math.random() - 0.5) * 180}deg`);
        scrap.addEventListener("animationend", () => scrap.remove(), { once: true });
        document.body.appendChild(scrap);
      }
    };

    surface.addEventListener("pointermove", onPointerMove, { passive: true });
    return () => surface.removeEventListener("pointermove", onPointerMove);
  }, [isLoginScreen]);

  return (
    <main ref={loginSurface} className={`${flowStep === 1 || flowStep === 3 || flowStep === 5 ? "wide" : ""}${isLoginScreen ? " login-screen" : ""}`}>
      {isLoginScreen ? (
        <div className="login-layout">
          <section className="login-hero" aria-labelledby="login-hero-title">
            <div className="login-eyebrow"><span className="live-dot" /> PLAYER ACCESS <span>·</span> STAGE 01</div>
            <h1 id="login-hero-title">Think fast.<br /><span>Play brilliant.</span></h1>
            <p className="login-lead">Your next high score starts here. Step into the arena and show what you know.</p>
            <div className="login-stats" aria-label="Quiz details">
              <div className="login-stat"><strong>15</strong><span>QUESTIONS</span></div>
              <div className="login-stat"><strong>05<span className="stat-unit">MIN</span></strong><span>ON THE CLOCK</span></div>
              <div className="login-stat"><strong>01</strong><span>ATTEMPT</span></div>
            </div>
            <div className="login-hint"><span aria-hidden="true">✦</span> Focus up. Your best run begins with one move.</div>
          </section>

          <form className="card login-card" onSubmit={doLogin} aria-labelledby="student-login-title">
            <div className="login-card-kicker"><span className="login-card-icon" aria-hidden="true">⌘</span> PLAYER PORTAL</div>
            <h2 id="student-login-title">Enter the arena</h2>
            <p className="login-card-intro">Sign in with the details shared by your organizer.</p>
            {error && <div className="error" role="alert">{error}</div>}
            <label>PLAYER NAME<input name="name" placeholder="Your full name" autoComplete="name" required /></label>
            <label>WORKSHOP CODE<input name="code" type="password" placeholder="Enter your access code" autoComplete="off" required /></label>
            <button className="login-submit" disabled={busy}>
              <span>{busy ? "Connecting..." : "Enter the arena"}</span><span aria-hidden="true">↗</span>
            </button>
            <div className="login-secure"><span aria-hidden="true">◆</span> Your access code keeps your quiz session secure</div>
          </form>

          <div className="login-footer"><span>KRAVI INFOTECH QUIZ TEST</span><span>READY PLAYER ONE?</span></div>
        </div>
      ) : (
        <>
          <ol className="steps">{STEPS.map((s, i) => <li key={s} className={i === flowStep ? "on" : i < flowStep ? "past" : ""}><b>{i + 1}</b><span>{s}</span></li>)}</ol>
          <div className="card">
            {error && <div className="error" role="alert">{error}</div>}
            {session && !info ? (
              <><p>Loading your session...</p><button onClick={resume} disabled={busy}>Retry</button><button className="ghost" onClick={logout}>Log out</button></>
            ) : flowStep === 1 ? (
              <form onSubmit={register}>
                <h1>Registration Form</h1>
                <p>Fill in your details and upload your resume.</p>
                <div className="grid">
                  <label>Full Name<input name="name" defaultValue={login.name} required /></label>
                  <label>Email<input name="email" type="email" required /></label>
                  <label>Mobile Number<input name="mobile" pattern="[0-9]{10}" maxLength="10" inputMode="numeric" title="10 digit number" required /></label>
                  <label>Roll Number<input name="roll" required /></label>
                  <label>College Name<input name="college" required /></label>
                  <label>Class<select name="year" required defaultValue=""><option value="" disabled>Select</option><option>FY BCS</option><option>SY BCS</option><option>TY BCS</option></select></label>
                  <label className="drop">Resume (required)<input name="resume" type="file" accept=".pdf,.doc,.docx" required /><small>PDF / DOC / DOCX, max 2 MB</small></label>
                  <label className="drop">Other Document (optional)<input name="document" type="file" accept=".pdf,.doc,.docx,.jpg,.jpeg,.png" /><small>ID card, certificate etc., max 2 MB</small></label>
                </div>
                <button disabled={busy}>{busy ? "Uploading..." : "Submit Form"}</button>
              </form>
            ) : info.status === "internship" ? (
              <form onSubmit={submitInternship}>
                <h1>Internship Registration</h1>
                <p>Confirm your details, pay the internship fee and upload your payment proof.</p>
                <div className="grid">
                  <label>Full Name<input name="name" defaultValue={info.name} required /></label>
                  <label>Email<input name="email" type="email" defaultValue={info.email} required /></label>
                  <label>Class<select name="year" required defaultValue={info.year || ""}><option value="" disabled>Select</option><option>FY BCS</option><option>SY BCS</option><option>TY BCS</option></select></label>
                  <div className="internship-payment">
                    <span className="internship-label">INTERNSHIP PAYMENT</span>
                    <strong>₹{internshipConfig?.fee ?? "..."}</strong>
                    <button className="ghost" type="button" onClick={() => setShowPaymentQr(value => !value)} disabled={!internshipConfig?.qr} aria-expanded={showPaymentQr}>
                      {internshipConfig?.qr ? (showPaymentQr ? "Hide payment QR" : "View payment QR") : "Payment QR not uploaded"}
                    </button>
                    {showPaymentQr && internshipConfig?.qr && (
                      <div className="payment-qr">
                        <img src={`data:${internshipConfig.qr.type};base64,${internshipConfig.qr.data}`} alt="Organizer's internship payment QR code" />
                        <small>Scan this QR to pay ₹{internshipConfig.fee}</small>
                      </div>
                    )}
                  </div>
                  <label className="drop">Payment Proof (required)<input name="proof" type="file" accept="image/jpeg,image/png,image/webp" required /><small>Upload a clear JPG, PNG or WEBP screenshot/photo, max 2 MB.</small></label>
                </div>
                {!internshipConfig && <p className="muted-note">Loading payment details...</p>}
                {internshipConfig && !internshipConfig.qr && <div className="error" role="status">The organizer has not uploaded a payment QR yet. Please contact them.</div>}
                <button disabled={busy || !internshipConfig?.qr}>{busy ? "Submitting..." : "Submit Internship Form"}</button>
              </form>
            ) : flowStep === 2 ? (
              <>
                <h1>Instructions</h1>
                <p>Welcome, <b>{info.name}</b>. Read carefully before you start.</p>
                <ul>
                  <li>The quiz has <b>15 multiple-choice questions</b>.</li>
                  <li>The time limit is <b>5 minutes</b>. The timer starts when you click Start.</li>
                  <li>Each correct answer gives 1 mark. There is no negative marking.</li>
                  <li>Ranking is based on score first. For equal scores, less time ranks higher.</li>
                  <li>The quiz is submitted automatically when time runs out. Late submissions are ranked last.</li>
                  <li>You get only one attempt.</li>
                </ul>
                <button onClick={start} disabled={busy}>▶ Start Quiz</button>
              </>
            ) : flowStep === 3 ? (
              <Quiz info={info} onSubmit={submit} busy={busy} />
            ) : info.status === "result" ? (
              <div className="center">
                <h1>Quiz Submitted ✅</h1>
                <p>{info.name} · Roll {info.roll}</p>
                <div className="score">{info.score}<small>/{info.total}</small></div>
                <p>Time taken: <b>{mmss(info.timeTaken)}</b></p>
                <button onClick={() => setInfo(current => ({ ...current, status: "internship" }))}>Continue to Internship Form</button>
              </div>
            ) : (
              <div className="center">
                <h1>Quiz Submitted ✅</h1>
                <p>{info.name} · Roll {info.roll}</p>
                <div className="score">{info.score}<small>/{info.total}</small></div>
                <p>Time taken: <b>{mmss(info.timeTaken)}</b></p>
                <button className="ghost" onClick={logout}>Finish & Log out</button>
              </div>
            )}
          </div>
        </>
      )}
    </main>
  );
}
