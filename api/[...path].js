import { createHandler } from "../netlify/lib/app.mjs";
import { createVercelStores } from "../lib/vercel-store.mjs";

const stores = createVercelStores();
const handler = createHandler(() => stores, key => process.env[key]);

function webRequest(req) {
  const protocol = req.headers["x-forwarded-proto"] || "http";
  const host = req.headers.host || "localhost";
  const headers = new Headers();
  for (const [key, value] of Object.entries(req.headers)) {
    if (value != null) headers.set(key, Array.isArray(value) ? value.join(", ") : String(value));
  }

  const method = req.method || "GET";
  const body = req.body;
  return {
    url: `${protocol}://${host}${req.url}`,
    method,
    headers,
    async json() {
      if (body == null) throw new SyntaxError("Empty request body");
      if (Buffer.isBuffer(body)) return JSON.parse(body.toString("utf8"));
      if (typeof body === "string") return JSON.parse(body);
      return body;
    }
  };
}

export default async function vercelApi(req, res) {
  const requestId = req.headers["x-vercel-id"] || `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const startedAt = Date.now();
  const path = String(req.url || "").split("?")[0];

  console.info("[api] request", {
    requestId,
    method: req.method,
    path
  });

  try {
    const response = await handler(webRequest(req));
    res.statusCode = response.status;
    for (const [key, value] of response.headers) res.setHeader(key, value);
    res.setHeader("x-request-id", requestId);
    res.end(Buffer.from(await response.arrayBuffer()));
    console.info("[api] response", {
      requestId,
      method: req.method,
      path,
      status: response.status,
      durationMs: Date.now() - startedAt
    });
  } catch (error) {
    console.error("[api] unhandled error", {
      requestId,
      method: req.method,
      path,
      durationMs: Date.now() - startedAt,
      error: error instanceof Error ? error.message : String(error),
      stack: error instanceof Error ? error.stack : undefined
    });
    res.statusCode = 500;
    res.setHeader("Content-Type", "application/json; charset=utf-8");
    res.setHeader("x-request-id", requestId);
    res.end(JSON.stringify({ error: "Internal server error", requestId }));
  }
}
