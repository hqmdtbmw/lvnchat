import { createServer } from "node:http";
import { createHash, randomBytes } from "node:crypto";
import { mkdirSync, createReadStream, statSync } from "node:fs";
import { resolve, extname, sep } from "node:path";
import { DatabaseSync } from "node:sqlite";

const root = resolve("dist");
const data = resolve(process.env.LVNCHAT_DATA_DIR || ".lvnchat-data");
mkdirSync(data, { recursive: true });
const db = new DatabaseSync(resolve(data, "releases.sqlite"));
db.exec(`
  PRAGMA journal_mode=WAL;
  PRAGMA foreign_keys=ON;
  CREATE TABLE IF NOT EXISTS releases(id TEXT PRIMARY KEY, secret TEXT NOT NULL, active INTEGER);
  CREATE TABLE IF NOT EXISTS versions(
    release_id TEXT NOT NULL REFERENCES releases(id), version INTEGER NOT NULL, review TEXT NOT NULL,
    title TEXT NOT NULL, payload TEXT NOT NULL, created INTEGER NOT NULL, PRIMARY KEY(release_id, version));
  CREATE TABLE IF NOT EXISTS release_events(
    release_id TEXT NOT NULL, version INTEGER NOT NULL, run TEXT NOT NULL, kind TEXT NOT NULL,
    scene TEXT NOT NULL, choice TEXT NOT NULL, PRIMARY KEY(release_id, version, run, kind, scene, choice),
    FOREIGN KEY(release_id, version) REFERENCES versions(release_id, version));
`);
const token = () => randomBytes(24).toString("base64url");
const hash = value => createHash("sha256").update(value).digest("hex");
const simpleId = value => typeof value === "string" && /^[\w-]{1,96}$/.test(value);
const cleanText = (value, max) => typeof value === "string" && value.trim() && value.length <= max;
const byRelease = db.prepare("SELECT * FROM releases WHERE id=?");
const getVersion = db.prepare("SELECT * FROM versions WHERE release_id=? AND version=?");
const versions = db.prepare("SELECT version,title,created FROM versions WHERE release_id=? ORDER BY version DESC");
const publicAccess = (row, version) => row && row.active === version;
const mime = { ".html":"text/html; charset=utf-8",".js":"text/javascript; charset=utf-8",".css":"text/css; charset=utf-8",".svg":"image/svg+xml",".json":"application/json",".png":"image/png",".webp":"image/webp",".woff2":"font/woff2" };
function send(res, status, body) {
  res.writeHead(status, { "Content-Type": "application/json", "Cache-Control": "no-store", "Referrer-Policy": "no-referrer" });
  res.end(JSON.stringify(body));
}
async function body(req, max = 18 * 1024 * 1024) {
  if (!req.headers["content-type"]?.startsWith("application/json")) throw Object.assign(new Error("Expected JSON."), { status: 415 });
  const parts = [];
  let size = 0;
  for await (const part of req) {
    size += part.byteLength;
    if (size > max) throw Object.assign(new Error("This release is too large. Reduce attached media."), { status: 413 });
    parts.push(part);
  }
  try { return JSON.parse(Buffer.concat(parts)); }
  catch { throw Object.assign(new Error("Invalid JSON."), { status: 400 }); }
}
function validateManifest(plan) {
  const fail = () => { throw Object.assign(new Error("The release has an invalid player manifest."), { status: 400 }); };
  if (!plan || !cleanText(plan.title, 120) || !simpleId(plan.entry) || !Array.isArray(plan.scenes) || !plan.scenes.length || plan.scenes.length > 12) fail();
  const ids = new Set(plan.scenes.map(scene => scene?.id));
  if (!ids.has(plan.entry) || ids.size !== plan.scenes.length) fail();
  for (const scene of plan.scenes) {
    if (!simpleId(scene.id) || !cleanText(scene.title, 120) || !Array.isArray(scene.lines) || !scene.lines.length || scene.lines.length > 1500
      || !Array.isArray(scene.choices) || scene.choices.length > 4 || !Number.isFinite(scene.duration) || scene.duration < 0 || scene.duration > 3_600_000) fail();
    const choiceIds = new Set();
    for (const choice of scene.choices) {
      if (!simpleId(choice?.id) || choiceIds.has(choice.id) || !cleanText(choice.label, 80) || !ids.has(choice.targetId)) fail();
      choiceIds.add(choice.id);
    }
    if (scene.reply && (!cleanText(scene.reply.prompt, 240) || !cleanText(scene.reply.speaker, 80)
      || !cleanText(scene.reply.fallback, 400) || !Array.isArray(scene.reply.rules) || scene.reply.rules.length > 6
      || scene.reply.rules.some(rule => !cleanText(rule?.keyword, 60) || !cleanText(rule.response, 400) ||
        (rule.choiceId && !choiceIds.has(rule.choiceId))))) fail();
    for (const line of scene.lines) {
      if (!line || typeof line.text !== "string" || line.text.length > 24_000 || !Number.isFinite(line.at) || line.at < 0 || line.at > scene.duration) fail();
      for (const [key, kind] of [["image","image"],["audio","audio"]]) {
        if (line[key] !== undefined && (typeof line[key] !== "string" || !(line[key].startsWith("https://") || line[key].startsWith("data:" + kind + "/")))) fail();
      }
    }
  }
  const sceneMap = new Map(plan.scenes.map(scene => [scene.id, scene]));
  const visited = new Set();
  const pending = new Set();
  function visit(id) {
    if (pending.has(id)) fail();
    if (visited.has(id)) return;
    pending.add(id);
    for (const choice of sceneMap.get(id).choices) visit(choice.targetId);
    pending.delete(id);
    visited.add(id);
  }
  visit(plan.entry);
  if (visited.size !== ids.size) fail();
}
const limits = new Map();
function eventAllowed(address) {
  const now = Date.now();
  if (limits.size >= 1000) for (const [key, value] of limits) if (now - value.time >= 60000) limits.delete(key);
  const prev = limits.get(address);
  if (!prev && limits.size >= 10000) return false;
  const value = !prev || now - prev.time >= 60000 ? { time: now, count: 0 } : prev;
  limits.set(address, value);
  return ++value.count <= 180;
}
function appendVersion(id, manifest) {
  const next = (versions.all(id)[0]?.version ?? 0) + 1;
  const reviewToken = token();
  db.prepare("INSERT INTO versions VALUES (?,?,?,?,?,?)").run(id, next, hash(reviewToken), manifest.title, JSON.stringify(manifest), Date.now());
  return { version: next, reviewToken };
}
async function api(req, res, path) {
  const method = req.method;
  const route = path.split("/").filter(Boolean);
  const id = route[2];
  const action = route[3];
  const authorization = req.headers.authorization?.startsWith("Bearer ") ? req.headers.authorization.slice(7) : "";
  if (route[1] !== "releases") return send(res, 404, { error: "Unknown endpoint." });
  if (!id && method === "POST") {
    if (process.env.LVNCHAT_CREATE_KEY && req.headers["x-studio-key"] !== process.env.LVNCHAT_CREATE_KEY)
      return send(res, 403, { error: "Enter the publishing key configured for this server." });
    const manifest = (await body(req))?.manifest;
    validateManifest(manifest);
    const publicId = randomBytes(12).toString("base64url");
    const manageToken = token();
    db.exec("BEGIN");
    try {
      db.prepare("INSERT INTO releases(id,secret) VALUES(?,?)").run(publicId, hash(manageToken));
      const result = appendVersion(publicId, manifest);
      db.exec("COMMIT");
      return send(res, 201, { id: publicId, manageToken, ...result });
    } catch (error) { db.exec("ROLLBACK"); throw error; }
  }
  const release = simpleId(id) ? byRelease.get(id) : undefined;
  if (!release) return send(res, 404, { error: "Episode not found." });
  if (method === "GET" && (action === "play" || action === "review")) {
    const requested = action === "play" ? release.active : Number(route[4]);
    const item = Number.isInteger(requested) ? getVersion.get(id, requested) : undefined;
    if (!item || (action === "review" && hash(route[5] || "") !== item.review)) return send(res, 404, { error: "This episode or review link is unavailable." });
    return send(res, 200, { version: item.version, manifest: JSON.parse(item.payload), review: action === "review" });
  }
  if (method === "POST" && action === "events") {
    if (!eventAllowed(req.socket.remoteAddress)) return send(res, 429, {});
    const { version, run, kind, scene, choice = "" } = (await body(req, 2048)) ?? {};
    if (!Number.isInteger(version) || !simpleId(run) || !simpleId(scene) || !["start","scene","choice","ending"].includes(kind))
      return send(res, 400, {});
    const item = getVersion.get(id, version);
    if (!item || (kind === "start" && !publicAccess(release, version))) return send(res, 400, {});
    const manifest = JSON.parse(item.payload);
    const target = manifest.scenes.find(value => value.id === scene);
    if (!target || (kind === "start" && scene !== manifest.entry) || (kind === "ending" && target.choices.length)
      || (kind === "choice" ? !target.choices.some(value => value.id === choice) : choice !== "")) return send(res, 400, {});
    if (kind !== "start" && !db.prepare("SELECT 1 FROM release_events WHERE release_id=? AND version=? AND run=? AND kind='start'").get(id, version, run))
      return send(res, 400, {});
    if (kind === "choice" || kind === "ending") {
      if (!db.prepare("SELECT 1 FROM release_events WHERE release_id=? AND version=? AND run=? AND kind='scene' AND scene=?").get(id, version, run, scene))
        return send(res, 400, {});
    }
    db.prepare("INSERT OR IGNORE INTO release_events VALUES (?,?,?,?,?,?)").run(id, version, run, kind, scene, choice);
    return send(res, 200, { ok: true });
  }
  if (!authorization || hash(authorization) !== release.secret) return send(res, 403, { error: "Creator access required." });
  if (method === "POST" && action === "versions") {
    const manifest = (await body(req))?.manifest;
    validateManifest(manifest);
    return send(res, 201, appendVersion(id, manifest));
  }
  if (method === "PUT" && action === "active") {
    const { version } = (await body(req, 2048)) ?? {};
    if (version !== null && (!Number.isInteger(version) || !getVersion.get(id, version))) return send(res, 400, { error: "Choose an existing version." });
    db.prepare("UPDATE releases SET active=? WHERE id=?").run(version, id);
    return send(res, 200, { active: version });
  }
  if (method === "GET" && action === "metrics") {
    const version = Number(route[4]);
    const item = Number.isInteger(version) ? getVersion.get(id, version) : undefined;
    if (!item) return send(res, 404, { error: "Version unavailable." });
    const manifest = JSON.parse(item.payload);
    const counts = db.prepare("SELECT kind,scene,choice,COUNT(*) AS count FROM release_events WHERE release_id=? AND version=? GROUP BY kind,scene,choice").all(id, version);
    const count = (kind, scene, choice = "") => counts.find(row => row.kind === kind && row.scene === scene && row.choice === choice)?.count || 0;
    return send(res, 200, { starts: count("start", manifest.entry), scenes: manifest.scenes.map(scene => ({
      title: scene.title, entered: count("scene", scene.id), ended: count("ending", scene.id),
      choices: scene.choices.map(choice => ({ label: choice.label, count: count("choice", scene.id, choice.id) })),
    })) });
  }
  if (method === "GET" && action === "versions") return send(res, 200, { active: release.active, versions: versions.all(id) });
  return send(res, 404, { error: "Unknown endpoint." });
}

const server = createServer(async (req, res) => {
  try {
    const path = decodeURIComponent(new URL(req.url, "http://localhost").pathname);
    if (path.startsWith("/api/")) return await api(req, res, path);
    if (req.method !== "GET" && req.method !== "HEAD") return send(res, 405, { error: "Method not supported." });
    const route = path === "/" || /^\/(?:play|review)\//.test(path) || /^\/(?:studio|help|privacy|account|admin)\/?$/.test(path);
    const file = route ? resolve(root, "index.html") : resolve(root, "." + path);
    if (!file.startsWith(root + sep)) return send(res, 404, {});
    let info;
    try { info = statSync(file); } catch { return send(res, 404, {}); }
    if (!info.isFile()) return send(res, 404, {});
    res.writeHead(200, { "Content-Type": mime[extname(file)] || "application/octet-stream", "Content-Length": info.size,
      "Referrer-Policy": "no-referrer", "X-Content-Type-Options": "nosniff", "Cross-Origin-Resource-Policy": "same-origin" });
    if (req.method === "HEAD") return res.end();
    const stream = createReadStream(file);
    stream.on("error", () => res.destroy());
    stream.pipe(res);
  } catch (error) {
    if (res.headersSent) return res.destroy();
    if (!error.status) console.error(error.message);
    send(res, error.status || 500, { error: error.status ? error.message : "The server could not complete that request." });
  }
});
server.listen(Number(process.env.PORT || 4173), process.env.HOST || "127.0.0.1", () => {
  const address = server.address();
  console.log(`LvnChat is running at http://${address.address}:${address.port}`);
});
