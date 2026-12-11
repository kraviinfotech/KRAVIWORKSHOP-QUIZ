import { del, get, list, put } from "@vercel/blob";

const ACCESS = "private";

function exactBlob(prefix, key) {
  return list({ prefix: `${prefix}/${key}`, limit: 1000 }).then(({ blobs }) =>
    blobs.find(blob => blob.pathname === `${prefix}/${key}`)
  );
}

async function readBlob(key, type) {
  const result = await get(key, { access: ACCESS, useCache: false });
  if (!result) return null;
  const response = new Response(result.stream);
  if (type === "json") return response.json();
  if (type === "arrayBuffer") return response.arrayBuffer();
  return response.blob();
}

function createStore(prefix) {
  return {
    async set(key, value) {
      await put(`${prefix}/${key}`, value, {
        access: ACCESS,
        addRandomSuffix: false,
        allowOverwrite: true
      });
    },
    async setJSON(key, value, options = {}) {
      try {
        await put(`${prefix}/${key}`, JSON.stringify(value), {
          access: ACCESS,
          addRandomSuffix: false,
          allowOverwrite: !options.onlyIfNew,
          contentType: "application/json"
        });
        return { modified: true };
      } catch (error) {
        if (options.onlyIfNew && error?.message?.includes("already exists")) {
          return { modified: false };
        }
        throw error;
      }
    },
    async get(key, options = {}) {
      return readBlob(`${prefix}/${key}`, options.type);
    },
    async list() {
      const blobs = [];
      let cursor;
      do {
        const page = await list({ prefix: `${prefix}/`, limit: 1000, cursor });
        blobs.push(...page.blobs);
        cursor = page.hasMore ? page.cursor : undefined;
      } while (cursor);
      return { blobs: blobs.map(blob => ({ key: blob.pathname.slice(prefix.length + 1) })) };
    },
    async delete(key) {
      const blob = await exactBlob(prefix, key);
      if (blob) await del(blob.url);
    }
  };
}

export function createVercelStores() {
  return {
    students: createStore("students"),
    files: createStore("files")
  };
}
