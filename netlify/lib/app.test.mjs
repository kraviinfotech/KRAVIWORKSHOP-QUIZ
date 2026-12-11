import assert from "node:assert/strict";
import { test } from "node:test";
import { createHandler, INTERNSHIP_FEE } from "./app.mjs";

function createMemoryStores() {
  const studentData = new Map();
  const fileData = new Map();
  return {
    students: {
      async setJSON(key, value, options = {}) {
        if (options.onlyIfNew && studentData.has(key)) return { modified: false };
        studentData.set(key, structuredClone(value));
        return { modified: true };
      },
      async get(key) {
        const value = studentData.get(key);
        return value ? structuredClone(value) : null;
      },
      async list() {
        return { blobs: [...studentData.keys()].map(key => ({ key })) };
      },
      async delete(key) { studentData.delete(key); }
    },
    files: {
      async set(key, value) { fileData.set(key, value); },
      async setJSON(key, value) { fileData.set(key, structuredClone(value)); },
      async get(key, options = {}) {
        const value = fileData.get(key);
        if (value == null) return null;
        if (options.type === "json") return structuredClone(value);
        if (options.type === "arrayBuffer") return value.arrayBuffer();
        return value;
      },
      async delete(key) { fileData.delete(key); }
    }
  };
}

const env = {
  ADMIN_PASSWORD: "test-admin",
  WORKSHOP_CODE: "BCS2026"
};
const handlerFor = stores => createHandler(() => stores, key => env[key]);
const post = (handler, path, body, headers = {}) => handler(new Request(`http://localhost/api/${path}`, {
  method: "POST",
  headers: { "Content-Type": "application/json", ...headers },
  body: JSON.stringify(body)
}));

test("registers an internship payment proof after showing the organizer QR", async () => {
  const stores = createMemoryStores();
  const handler = handlerFor(stores);
  const adminHeaders = { "x-admin-password": env.ADMIN_PASSWORD };
  const qrData = Buffer.from("sample qr image").toString("base64");
  const qrUpload = await post(handler, "admin/internship-qr", {
    image: { name: "payment.png", data: qrData }
  }, adminHeaders);
  assert.equal(qrUpload.status, 200);

  const registration = await post(handler, "register", {
    code: env.WORKSHOP_CODE,
    name: "Asha Student",
    email: "asha@example.test",
    mobile: "1234567890",
    roll: "R-1",
    college: "Example College",
    year: "FY BCS",
    resume: { name: "resume.pdf", data: Buffer.from("resume").toString("base64") }
  });
  const student = await registration.json();
  assert.equal(student.status, "ready");
  assert.equal(student.email, "asha@example.test");
  assert.equal(student.year, "FY BCS");

  const session = { code: env.WORKSHOP_CODE, mobile: "1234567890", token: student.token };

  const earlySubmission = await post(handler, "internship/submit", {
    ...session,
    name: "Asha Student",
    email: "asha@example.test",
    year: "FY BCS",
    proof: { name: "proof.jpg", data: Buffer.from("payment proof").toString("base64") }
  });
  assert.equal(earlySubmission.status, 409);

  const startResponse = await post(handler, "start", session);
  assert.equal((await startResponse.json()).status, "started");
  const quizResponse = await post(handler, "submit", { ...session, answers: [] });
  const quiz = await quizResponse.json();
  assert.equal(quiz.status, "result");

  const configResponse = await post(handler, "internship/config", session);
  const config = await configResponse.json();
  assert.equal(config.fee, INTERNSHIP_FEE);
  assert.equal(config.qr.name, "payment.png");
  assert.equal(config.qr.data, qrData);

  const proofData = Buffer.from("payment proof").toString("base64");
  const submissionResponse = await post(handler, "internship/submit", {
    ...session,
    name: "Asha Updated",
    email: "asha.updated@example.test",
    year: "SY BCS",
    proof: { name: "proof.jpg", data: proofData }
  });
  const submission = await submissionResponse.json();
  assert.equal(submissionResponse.status, 200);
  assert.equal(submission.status, "done");

  const adminListResponse = await handler(new Request("http://localhost/api/admin/students", { headers: adminHeaders }));
  const adminList = await adminListResponse.json();
  const record = adminList.students[0];
  assert.equal(record.token, undefined);
  assert.equal(record.internship.email, "asha.updated@example.test");
  assert.equal(record.internship.paymentStatus, "pending");
  assert.equal(record.internship.fee, INTERNSHIP_FEE);

  const proofResponse = await handler(new Request("http://localhost/api/admin/internship-proof?id=1234567890", { headers: adminHeaders }));
  assert.equal(proofResponse.status, 200);
  assert.equal(proofResponse.headers.get("content-type"), "image/jpeg");
  assert.equal(Buffer.from(await proofResponse.arrayBuffer()).toString(), "payment proof");

  const reviewResponse = await post(handler, "admin/internship-status", {
    id: "1234567890",
    status: "verified"
  }, adminHeaders);
  assert.equal(reviewResponse.status, 200);
});
