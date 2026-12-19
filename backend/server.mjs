import { createHash, randomBytes, scryptSync, timingSafeEqual } from "node:crypto";
import { mkdirSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { createServer } from "node:http";
import { DatabaseSync } from "node:sqlite";

const port = Number(process.env.PORT ?? 4174);
const host = process.env.HOST ?? "127.0.0.1";
const databasePath = resolve(process.env.OPSPULSE_DB_PATH ?? "./data/opspulse.sqlite");
const demoEnabled = process.env.NODE_ENV !== "production" && process.env.SEED_DEMO_DATA !== "false";
const cookieName = "opspulse_session";
const sessionLifetimeSeconds = 60 * 60 * 12;

mkdirSync(dirname(databasePath), { recursive: true });

const db = new DatabaseSync(databasePath);
db.exec(`
  PRAGMA foreign_keys = ON;
  PRAGMA journal_mode = WAL;
  CREATE TABLE IF NOT EXISTS companies (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    created_at TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS sites (
    id TEXT PRIMARY KEY,
    company_id TEXT NOT NULL REFERENCES companies(id),
    name TEXT NOT NULL,
    created_at TEXT NOT NULL,
    UNIQUE(company_id, name)
  );
  CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY,
    company_id TEXT NOT NULL REFERENCES companies(id),
    site_id TEXT NOT NULL REFERENCES sites(id),
    name TEXT NOT NULL,
    email TEXT NOT NULL UNIQUE COLLATE NOCASE,
    password_hash TEXT NOT NULL,
    role TEXT NOT NULL CHECK(role IN ('Admin', 'Maintenance manager', 'Technician', 'Viewer')),
    created_at TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS sessions (
    token_hash TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    expires_at TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS metric_definitions (
    id TEXT PRIMARY KEY,
    company_id TEXT NOT NULL REFERENCES companies(id),
    name TEXT NOT NULL,
    unit TEXT NOT NULL,
    low_threshold REAL,
    high_threshold REAL,
    created_at TEXT NOT NULL,
    UNIQUE(company_id, name)
  );
  CREATE TABLE IF NOT EXISTS assets (
    id TEXT PRIMARY KEY,
    company_id TEXT NOT NULL REFERENCES companies(id),
    site_id TEXT NOT NULL REFERENCES sites(id),
    name TEXT NOT NULL,
    category TEXT NOT NULL,
    location TEXT NOT NULL,
    created_at TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS asset_metrics (
    asset_id TEXT NOT NULL REFERENCES assets(id) ON DELETE CASCADE,
    metric_id TEXT NOT NULL REFERENCES metric_definitions(id) ON DELETE CASCADE,
    PRIMARY KEY(asset_id, metric_id)
  );
  CREATE TABLE IF NOT EXISTS readings (
    id TEXT PRIMARY KEY,
    company_id TEXT NOT NULL REFERENCES companies(id),
    site_id TEXT NOT NULL REFERENCES sites(id),
    asset_id TEXT NOT NULL REFERENCES assets(id),
    metric_id TEXT NOT NULL REFERENCES metric_definitions(id),
    value REAL NOT NULL,
    recorded_at TEXT NOT NULL
  );
  CREATE INDEX IF NOT EXISTS readings_asset_metric_time ON readings(asset_id, metric_id, recorded_at DESC);
  CREATE TABLE IF NOT EXISTS work_requests (
    id TEXT PRIMARY KEY,
    company_id TEXT NOT NULL REFERENCES companies(id),
    site_id TEXT NOT NULL REFERENCES sites(id),
    asset_id TEXT NOT NULL REFERENCES assets(id),
    title TEXT NOT NULL,
    description TEXT NOT NULL,
    priority TEXT NOT NULL CHECK(priority IN ('Low', 'Normal', 'High', 'Urgent')),
    status TEXT NOT NULL CHECK(status IN ('Submitted', 'Assigned', 'In progress', 'Completed')),
    requested_by TEXT NOT NULL REFERENCES users(id),
    assigned_to TEXT REFERENCES users(id),
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );
  CREATE INDEX IF NOT EXISTS work_requests_site_status ON work_requests(site_id, status, created_at DESC);
`);

const subscriptions = new Set();
let demoCompanyId = null;
let demoInterval = null;

function now() {
  return new Date().toISOString();
}

function id() {
  return randomBytes(16).toString("hex");
}

function hashToken(token) {
  return createHash("sha256").update(token).digest("hex");
}

function hashPassword(password, salt = randomBytes(16).toString("hex")) {
  const hash = scryptSync(password, salt, 64).toString("hex");
  return `${salt}:${hash}`;
}

function verifyPassword(password, storedHash) {
  const [salt, expectedHex] = storedHash.split(":");
  if (!salt || !expectedHex) return false;
  const actual = scryptSync(password, salt, 64);
  const expected = Buffer.from(expectedHex, "hex");
  return expected.length === actual.length && timingSafeEqual(expected, actual);
}

function seedDemoData() {
  if (!demoEnabled) return;

  const existing = db.prepare("SELECT id FROM companies WHERE name = ?").get("Northstar Components (Demo)");
  if (existing) {
    demoCompanyId = existing.id;
    return;
  }

  const companyId = id();
  const siteId = id();
  const userId = id();
  const createdAt = now();
  const demoPassword = process.env.OPSPULSE_DEMO_PASSWORD ?? "DemoPass!234";

  db.exec("BEGIN IMMEDIATE");
  try {
    db.prepare("INSERT INTO companies(id, name, created_at) VALUES (?, ?, ?)")
      .run(companyId, "Northstar Components (Demo)", createdAt);
    db.prepare("INSERT INTO sites(id, company_id, name, created_at) VALUES (?, ?, ?, ?)")
      .run(siteId, companyId, "Riverside Plant", createdAt);
    db.prepare(`INSERT INTO users(id, company_id, site_id, name, email, password_hash, role, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)`)
      .run(userId, companyId, siteId, "Demo Administrator", "demo@opspulse.local", hashPassword(demoPassword), "Admin", createdAt);

    const insertMetric = db.prepare(`INSERT INTO metric_definitions
      (id, company_id, name, unit, low_threshold, high_threshold, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)`);
    const metricIds = new Map();
    for (const [name, unit, low, high] of [
      ["Temperature", "°C", 0, 65],
      ["Vibration", "mm/s", 0, 8],
      ["Pressure", "psi", 25, 80],
    ]) {
      const metricId = id();
      metricIds.set(name, metricId);
      insertMetric.run(metricId, companyId, name, unit, low, high, createdAt);
    }

    const insertAsset = db.prepare(`INSERT INTO assets
      (id, company_id, site_id, name, category, location, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)`);
    const insertAssetMetric = db.prepare("INSERT INTO asset_metrics(asset_id, metric_id) VALUES (?, ?)");
    const insertReading = db.prepare(`INSERT INTO readings
      (id, company_id, site_id, asset_id, metric_id, value, recorded_at) VALUES (?, ?, ?, ?, ?, ?, ?)`);
    const assetSpecs = [
      ["Conveyor 04", "Conveyor", "Production line A", [["Temperature", 72], ["Vibration", 4.7]]],
      ["Pump Station A", "Pump", "Utilities · North", [["Temperature", 48], ["Pressure", 71]]],
      ["Press Line 02", "Press", "Production line B", [["Vibration", 9.2], ["Pressure", 42]]],
      ["Chiller Unit 01", "HVAC", "Roof · Building 1", [["Temperature", 41], ["Pressure", 55]]],
    ];
    const assetIds = [];
    for (const [name, category, location, values] of assetSpecs) {
      const assetId = id();
      assetIds.push(assetId);
      insertAsset.run(assetId, companyId, siteId, name, category, location, createdAt);
      for (const [metricName, value] of values) {
        const metricId = metricIds.get(metricName);
        insertAssetMetric.run(assetId, metricId);
        insertReading.run(id(), companyId, siteId, assetId, metricId, value, createdAt);
      }
    }

    const insertRequest = db.prepare(`INSERT INTO work_requests
      (id, company_id, site_id, asset_id, title, description, priority, status, requested_by, assigned_to, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`);
    insertRequest.run(id(), companyId, siteId, assetIds[0], "Inspect bearing", "Check bearing temperature and vibration; record findings.", "Urgent", "Submitted", userId, null, createdAt, createdAt);
    insertRequest.run(id(), companyId, siteId, assetIds[1], "Replace filter", "Replace the pump intake filter and confirm pressure.", "Normal", "Assigned", userId, userId, createdAt, createdAt);
    insertRequest.run(id(), companyId, siteId, assetIds[2], "Safety check", "Inspect guards and verify emergency stop.", "High", "In progress", userId, userId, createdAt, createdAt);
    db.exec("COMMIT");
    demoCompanyId = companyId;
  } catch (error) {
    db.exec("ROLLBACK");
    throw error;
  }
}

seedDemoData();

function sendJson(response, status, body, extraHeaders = {}) {
  response.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff",
    ...extraHeaders,
  });
  response.end(JSON.stringify(body));
}

function fail(status, message) {
  const error = new Error(message);
  error.status = status;
  return error;
}

async function readJson(request) {
  let raw = "";
  for await (const chunk of request) {
    raw += chunk;
    if (raw.length > 256_000) throw fail(413, "Request body is too large.");
  }
  if (!raw) return {};
  try {
    const value = JSON.parse(raw);
    if (value === null || Array.isArray(value) || typeof value !== "object") {
      throw new Error("Expected an object.");
    }
    return value;
  } catch {
    throw fail(400, "Request body must be valid JSON.");
  }
}

function requiredText(value, label, maxLength = 120) {
  if (typeof value !== "string" || !value.trim() || value.trim().length > maxLength) {
    throw fail(400, `${label} is required and must be at most ${maxLength} characters.`);
  }
  return value.trim();
}

function optionalNumber(value, label) {
  if (value === null || value === undefined || value === "") return null;
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) throw fail(400, `${label} must be a finite number.`);
  return parsed;
}

function getCookie(request, name) {
  const header = request.headers.cookie ?? "";
  for (const part of header.split(";")) {
    const [key, ...valueParts] = part.trim().split("=");
    if (key === name) return valueParts.join("=");
  }
  return null;
}

function setSessionCookie(response, token) {
  const secure = process.env.NODE_ENV === "production" ? "; Secure" : "";
  response.setHeader("Set-Cookie", `${cookieName}=${token}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${sessionLifetimeSeconds}${secure}`);
}

function clearSessionCookie(response) {
  response.setHeader("Set-Cookie", `${cookieName}=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0`);
}

function currentUser(request) {
  const token = getCookie(request, cookieName);
  if (!token) return null;
  return db.prepare(`SELECT u.id, u.company_id AS companyId, u.site_id AS siteId, u.name, u.email, u.role,
      c.name AS companyName
    FROM sessions s
    JOIN users u ON u.id = s.user_id
    JOIN companies c ON c.id = u.company_id
    WHERE s.token_hash = ? AND s.expires_at > ?`)
    .get(hashToken(token), now()) ?? null;
}

function requireUser(request) {
  const user = currentUser(request);
  if (!user) throw fail(401, "Please sign in to access this workspace.");
  return user;
}

function requireAdmin(user) {
  if (user.role !== "Admin") throw fail(403, "Administrator access is required.");
}

function getSiteForUser(siteId, user) {
  const site = db.prepare("SELECT id, company_id AS companyId, name FROM sites WHERE id = ? AND company_id = ?")
    .get(siteId || user.siteId, user.companyId);
  if (!site) throw fail(404, "Site was not found in this company.");
  return site;
}

function createSession(response, userId) {
  const token = randomBytes(32).toString("base64url");
  const expiresAt = new Date(Date.now() + sessionLifetimeSeconds * 1000).toISOString();
  db.prepare("INSERT INTO sessions(token_hash, user_id, expires_at) VALUES (?, ?, ?)")
    .run(hashToken(token), userId, expiresAt);
  setSessionCookie(response, token);
}

function safeUser(user) {
  return {
    id: user.id,
    companyId: user.companyId,
    companyName: user.companyName,
    siteId: user.siteId,
    name: user.name,
    email: user.email,
    role: user.role,
  };
}

function broadcast(siteId, event) {
  const payload = `data: ${JSON.stringify(event)}\n\n`;
  for (const subscription of subscriptions) {
    if (subscription.siteId === siteId && !subscription.response.destroyed) {
      subscription.response.write(payload);
    }
  }
}

function metricReadings(assetId, companyId) {
  const metrics = db.prepare(`SELECT m.id, m.name, m.unit, m.low_threshold AS lowThreshold,
      m.high_threshold AS highThreshold
    FROM asset_metrics am
    JOIN metric_definitions m ON m.id = am.metric_id
    WHERE am.asset_id = ? AND m.company_id = ?
    ORDER BY m.name`).all(assetId, companyId);
  const latest = db.prepare(`SELECT value, recorded_at AS recordedAt FROM readings
    WHERE asset_id = ? AND metric_id = ? ORDER BY recorded_at DESC, rowid DESC LIMIT 1`);
  return metrics.map((metric) => ({
    ...metric,
    latest: latest.get(assetId, metric.id) ?? null,
  }));
}

function assetStatus(metrics) {
  const outside = metrics.filter(({ latest, lowThreshold, highThreshold }) =>
    latest && ((lowThreshold !== null && latest.value < lowThreshold) ||
      (highThreshold !== null && latest.value > highThreshold)));
  if (outside.some(({ latest, highThreshold }) => highThreshold !== null && latest.value > highThreshold * 1.15)) {
    return "Critical";
  }
  return outside.length ? "Attention" : "Operational";
}

function listAssets(site, user) {
  return db.prepare(`SELECT id, name, category, location, created_at AS createdAt
    FROM assets WHERE company_id = ? AND site_id = ? ORDER BY name`)
    .all(user.companyId, site.id)
    .map((asset) => {
      const metrics = metricReadings(asset.id, user.companyId);
      return { ...asset, status: assetStatus(metrics), metrics };
    });
}

function listAlerts(site, user) {
  return listAssets(site, user).flatMap((asset) => asset.metrics.flatMap((metric) => {
    const value = metric.latest?.value;
    if (value === undefined) return [];
    const above = metric.highThreshold !== null && value > metric.highThreshold;
    const below = metric.lowThreshold !== null && value < metric.lowThreshold;
    if (!above && !below) return [];
    return [{
      id: `${asset.id}:${metric.id}`,
      assetId: asset.id,
      asset: asset.name,
      metric: metric.name,
      value,
      unit: metric.unit,
      threshold: above ? metric.highThreshold : metric.lowThreshold,
      severity: asset.status === "Critical" ? "Critical" : "High",
      recordedAt: metric.latest.recordedAt,
      message: `${metric.name} is ${above ? "above" : "below"} its configured threshold.`,
    }];
  }));
}

function addReading(user, assetId, metricId, value) {
  const asset = db.prepare(`SELECT id, site_id AS siteId FROM assets WHERE id = ? AND company_id = ?`)
    .get(assetId, user.companyId);
  if (!asset) throw fail(404, "Equipment was not found in this company.");
  const metric = db.prepare(`SELECT id, name, unit FROM metric_definitions WHERE id = ? AND company_id = ?`)
    .get(metricId, user.companyId);
  if (!metric) throw fail(404, "Metric was not found in this company.");
  const assigned = db.prepare("SELECT 1 FROM asset_metrics WHERE asset_id = ? AND metric_id = ?")
    .get(assetId, metricId);
  if (!assigned) throw fail(400, "This metric is not enabled for the selected equipment.");
  const reading = { id: id(), assetId, siteId: asset.siteId, metricId, metric: metric.name, unit: metric.unit, value, recordedAt: now() };
  db.prepare(`INSERT INTO readings(id, company_id, site_id, asset_id, metric_id, value, recorded_at)
    VALUES (?, ?, ?, ?, ?, ?, ?)`)
    .run(reading.id, user.companyId, reading.siteId, assetId, metricId, value, reading.recordedAt);
  broadcast(asset.siteId, { type: "reading.created", reading });
  return reading;
}

function seedReadingSimulation() {
  if (!demoEnabled || process.env.ENABLE_SIMULATOR === "false" || !demoCompanyId) return;
  const intervalMs = Math.max(10_000, Number(process.env.SIMULATOR_INTERVAL_MS ?? 30_000));
  demoInterval = setInterval(() => {
    try {
      const user = db.prepare("SELECT id, company_id AS companyId FROM users WHERE company_id = ? LIMIT 1").get(demoCompanyId);
      if (!user) return;
      const assets = db.prepare("SELECT id FROM assets WHERE company_id = ?").all(demoCompanyId);
      for (const asset of assets) {
        const metrics = metricReadings(asset.id, demoCompanyId);
        for (const metric of metrics) {
          if (!metric.latest) continue;
          const jitter = metric.name === "Temperature" ? 1.2 : metric.name === "Vibration" ? 0.35 : 1.5;
          const nextValue = Math.max(0, Math.round((metric.latest.value + (Math.random() * 2 - 1) * jitter) * 10) / 10);
          addReading(user, asset.id, metric.id, nextValue);
        }
      }
    } catch (error) {
      console.error("Demo telemetry simulation failed:", error);
    }
  }, intervalMs);
  demoInterval.unref();
}

seedReadingSimulation();

async function handle(request, response) {
  const url = new URL(request.url, `http://${request.headers.host ?? "localhost"}`);
  const method = request.method ?? "GET";
  const path = url.pathname;

  if (method === "GET" && path === "/api/health") {
    return sendJson(response, 200, { status: "ok", demoEnabled });
  }

  if (method === "POST" && path === "/api/auth/register") {
    const body = await readJson(request);
    const companyName = requiredText(body.companyName, "Company name");
    const siteName = requiredText(body.siteName, "Site name");
    const name = requiredText(body.name, "Name");
    const email = requiredText(body.email, "Email", 180).toLowerCase();
    const password = requiredText(body.password, "Password", 128);
    if (password.length < 12) throw fail(400, "Password must be at least 12 characters.");
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw fail(400, "Enter a valid email address.");
    if (db.prepare("SELECT 1 FROM users WHERE email = ?").get(email)) throw fail(409, "An account with this email already exists.");
    const companyId = id();
    const siteId = id();
    const userId = id();
    const createdAt = now();
    db.exec("BEGIN IMMEDIATE");
    try {
      db.prepare("INSERT INTO companies(id, name, created_at) VALUES (?, ?, ?)")
        .run(companyId, companyName, createdAt);
      db.prepare("INSERT INTO sites(id, company_id, name, created_at) VALUES (?, ?, ?, ?)")
        .run(siteId, companyId, siteName, createdAt);
      db.prepare(`INSERT INTO users(id, company_id, site_id, name, email, password_hash, role, created_at)
        VALUES (?, ?, ?, ?, ?, ?, 'Admin', ?)`)
        .run(userId, companyId, siteId, name, email, hashPassword(password), createdAt);
      db.exec("COMMIT");
    } catch (error) {
      db.exec("ROLLBACK");
      if (String(error.message).includes("UNIQUE")) throw fail(409, "An account or workspace with that name already exists.");
      throw error;
    }
    createSession(response, userId);
    const user = db.prepare(`SELECT u.id, u.company_id AS companyId, c.name AS companyName, u.site_id AS siteId,
      u.name, u.email, u.role FROM users u JOIN companies c ON c.id = u.company_id WHERE u.id = ?`).get(userId);
    return sendJson(response, 201, { user: safeUser(user) });
  }

  if (method === "POST" && path === "/api/auth/login") {
    const body = await readJson(request);
    const email = requiredText(body.email, "Email", 180).toLowerCase();
    const password = requiredText(body.password, "Password", 128);
    const user = db.prepare(`SELECT u.id, u.company_id AS companyId, c.name AS companyName, u.site_id AS siteId,
      u.name, u.email, u.password_hash AS passwordHash, u.role
      FROM users u JOIN companies c ON c.id = u.company_id WHERE u.email = ?`).get(email);
    if (!user || !verifyPassword(password, user.passwordHash)) throw fail(401, "Email or password is incorrect.");
    createSession(response, user.id);
    return sendJson(response, 200, { user: safeUser(user) });
  }

  if (method === "POST" && path === "/api/auth/logout") {
    const token = getCookie(request, cookieName);
    if (token) db.prepare("DELETE FROM sessions WHERE token_hash = ?").run(hashToken(token));
    clearSessionCookie(response);
    return sendJson(response, 200, { signedOut: true });
  }

  if (method === "GET" && path === "/api/auth/me") {
    const user = currentUser(request);
    if (!user) return sendJson(response, 401, { error: "Please sign in to access this workspace." });
    return sendJson(response, 200, { user: safeUser(user) });
  }

  const user = requireUser(request);

  if (method === "GET" && path === "/api/sites") {
    return sendJson(response, 200, db.prepare("SELECT id, name FROM sites WHERE company_id = ? ORDER BY name").all(user.companyId));
  }

  if (method === "POST" && path === "/api/sites") {
    requireAdmin(user);
    const body = await readJson(request);
    const name = requiredText(body.name, "Site name");
    const siteId = id();
    try {
      db.prepare("INSERT INTO sites(id, company_id, name, created_at) VALUES (?, ?, ?, ?)")
        .run(siteId, user.companyId, name, now());
    } catch (error) {
      if (String(error.message).includes("UNIQUE")) throw fail(409, "A site with that name already exists.");
      throw error;
    }
    broadcast(siteId, { type: "site.created", siteId });
    return sendJson(response, 201, { id: siteId, name });
  }

  if (method === "GET" && path === "/api/team") {
    return sendJson(response, 200, db.prepare(`SELECT id, name, email, role FROM users
      WHERE company_id = ? ORDER BY name`).all(user.companyId));
  }

  if (method === "POST" && path === "/api/team") {
    requireAdmin(user);
    const body = await readJson(request);
    const site = getSiteForUser(body.siteId, user);
    const name = requiredText(body.name, "Name");
    const email = requiredText(body.email, "Email", 180).toLowerCase();
    const password = requiredText(body.password, "Password", 128);
    const role = requiredText(body.role, "Role", 32);
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw fail(400, "Enter a valid email address.");
    if (password.length < 12) throw fail(400, "Password must be at least 12 characters.");
    if (!["Admin", "Maintenance manager", "Technician", "Viewer"].includes(role)) {
      throw fail(400, "Choose a supported team role.");
    }
    const memberId = id();
    try {
      db.prepare(`INSERT INTO users(id, company_id, site_id, name, email, password_hash, role, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)`)
        .run(memberId, user.companyId, site.id, name, email, hashPassword(password), role, now());
    } catch (error) {
      if (String(error.message).includes("UNIQUE")) throw fail(409, "An account with this email already exists.");
      throw error;
    }
    return sendJson(response, 201, { id: memberId, name, email, role });
  }

  if (method === "GET" && path === "/api/metrics") {
    return sendJson(response, 200, db.prepare(`SELECT id, name, unit, low_threshold AS lowThreshold,
      high_threshold AS highThreshold FROM metric_definitions WHERE company_id = ? ORDER BY name`).all(user.companyId));
  }

  if (method === "POST" && path === "/api/metrics") {
    requireAdmin(user);
    const body = await readJson(request);
    const name = requiredText(body.name, "Metric name");
    const unit = requiredText(body.unit, "Unit", 24);
    const low = optionalNumber(body.lowThreshold, "Low threshold");
    const high = optionalNumber(body.highThreshold, "High threshold");
    if (low !== null && high !== null && low >= high) throw fail(400, "Low threshold must be less than high threshold.");
    const metricId = id();
    try {
      db.prepare(`INSERT INTO metric_definitions(id, company_id, name, unit, low_threshold, high_threshold, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?)`).run(metricId, user.companyId, name, unit, low, high, now());
    } catch (error) {
      if (String(error.message).includes("UNIQUE")) throw fail(409, "A metric with that name already exists.");
      throw error;
    }
    return sendJson(response, 201, { id: metricId, name, unit, lowThreshold: low, highThreshold: high });
  }

  if (method === "GET" && path === "/api/assets") {
    const site = getSiteForUser(url.searchParams.get("siteId"), user);
    return sendJson(response, 200, listAssets(site, user));
  }

  if (method === "POST" && path === "/api/assets") {
    requireAdmin(user);
    const body = await readJson(request);
    const site = getSiteForUser(body.siteId, user);
    const name = requiredText(body.name, "Equipment name");
    const category = requiredText(body.category, "Equipment type");
    const location = requiredText(body.location, "Location");
    const metricIds = Array.isArray(body.metricIds) ? body.metricIds : db.prepare("SELECT id FROM metric_definitions WHERE company_id = ?").all(user.companyId).map((metric) => metric.id);
    const safeMetricIds = metricIds.map((metricId) => requiredText(metricId, "Metric ID", 80));
    for (const metricId of safeMetricIds) {
      if (!db.prepare("SELECT 1 FROM metric_definitions WHERE id = ? AND company_id = ?").get(metricId, user.companyId)) {
        throw fail(400, "One or more selected metrics are not available in this company.");
      }
    }
    const assetId = id();
    db.exec("BEGIN IMMEDIATE");
    try {
      db.prepare(`INSERT INTO assets(id, company_id, site_id, name, category, location, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?)`).run(assetId, user.companyId, site.id, name, category, location, now());
      const assignMetric = db.prepare("INSERT INTO asset_metrics(asset_id, metric_id) VALUES (?, ?)");
      for (const metricId of safeMetricIds) assignMetric.run(assetId, metricId);
      db.exec("COMMIT");
    } catch (error) {
      db.exec("ROLLBACK");
      throw error;
    }
    const asset = listAssets(site, user).find((item) => item.id === assetId);
    broadcast(site.id, { type: "asset.created", asset });
    return sendJson(response, 201, asset);
  }

  if (method === "GET" && path === "/api/readings") {
    const site = getSiteForUser(url.searchParams.get("siteId"), user);
    const assetId = url.searchParams.get("assetId");
    if (assetId) {
      const asset = db.prepare("SELECT id FROM assets WHERE id = ? AND company_id = ? AND site_id = ?")
        .get(assetId, user.companyId, site.id);
      if (!asset) throw fail(404, "Equipment was not found in this site.");
    }
    const rows = db.prepare(`SELECT r.id, r.asset_id AS assetId, a.name AS asset, r.metric_id AS metricId,
      m.name AS metric, m.unit, r.value, r.recorded_at AS recordedAt
      FROM readings r JOIN assets a ON a.id = r.asset_id JOIN metric_definitions m ON m.id = r.metric_id
      WHERE r.company_id = ? AND r.site_id = ? ${assetId ? "AND r.asset_id = ?" : ""}
      ORDER BY r.recorded_at DESC, r.rowid DESC LIMIT 200`)
      .all(...(assetId ? [user.companyId, site.id, assetId] : [user.companyId, site.id]));
    return sendJson(response, 200, rows);
  }

  if (method === "POST" && path === "/api/readings") {
    const body = await readJson(request);
    const assetId = requiredText(body.assetId, "Equipment ID", 80);
    const metricId = requiredText(body.metricId, "Metric ID", 80);
    const value = optionalNumber(body.value, "Reading");
    if (value === null) throw fail(400, "Reading is required.");
    const asset = db.prepare("SELECT site_id AS siteId FROM assets WHERE id = ? AND company_id = ?")
      .get(assetId, user.companyId);
    if (!asset) throw fail(404, "Equipment was not found in this company.");
    getSiteForUser(asset.siteId, user);
    const reading = addReading(user, assetId, metricId, value);
    return sendJson(response, 201, reading);
  }

  if (method === "GET" && path === "/api/alerts") {
    const site = getSiteForUser(url.searchParams.get("siteId"), user);
    return sendJson(response, 200, listAlerts(site, user));
  }

  if (method === "GET" && path === "/api/dashboard") {
    const site = getSiteForUser(url.searchParams.get("siteId"), user);
    const assets = listAssets(site, user);
    const requests = db.prepare(`SELECT status, COUNT(*) AS count FROM work_requests
      WHERE company_id = ? AND site_id = ? AND status != 'Completed' GROUP BY status`).all(user.companyId, site.id);
    const openRequests = requests.reduce((sum, item) => sum + item.count, 0);
    const alerts = listAlerts(site, user);
    return sendJson(response, 200, {
      site,
      activeEquipment: assets.length,
      operational: assets.filter((asset) => asset.status === "Operational").length,
      needsAttention: assets.filter((asset) => asset.status === "Attention").length,
      critical: assets.filter((asset) => asset.status === "Critical").length,
      openRequests,
      activeAlerts: alerts.length,
      recentReadings: db.prepare(`SELECT r.id, a.name AS asset, m.name AS metric, m.unit, r.value,
        r.recorded_at AS recordedAt FROM readings r
        JOIN assets a ON a.id = r.asset_id JOIN metric_definitions m ON m.id = r.metric_id
        WHERE r.company_id = ? AND r.site_id = ? ORDER BY r.recorded_at DESC, r.rowid DESC LIMIT 8`)
        .all(user.companyId, site.id),
    });
  }

  if (method === "GET" && path === "/api/work-requests") {
    const site = getSiteForUser(url.searchParams.get("siteId"), user);
    return sendJson(response, 200, db.prepare(`SELECT w.id, w.asset_id AS assetId, a.name AS asset,
      w.title, w.description, w.priority, w.status, w.requested_by AS requestedById,
      requester.name AS requestedBy, w.assigned_to AS assignedToId, assignee.name AS assignedTo,
      w.created_at AS createdAt, w.updated_at AS updatedAt
      FROM work_requests w JOIN assets a ON a.id = w.asset_id
      JOIN users requester ON requester.id = w.requested_by
      LEFT JOIN users assignee ON assignee.id = w.assigned_to
      WHERE w.company_id = ? AND w.site_id = ?
      ORDER BY CASE w.priority WHEN 'Urgent' THEN 0 WHEN 'High' THEN 1 WHEN 'Normal' THEN 2 ELSE 3 END,
      w.created_at DESC`).all(user.companyId, site.id));
  }

  if (method === "POST" && path === "/api/work-requests") {
    const body = await readJson(request);
    const site = getSiteForUser(body.siteId, user);
    const assetId = requiredText(body.assetId, "Equipment ID", 80);
    const asset = db.prepare("SELECT id, name FROM assets WHERE id = ? AND company_id = ? AND site_id = ?")
      .get(assetId, user.companyId, site.id);
    if (!asset) throw fail(404, "Equipment was not found in this site.");
    const title = requiredText(body.title, "Request title");
    const description = requiredText(body.description, "Description", 2000);
    const priority = body.priority ?? "Normal";
    if (!["Low", "Normal", "High", "Urgent"].includes(priority)) throw fail(400, "Priority must be Low, Normal, High, or Urgent.");
    const requestId = id();
    const createdAt = now();
    db.prepare(`INSERT INTO work_requests(id, company_id, site_id, asset_id, title, description, priority,
      status, requested_by, assigned_to, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, 'Submitted', ?, NULL, ?, ?)`)
      .run(requestId, user.companyId, site.id, assetId, title, description, priority, user.id, createdAt, createdAt);
    const workRequest = db.prepare(`SELECT w.id, w.asset_id AS assetId, a.name AS asset, w.title, w.description,
      w.priority, w.status, w.requested_by AS requestedById, u.name AS requestedBy,
      w.created_at AS createdAt, w.updated_at AS updatedAt
      FROM work_requests w JOIN assets a ON a.id = w.asset_id JOIN users u ON u.id = w.requested_by WHERE w.id = ?`)
      .get(requestId);
    broadcast(site.id, { type: "work-request.created", request: workRequest });
    return sendJson(response, 201, workRequest);
  }

  const requestMatch = path.match(/^\/api\/work-requests\/([a-f0-9]+)$/);
  if (method === "PATCH" && requestMatch) {
    const body = await readJson(request);
    const requestId = requestMatch[1];
    const existing = db.prepare(`SELECT id, site_id AS siteId, status FROM work_requests
      WHERE id = ? AND company_id = ?`).get(requestId, user.companyId);
    if (!existing) throw fail(404, "Maintenance request was not found.");
    const site = getSiteForUser(existing.siteId, user);
    const transitions = {
      Submitted: ["Assigned"],
      Assigned: ["In progress"],
      "In progress": ["Completed"],
      Completed: [],
    };
    const nextStatus = requiredText(body.status, "Status", 24);
    if (!transitions[existing.status].includes(nextStatus)) {
      throw fail(409, `Cannot move a request from ${existing.status} to ${nextStatus}.`);
    }
    const assigneeId = body.assignedToId === undefined ? null : requiredText(body.assignedToId, "Assignee ID", 80);
    if (assigneeId && !db.prepare("SELECT 1 FROM users WHERE id = ? AND company_id = ?").get(assigneeId, user.companyId)) {
      throw fail(404, "Assignee was not found in this company.");
    }
    if (nextStatus === "Assigned" && !assigneeId) throw fail(400, "Choose an assignee before assigning the request.");
    db.prepare("UPDATE work_requests SET status = ?, assigned_to = COALESCE(?, assigned_to), updated_at = ? WHERE id = ? AND company_id = ?")
      .run(nextStatus, assigneeId, now(), requestId, user.companyId);
    const updated = db.prepare(`SELECT w.id, w.asset_id AS assetId, a.name AS asset, w.title, w.description,
      w.priority, w.status, w.requested_by AS requestedById, requester.name AS requestedBy,
      w.assigned_to AS assignedToId, assignee.name AS assignedTo, w.created_at AS createdAt, w.updated_at AS updatedAt
      FROM work_requests w JOIN assets a ON a.id = w.asset_id JOIN users requester ON requester.id = w.requested_by
      LEFT JOIN users assignee ON assignee.id = w.assigned_to WHERE w.id = ?`).get(requestId);
    broadcast(site.id, { type: "work-request.updated", request: updated });
    return sendJson(response, 200, updated);
  }

  if (method === "GET" && path === "/api/events") {
    const site = getSiteForUser(url.searchParams.get("siteId"), user);
    response.writeHead(200, {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache, no-transform",
      "Connection": "keep-alive",
      "X-Accel-Buffering": "no",
    });
    response.write(`data: ${JSON.stringify({ type: "connected", siteId: site.id })}\n\n`);
    const subscription = { siteId: site.id, response };
    subscriptions.add(subscription);
    const heartbeat = setInterval(() => response.write(": heartbeat\n\n"), 25_000);
    response.on("close", () => {
      clearInterval(heartbeat);
      subscriptions.delete(subscription);
    });
    return;
  }

  sendJson(response, 404, { error: "Endpoint was not found." });
}

const server = createServer(async (request, response) => {
  try {
    await handle(request, response);
  } catch (error) {
    if (response.headersSent) {
      response.destroy(error);
      return;
    }
    const status = Number.isInteger(error.status) ? error.status : 500;
    if (status >= 500) console.error("API request failed:", error);
    sendJson(response, status, { error: status === 500 ? "The server could not complete the request." : error.message });
  }
});

server.listen(port, host, () => {
  const address = server.address();
  console.log(`OpsPulse API listening on http://${host}:${address.port}`);
});

function shutdown() {
  if (demoInterval) clearInterval(demoInterval);
  for (const subscription of subscriptions) subscription.response.end();
  server.close(() => {
    db.close();
    process.exit(0);
  });
}

process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
