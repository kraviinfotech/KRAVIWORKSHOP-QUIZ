import { getStore } from "@netlify/blobs";
import { createHandler } from "../lib/app.mjs";

const stores = () => ({
  students: getStore({ name: "students", consistency: "strong" }),
  files: getStore({ name: "files", consistency: "strong" })
});

export default createHandler(stores, key => process.env[key]);
export const config = { path: "/api/*" };
