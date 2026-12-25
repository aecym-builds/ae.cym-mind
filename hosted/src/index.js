import seed from "./seed.js";

const BRANCHES = ["PERSONAL", "TECH", "EDITING", "BHMS", "ENTERTAINMENT"];
const seedMemories = () => seed.map(([id, branch, name, tag, description, linkIds]) => ({
  id, code: "M-" + String(id).padStart(2, "0"), branch, name, tag, description, linkIds,
}));

const json = (data, status = 200) => new Response(JSON.stringify(data), {
  status, headers: { "content-type": "application/json", "access-control-allow-origin": "*", "access-control-allow-headers": "content-type,x-access-key,authorization", "access-control-allow-methods": "GET,POST,PUT,DELETE,OPTIONS" },
});

async function sha256(text) {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, "0")).join("");
}
const randomHex = n => [...crypto.getRandomValues(new Uint8Array(n))].map(b => b.toString(16).padStart(2, "0")).join("");

async function getMemories(env) {
  const raw = await env.MIND.get("memories");
  if (raw) return JSON.parse(raw);
  const memories = seedMemories();
  await env.MIND.put("memories", JSON.stringify(memories));
  return memories;
}
const saveMemories = (env, m) => env.MIND.put("memories", JSON.stringify(m));
async function getKeys(env) { const raw = await env.MIND.get("keys"); return raw ? JSON.parse(raw) : []; }
const saveKeys = (env, k) => env.MIND.put("keys", JSON.stringify(k));

// Returns {role:"owner"} | {role:"ai",label} | null
async function auth(req, env) {
  const key = req.headers.get("x-access-key") || (req.headers.get("authorization") || "").replace(/^Bearer\s+/i, "");
  if (!key) return null;
  if (env.OWNER_KEY && key === env.OWNER_KEY) return { role: "owner", label: "OWNER" };
  const hash = await sha256(key);
  const keys = await getKeys(env);
  const found = keys.find(k => k.hash === hash);
  if (!found) return null;
  found.uses = (found.uses || 0) + 1;
  found.lastUsed = new Date().toISOString();
  await saveKeys(env, keys);
  return { role: "ai", label: found.label };
}

export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    const path = url.pathname;
    if (req.method === "OPTIONS") return json({});
    try {
      if (path === "/" && req.method === "GET")
        return new Response(UI, { headers: { "content-type": "text/html;charset=utf-8" } });

      if (path === "/api/memories" && req.method === "GET")
        return json({ memories: await getMemories(env) });

      if (path === "/api/verify" && req.method === "POST") {
        const a = await auth(req, env);
        return a ? json({ ok: true, ...a }) : json({ ok: false }, 401);
      }

      // Owner-only key management
      if (path === "/api/keys" && req.method === "GET") {
        const a = await auth(req, env);
        if (!a || a.role !== "owner") return json({ error: "owner key required" }, 401);
        const keys = await getKeys(env);
        return json({ keys: keys.map(({ hash, ...rest }) => rest) });
      }
      if (path === "/api/keys" && req.method === "POST") {
        const a = await auth(req, env);
        if (!a || a.role !== "owner") return json({ error: "owner key required" }, 401);
        const { label } = await req.json().catch(() => ({}));
        if (!label) return json({ error: "label required" }, 400);
        const plaintext = "ak_" + randomHex(24);
        const keys = await getKeys(env);
        const entry = { id: randomHex(6), label: String(label).slice(0, 40), hash: await sha256(plaintext), prefix: plaintext.slice(0, 10), uses: 0, created: new Date().toISOString(), lastUsed: null };
        keys.push(entry);
        await saveKeys(env, keys);
        return json({ ok: true, id: entry.id, label: entry.label, key: plaintext, note: "Shown once. Give this key + this link to that AI." });
      }
      const keyDel = path.match(/^\/api\/keys\/([\w-]+)$/);
      if (keyDel && req.method === "DELETE") {
        const a = await auth(req, env);
        if (!a || a.role !== "owner") return json({ error: "owner key required" }, 401);
        const keys = (await getKeys(env)).filter(k => k.id !== keyDel[1]);
        await saveKeys(env, keys);
        return json({ ok: true });
      }

      // Memory writes: any valid key (owner or per-AI)
      if (path === "/api/memories" && req.method === "POST") {
        const a = await auth(req, env);
        if (!a) return json({ error: "valid access key required" }, 401);
        const body = await req.json().catch(() => ({}));
        if (!body.name || !BRANCHES.includes(body.branch)) return json({ error: "name + valid branch required" }, 400);
        const memories = await getMemories(env);
        if (memories.some(m => m.name.toLowerCase() === String(body.name).toLowerCase()))
          return json({ error: "duplicate name — update the existing memory instead" }, 409);
        const id = Math.max(0, ...memories.map(m => m.id)) + 1;
        const memory = { id, code: "M-" + String(id).padStart(2, "0"), branch: body.branch, name: String(body.name).slice(0, 80), tag: String(body.tag || a.label).slice(0, 40), description: String(body.description || "").slice(0, 4000), linkIds: Array.isArray(body.linkIds) ? body.linkIds.filter(Number.isInteger) : [1] };
        memories.push(memory);
        await saveMemories(env, memories);
        return json({ ok: true, memory, by: a.label });
      }
      const memMatch = path.match(/^\/api\/memories\/(\d+)$/);
      if (memMatch && (req.method === "PUT" || req.method === "DELETE")) {
        const a = await auth(req, env);
        if (!a) return json({ error: "valid access key required" }, 401);
        const id = Number(memMatch[1]);
        let memories = await getMemories(env);
        const idx = memories.findIndex(m => m.id === id);
        if (idx < 0) return json({ error: "not found" }, 404);
        if (req.method === "DELETE") {
          memories = memories.filter(m => m.id !== id).map(m => ({ ...m, linkIds: m.linkIds.filter(l => l !== id) }));
          await saveMemories(env, memories);
          return json({ ok: true, by: a.label });
        }
        const body = await req.json().catch(() => ({}));
        const m = memories[idx];
        if (body.name) m.name = String(body.name).slice(0, 80);
        if (body.description !== undefined) m.description = String(body.description).slice(0, 4000);
        if (body.tag) m.tag = String(body.tag).slice(0, 40);
        if (body.branch && BRANCHES.includes(body.branch)) m.branch = body.branch;
        if (Array.isArray(body.linkIds)) m.linkIds = body.linkIds.filter(Number.isInteger);
        await saveMemories(env, memories);
        return json({ ok: true, memory: m, by: a.label });
      }
      return json({ error: "not found" }, 404);
    } catch (e) {
      return json({ error: String(e && e.message || e) }, 500);
    }
  },
};

const UI = `<!doctype html><html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>Ae.Cym Mind</title>
<style>
*{box-sizing:border-box}body{margin:0;background:#000;color:#f2ead8;font-family:ui-monospace,Menlo,monospace}
header{display:flex;justify-content:space-between;align-items:center;padding:14px 16px;border-bottom:1px solid #222}
h1{font-size:17px;letter-spacing:3px;margin:0}h1 span{color:#e33}
button{background:#111;color:#f2ead8;border:1px solid #444;padding:8px 14px;font:inherit;cursor:pointer}
button.on{border-color:#f2ead8}
#stage{position:relative;height:340px;max-width:560px;margin:0 auto}
.circle{position:absolute;width:104px;height:104px;border-radius:50%;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;cursor:pointer;font-size:11px;letter-spacing:1px;padding:8px;border:2px solid}
.circle b{font-size:13px}.circle small{opacity:.75}
#centre{left:50%;top:50%;transform:translate(-50%,-50%);width:128px;height:128px;background:#f2ead8;color:#000;border-color:#f2ead8}
#centre i{width:9px;height:9px;border-radius:50%;background:#e33;display:block;margin-top:4px}
.pos-TECH{left:4%;top:4%;color:#2dd4bf;border-color:#2dd4bf}
.pos-EDITING{right:4%;top:4%;color:#e8b93e;border-color:#e8b93e}
.pos-BHMS{left:4%;bottom:4%;color:#f472b6;border-color:#f472b6}
.pos-ENTERTAINMENT{right:4%;bottom:4%;color:#a78bfa;border-color:#a78bfa}
.branch-line{position:absolute;left:50%;top:50%;height:1px;background:#333;transform-origin:0 0;width:38%}
main{max-width:560px;margin:0 auto;padding:0 16px 40px}
input,textarea,select{width:100%;background:#0a0a0a;color:#f2ead8;border:1px solid #333;padding:10px;font:inherit;margin:6px 0}
.mem{border:1px solid #222;border-left:3px solid #555;padding:10px 12px;margin:8px 0;cursor:pointer}
.mem b{letter-spacing:1px}.mem small{opacity:.6}.mem p{margin:6px 0 0;font-size:13px;line-height:1.5;white-space:pre-wrap;display:none}
.mem.open p{display:block}
.panel{border:1px solid #333;padding:14px;margin:12px 0;display:none}
.panel.show{display:block}
.note{font-size:12px;opacity:.65;line-height:1.6}
</style></head><body>
<header><h1>ASEEM <span>/</span> AE.CYM MIND</h1><button id="keyBtn">KEY</button></header>
<div id="stage"></div>
<main>
<input id="search" placeholder="Search memories...">
<div class="panel" id="keyPanel">
<b>ACCESS KEY</b>
<p class="note">Link unna andharu chudochu. Edit cheyali ante Aseem ichina key paste chey. Owner key tho prathi AI ki separate key create cheyochu.</p>
<input id="keyInput" placeholder="ak_... leda owner key" autocomplete="off">
<button id="unlock">UNLOCK</button> <span id="keyState" class="note"></span>
<div id="ownerBox" style="display:none">
<input id="aiLabel" placeholder="AI peru (ZAHID / ChatGPT / Gemini)">
<button id="makeKey">KEY CREATE CHEY</button>
<pre id="newKey" class="note" style="white-space:pre-wrap"></pre>
<div id="keyList"></div>
</div></div>
<div class="panel" id="addPanel">
<b>+ MEMORY</b>
<input id="mName" placeholder="Name">
<select id="mBranch"><option>PERSONAL</option><option>TECH</option><option>EDITING</option><option>BHMS</option><option>ENTERTAINMENT</option></select>
<textarea id="mDesc" rows="3" placeholder="Description"></textarea>
<button id="addMem">ADD</button> <span id="addState" class="note"></span>
</div>
<div id="list"></div>
<p class="note">API for AIs: GET /api/memories (public) · POST/PUT/DELETE /api/memories with header x-access-key. No duplicates — update existing instead.</p>
</main>
<script>
let memories=[],filter="ALL",key=sessionStorage.getItem("mindKey")||"",role="";
const COLORS={PERSONAL:"#f2ead8",TECH:"#2dd4bf",EDITING:"#e8b93e",BHMS:"#f472b6",ENTERTAINMENT:"#a78bfa"};
const LABEL={EDITING:"EDITING/PINS"};
async function load(){const r=await fetch("/api/memories");memories=(await r.json()).memories;render();}
function count(b){return memories.filter(m=>m.branch===b).length;}
function render(){
 const st=document.getElementById("stage");st.innerHTML="";
 [["TECH",-135],["EDITING",-45],["BHMS",135],["ENTERTAINMENT",45]].forEach(([b,deg])=>{
  const line=document.createElement("div");line.className="branch-line";line.style.transform="rotate("+deg+"deg)";st.appendChild(line);
  const c=document.createElement("div");c.className="circle pos-"+b;c.innerHTML="<b>"+(LABEL[b]||b)+"</b><small>"+count(b)+" memories</small>";
  c.onclick=()=>{filter=filter===b?"ALL":b;render();};st.appendChild(c);});
 const centre=document.createElement("div");centre.className="circle";centre.id="centre";
 centre.innerHTML="<b>ASEEM</b><small>PERSONAL · "+count("PERSONAL")+"</small><i></i>";
 centre.onclick=()=>{filter=filter==="PERSONAL"?"ALL":"PERSONAL";render();};st.appendChild(centre);
 const q=document.getElementById("search").value.toLowerCase();
 const list=document.getElementById("list");list.innerHTML="";
 memories.filter(m=>(filter==="ALL"||m.branch===filter)&&(!q||(m.name+" "+m.description).toLowerCase().includes(q)))
 .forEach(m=>{const d=document.createElement("div");d.className="mem";d.style.borderLeftColor=COLORS[m.branch];
  d.innerHTML="<b></b> <small></small><p></p>";
  d.querySelector("b").textContent=m.code+" · "+m.name;
  d.querySelector("small").textContent=m.branch+" / "+m.tag;
  d.querySelector("p").textContent=m.description;
  d.onclick=()=>d.classList.toggle("open");list.appendChild(d);});
}
document.getElementById("search").oninput=render;
const kp=document.getElementById("keyPanel");
document.getElementById("keyBtn").onclick=()=>kp.classList.toggle("show");
async function verify(){
 if(!key)return;
 const r=await fetch("/api/verify",{method:"POST",headers:{"x-access-key":key}});
 const d=await r.json().catch(()=>({}));
 if(d.ok){role=d.role;document.getElementById("keyState").textContent="Unlocked: "+d.label;
  document.getElementById("addPanel").classList.add("show");
  if(role==="owner"){document.getElementById("ownerBox").style.display="block";listKeys();}}
 else{document.getElementById("keyState").textContent="Key wrong ra.";key="";sessionStorage.removeItem("mindKey");}
}
document.getElementById("unlock").onclick=()=>{key=document.getElementById("keyInput").value.trim();sessionStorage.setItem("mindKey",key);verify();};
async function listKeys(){
 const r=await fetch("/api/keys",{headers:{"x-access-key":key}});const d=await r.json();
 document.getElementById("keyList").innerHTML=(d.keys||[]).map(k=>
  "<div class='mem'><b>"+k.label+"</b> <small>"+k.prefix+"… · "+k.uses+" uses</small> "+
  "<button onclick=\\"revokeKey('"+k.id+"')\\">REVOKE</button></div>").join("");
}
async function revokeKey(id){await fetch("/api/keys/"+id,{method:"DELETE",headers:{"x-access-key":key}});listKeys();}
document.getElementById("makeKey").onclick=async()=>{
 const label=document.getElementById("aiLabel").value.trim();if(!label)return;
 const r=await fetch("/api/keys",{method:"POST",headers:{"content-type":"application/json","x-access-key":key},body:JSON.stringify({label})});
 const d=await r.json();
 document.getElementById("newKey").textContent=d.key?
  "Ee message aa AI ki pampu:\\nAe.Cym Mind: "+location.origin+"\\nNee access key: "+d.key+"\\nGET /api/memories chusi, kotta memory unte x-access-key header tho POST chey. Duplicates vadhu, unna danini update chey.":
  JSON.stringify(d);
 listKeys();};
document.getElementById("addMem").onclick=async()=>{
 const body={name:document.getElementById("mName").value.trim(),branch:document.getElementById("mBranch").value,description:document.getElementById("mDesc").value.trim()};
 const r=await fetch("/api/memories",{method:"POST",headers:{"content-type":"application/json","x-access-key":key},body:JSON.stringify(body)});
 const d=await r.json();
 document.getElementById("addState").textContent=d.ok?"Added "+d.memory.code:(d.error||"fail");
 if(d.ok)load();};
load();verify();
</script></body></html>`;
