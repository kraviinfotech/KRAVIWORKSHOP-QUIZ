import { randomUUID } from "node:crypto";
import { Q } from "./questions.mjs";

export const MINUTES = 5;
export const INTERNSHIP_FEE = 350;
const GRACE = 30; // seconds allowed for slow networks
const MAX_FILE = 2 * 1024 * 1024;
const IMAGE_TYPES = { jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png", webp: "image/webp" };
const TYPES = { pdf: "application/pdf", doc: "application/msword",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png" };

const json = (data, status = 200) => Response.json(data, { status, headers: { "Cache-Control": "no-store" } });
const fail = (error, status = 400) => json({ error }, status);
const publicQuestions = () => Q.map(([q, options]) => ({ q, options }));
const elapsed = s => Math.floor((Date.now() - s.startedAt) / 1000);
const view = s => ({
  name: s.name, roll: s.roll, email: s.email, year: s.year,
  status: s.submittedAt ? (s.internship?.submittedAt ? "done" : "result") : s.startedAt ? "started" : "ready",
  ...(s.startedAt && !s.submittedAt && { questions: publicQuestions(), secondsLeft: Math.max(0, MINUTES * 60 - elapsed(s)) }),
  ...(s.submittedAt && { score: s.score, total: Q.length, timeTaken: s.timeTaken })
});

function readFile(f, label, required) {
  if (!f) { if (required) throw new Error(`${label} is required`); return null; }
  const name = String(f.name || "").replace(/[^\w.\- ]/g, "_").slice(-80);
  const ext = name.split(".").pop().toLowerCase();
  if (!TYPES[ext]) throw new Error(`${label}: only PDF, DOC, DOCX, JPG or PNG allowed`);
  const data = Buffer.from(String(f.data || ""), "base64");
  if (!data.length || data.length > MAX_FILE) throw new Error(`${label} must be under 2 MB`);
  return { name, type: TYPES[ext], data };
}

function readImage(f, label) {
  if (!f) throw new Error(`${label} is required`);
  const name = String(f.name || "").replace(/[^\w.\- ]/g, "_").slice(-80);
  const ext = name.split(".").pop().toLowerCase();
  const type = IMAGE_TYPES[ext];
  if (!type) throw new Error(`${label}: only JPG, PNG or WEBP images are allowed`);
  const data = Buffer.from(String(f.data || ""), "base64");
  if (!data.length || data.length > MAX_FILE) throw new Error(`${label} must be under 2 MB`);
  return { name, type, data };
}

async function getInternshipQr(files) {
  const metadata = await files.get("internship/qr-meta", { type: "json" });
  if (!metadata) return null;
  const data = await files.get("internship/qr", { type: "arrayBuffer" });
  if (!data) return null;
  return { name: metadata.name, type: metadata.type, data: Buffer.from(data).toString("base64") };
}

export function createHandler(getStores, env) {
  return async req => {
    const url = new URL(req.url);
    const route = url.pathname.replace(/^\/api\//, "");
    const { students, files } = getStores();
    let body = {};
    if (req.method === "POST") {
      try { body = await req.json(); } catch { return fail("Invalid request"); }
    }

    if (route.startsWith("admin/")) {
      if (!env("ADMIN_PASSWORD")) return fail("ADMIN_PASSWORD is not set on the server", 500);
      if (req.headers.get("x-admin-password") !== env("ADMIN_PASSWORD")) return fail("Wrong admin password", 401);
      if (route === "admin/students") {
        const { blobs } = await students.list();
        const all = await Promise.all(blobs.map(b => students.get(b.key, { type: "json" })));
        return json({ total: Q.length, students: all.filter(Boolean).map(({ token, answers, ...s }) => s) });
      }
      if (route === "admin/internship-qr") {
        if (req.method === "GET") return json({ qr: await getInternshipQr(files) });
        if (req.method !== "POST") return fail("Method not allowed", 405);
        if (body.remove === true) {
          await Promise.all([files.delete("internship/qr"), files.delete("internship/qr-meta")]);
          return json({ ok: true, qr: null });
        }
        let qr;
        try { qr = readImage(body.image, "Payment QR"); }
        catch (e) { return fail(e.message); }
        await files.set("internship/qr", new Blob([qr.data], { type: qr.type }));
        await files.setJSON("internship/qr-meta", { name: qr.name, type: qr.type });
        return json({ ok: true, qr: { name: qr.name, type: qr.type } });
      }
      if (route === "admin/internship-proof") {
        if (req.method !== "GET") return fail("Method not allowed", 405);
        const id = url.searchParams.get("id") || "";
        if (!/^\d{10}$/.test(id)) return fail("Invalid student");
        const s = await students.get(id, { type: "json" });
        if (!s?.internship?.proofName) return fail("Payment proof not found", 404);
        const data = await files.get(`${id}/internship-proof`, { type: "arrayBuffer" });
        if (!data) return fail("Payment proof not found", 404);
        return new Response(data, { headers: {
          "Content-Type": s.internship.proofType || "application/octet-stream",
          "Content-Disposition": `attachment; filename="${s.internship.proofName}"`
        } });
      }
      if (route === "admin/internship-status") {
        if (req.method !== "POST") return fail("Method not allowed", 405);
        const id = String(body.id || "");
        if (!/^\d{10}$/.test(id)) return fail("Invalid student");
        if (!["pending", "verified", "rejected"].includes(body.status)) return fail("Invalid payment status");
        const s = await students.get(id, { type: "json" });
        if (!s?.internship?.submittedAt) return fail("Internship application not found", 404);
        s.internship.paymentStatus = body.status;
        s.internship.reviewedAt = Date.now();
        await students.setJSON(id, s);
        return json({ ok: true, status: body.status });
      }
      const id = url.searchParams.get("id") || body.id;
      if (!/^\d{10}$/.test(id || "")) return fail("Invalid student");
      if (route === "admin/file") {
        const kind = url.searchParams.get("kind") === "document" ? "document" : "resume";
        const s = await students.get(id, { type: "json" });
        const data = s?.[kind] && await files.get(`${id}/${kind}`, { type: "arrayBuffer" });
        if (!data) return fail("File not found", 404);
        return new Response(data, { headers: { "Content-Type": "application/octet-stream",
          "Content-Disposition": `attachment; filename="${s[kind]}"` } });
      }
      if (route === "admin/delete" && req.method === "POST") {
        await Promise.all([
          students.delete(id),
          files.delete(`${id}/resume`),
          files.delete(`${id}/document`),
          files.delete(`${id}/internship-proof`)
        ]);
        return json({ ok: true });
      }
      return fail("Not found", 404);
    }

    if (req.method !== "POST") return fail("Not found", 404);
    if (String(body.code || "").trim() !== (env("WORKSHOP_CODE") || "BCS2026")) return fail("Wrong workshop code", 401);

    if (route === "login") return json({ ok: true });

    if (route === "register") {
      const f = Object.fromEntries(["name", "email", "mobile", "roll", "college", "year"].map(k => [k, String(body[k] || "").trim().slice(0, 100)]));
      if (Object.values(f).some(v => !v)) return fail("Please fill all fields");
      if (!/^\d{10}$/.test(f.mobile)) return fail("Mobile number must be 10 digits");
      if (!/^\S+@\S+\.\S+$/.test(f.email)) return fail("Enter a valid email");
      let resume, doc;
      try { resume = readFile(body.resume, "Resume", true); doc = readFile(body.document, "Document", false); }
      catch (e) { return fail(e.message); }
      const student = { ...f, token: randomUUID(), resume: resume.name, document: doc?.name || null, registeredAt: Date.now() };
      const { modified } = await students.setJSON(f.mobile, student, { onlyIfNew: true });
      if (!modified) return fail("This mobile number is already registered. Contact the organizer.", 409);
      await files.set(`${f.mobile}/resume`, new Blob([resume.data]));
      if (doc) await files.set(`${f.mobile}/document`, new Blob([doc.data]));
      return json({ token: student.token, ...view(student) });
    }

    const id = String(body.mobile || "");
    const s = /^\d{10}$/.test(id) ? await students.get(id, { type: "json" }) : null;
    if (!s || s.token !== body.token) return fail("Session expired. Contact the organizer.", 403);

    if (route === "internship/config") {
      return json({ fee: INTERNSHIP_FEE, qr: await getInternshipQr(files) });
    }
    if (route === "internship/submit") {
      if (!s.submittedAt) return fail("Please complete the quiz before submitting the internship form.", 409);
      if (s.internship?.submittedAt && s.internship.paymentStatus !== "rejected") {
        return fail("Internship form has already been submitted.", 409);
      }
      if (!await getInternshipQr(files)) return fail("Payment QR has not been uploaded by the organizer.", 503);
      const form = Object.fromEntries(["name", "email", "year"].map(k => [k, String(body[k] || "").trim().slice(0, 100)]));
      if (Object.values(form).some(v => !v)) return fail("Please fill all internship fields.");
      if (!/^\S+@\S+\.\S+$/.test(form.email)) return fail("Enter a valid email.");
      let proof;
      try { proof = readImage(body.proof, "Payment proof"); }
      catch (e) { return fail(e.message); }
      await files.set(`${id}/internship-proof`, new Blob([proof.data], { type: proof.type }));
      s.internship = {
        ...form,
        fee: INTERNSHIP_FEE,
        submittedAt: Date.now(),
        paymentStatus: "pending",
        proofName: proof.name,
        proofType: proof.type
      };
      await students.setJSON(id, s);
      return json(view(s));
    }

    if (route === "me") return json(view(s));
    if (route === "start") {
      if (!s.startedAt) { s.startedAt = Date.now(); await students.setJSON(id, s); }
      return json(view(s));
    }
    if (route === "submit") {
      if (!s.startedAt) return fail("Quiz not started");
      if (!s.submittedAt) {
        const answers = Q.map((_, i) => body.answers?.[i] ?? null);
        s.answers = answers;
        s.score = answers.filter((a, i) => a === Q[i][2]).length;
        s.submittedAt = Date.now();
        s.timeTaken = elapsed(s);
        s.late = s.timeTaken > MINUTES * 60 + GRACE;
        await students.setJSON(id, s);
      }
      return json(view(s));
    }
    return fail("Not found", 404);
  };
}
