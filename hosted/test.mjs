// Local test with mock KV: node test.mjs
import worker from "./src/index.js";

const store = new Map();
const env = {
  OWNER_KEY: "test-owner-key",
  MIND: {
    get: async k => store.get(k) ?? null,
    put: async (k, v) => store.set(k, v),
  },
};
const call = (path, method = "GET", key, body) => worker.fetch(new Request("http://x" + path, {
  method,
  headers: { ...(key ? { "x-access-key": key } : {}), "content-type": "application/json" },
  body: body ? JSON.stringify(body) : undefined,
}), env);
let fail = 0;
const check = (name, cond) => { console.log((cond ? "PASS" : "FAIL") + " " + name); if (!cond) fail++; };

// public view + seed
let r = await call("/api/memories");
let d = await r.json();
check("GET memories public, 57 seeded", r.status === 200 && d.memories.length === 57);
check("branches present", ["PERSONAL", "TECH", "EDITING", "BHMS", "ENTERTAINMENT"].every(b => d.memories.some(m => m.branch === b)));
r = await call("/"); check("UI serves", r.status === 200 && (await r.text()).includes("AE.CYM MIND"));

// writes rejected without / with wrong key
r = await call("/api/memories", "POST", null, { name: "X", branch: "TECH" });
check("POST no key -> 401", r.status === 401);
r = await call("/api/memories", "POST", "ak_wrong", { name: "X", branch: "TECH" });
check("POST wrong key -> 401", r.status === 401);

// owner creates per-AI key; non-owner cannot
r = await call("/api/keys", "POST", "ak_wrong", { label: "ChatGPT" });
check("create key non-owner -> 401", r.status === 401);
r = await call("/api/keys", "POST", env.OWNER_KEY, { label: "ChatGPT" });
d = await r.json();
check("owner creates key once", r.status === 200 && d.key.startsWith("ak_"));
const aiKey = d.key, keyId = d.id;
check("plaintext not stored", !store.get("keys").includes(aiKey));

// AI key CRUD
r = await call("/api/verify", "POST", aiKey);
check("verify AI key", (await r.json()).label === "ChatGPT");
r = await call("/api/memories", "POST", aiKey, { name: "TEST NODE", branch: "TECH", description: "hi" });
d = await r.json();
check("AI adds memory M-58", r.status === 200 && d.memory.code === "M-58");
r = await call("/api/memories", "POST", aiKey, { name: "test node", branch: "TECH" });
check("duplicate -> 409", r.status === 409);
r = await call("/api/memories/58", "PUT", aiKey, { description: "updated" });
check("AI updates", (await r.json()).memory.description === "updated");
r = await call("/api/memories/58", "DELETE", aiKey);
check("AI deletes", r.status === 200);
r = await call("/api/memories");
check("back to 57", (await r.json()).memories.length === 57);

// revoke kills the key
r = await call("/api/keys/" + keyId, "DELETE", env.OWNER_KEY);
check("owner revokes", r.status === 200);
r = await call("/api/verify", "POST", aiKey);
check("revoked key rejected", r.status === 401);

console.log(fail ? `\n${fail} FAILED` : "\nALL PASS");
process.exit(fail ? 1 : 0);
