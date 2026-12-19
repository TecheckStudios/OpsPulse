import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { after, before, test } from "node:test";

const directory = await mkdtemp(join(tmpdir(), "opspulse-api-test-"));
const serverPath = resolve("server.mjs");
let server;
let baseUrl;
let demoCookie;
let demoSiteId;
let demoAssets;
let demoMetrics;

async function json(path, { cookie, ...options } = {}) {
  const headers = new Headers(options.headers);
  if (cookie) headers.set("Cookie", cookie);
  if (options.body && !headers.has("Content-Type")) headers.set("Content-Type", "application/json");
  const response = await fetch(`${baseUrl}${path}`, { ...options, headers });
  const body = await response.json();
  return { response, body };
}

before(async () => {
  server = spawn(process.execPath, [serverPath], {
    cwd: resolve("."),
    env: {
      ...process.env,
      HOST: "127.0.0.1",
      PORT: "0",
      OPSPULSE_DB_PATH: join(directory, "test.sqlite"),
      ENABLE_SIMULATOR: "false",
      NODE_ENV: "test",
    },
    stdio: ["ignore", "pipe", "pipe"],
  });
  let output = "";
  const ready = new Promise((resolveReady, rejectReady) => {
    const timeout = setTimeout(() => rejectReady(new Error(`API did not start. Output: ${output}`)), 10_000);
    server.stdout.on("data", (chunk) => {
      output += chunk.toString();
      const match = output.match(/OpsPulse API listening on http:\/\/127\.0\.0\.1:(\d+)/);
      if (match) {
        clearTimeout(timeout);
        resolveReady(Number(match[1]));
      }
    });
    server.once("error", (error) => {
      clearTimeout(timeout);
      rejectReady(error);
    });
    server.once("exit", (code) => {
      clearTimeout(timeout);
      rejectReady(new Error(`API exited before starting (${code}). ${output}`));
    });
  });
  const chosenPort = await ready;
  baseUrl = `http://127.0.0.1:${chosenPort}`;
  const login = await json("/api/auth/login", {
    method: "POST",
    body: JSON.stringify({ email: "demo@opspulse.local", password: "DemoPass!234" }),
  });
  assert.equal(login.response.status, 200);
  demoCookie = login.response.headers.get("set-cookie").split(";")[0];
  const me = await json("/api/auth/me", { cookie: demoCookie });
  demoSiteId = me.body.user.siteId;
  const [assets, metrics] = await Promise.all([
    json(`/api/assets?siteId=${demoSiteId}`, { cookie: demoCookie }),
    json("/api/metrics", { cookie: demoCookie }),
  ]);
  demoAssets = assets.body;
  demoMetrics = metrics.body;
});

after(async () => {
  if (server && server.exitCode === null) {
    server.kill("SIGTERM");
    await once(server, "exit");
  }
  await rm(directory, { recursive: true, force: true });
});

test("company registration creates a separate tenant and blocks cross-tenant site access", async () => {
  const registration = await json("/api/auth/register", {
    method: "POST",
    body: JSON.stringify({
      companyName: "Example Works",
      siteName: "North Factory",
      name: "Factory Admin",
      email: "admin@example.test",
      password: "LongEnoughPassword123!",
    }),
  });
  assert.equal(registration.response.status, 201);
  const companyCookie = registration.response.headers.get("set-cookie").split(";")[0];
  const ownAssets = await json(`/api/assets?siteId=${registration.body.user.siteId}`, { cookie: companyCookie });
  assert.deepEqual(ownAssets.body, []);
  const foreignSite = await json(`/api/assets?siteId=${demoSiteId}`, { cookie: companyCookie });
  assert.equal(foreignSite.response.status, 404);
  assert.equal(foreignSite.body.error, "Site was not found in this company.");
});

test("manual readings are persisted and immediately produce threshold alerts", async () => {
  const asset = demoAssets.find((item) => item.name === "Conveyor 04");
  const temperature = demoMetrics.find((item) => item.name === "Temperature");
  const saved = await json("/api/readings", {
    method: "POST",
    cookie: demoCookie,
    body: JSON.stringify({ assetId: asset.id, metricId: temperature.id, value: 78 }),
  });
  assert.equal(saved.response.status, 201);
  assert.equal(saved.body.value, 78);
  const alerts = await json(`/api/alerts?siteId=${demoSiteId}`, { cookie: demoCookie });
  assert.ok(alerts.body.some((alert) => alert.assetId === asset.id && alert.value === 78));
});

test("company admins can configure metrics and attach them to new equipment", async () => {
  const registration = await json("/api/auth/register", {
    method: "POST",
    body: JSON.stringify({
      companyName: "Metric Works",
      siteName: "Line 1",
      name: "Metric Admin",
      email: "metrics@example.test",
      password: "AnotherLongPassword123!",
    }),
  });
  const cookie = registration.response.headers.get("set-cookie").split(";")[0];
  const metric = await json("/api/metrics", {
    method: "POST",
    cookie,
    body: JSON.stringify({ name: "Flow rate", unit: "L/min", lowThreshold: 10, highThreshold: 80 }),
  });
  assert.equal(metric.response.status, 201);
  const asset = await json("/api/assets", {
    method: "POST",
    cookie,
    body: JSON.stringify({
      siteId: registration.body.user.siteId,
      name: "Cooling pump",
      category: "Pump",
      location: "Line 1",
      metricIds: [metric.body.id],
    }),
  });
  assert.equal(asset.response.status, 201);
  const reading = await json("/api/readings", {
    method: "POST",
    cookie,
    body: JSON.stringify({ assetId: asset.body.id, metricId: metric.body.id, value: 42 }),
  });
  assert.equal(reading.response.status, 201);
  const assets = await json(`/api/assets?siteId=${registration.body.user.siteId}`, { cookie });
  assert.equal(assets.body[0].metrics[0].latest.value, 42);
  const invalidAsset = await json("/api/assets", {
    method: "POST",
    cookie,
    body: JSON.stringify({
      siteId: registration.body.user.siteId,
      name: "Invalid pump",
      category: "Pump",
      location: "Line 1",
      metricIds: ["not-a-company-metric"],
    }),
  });
  assert.equal(invalidAsset.response.status, 400);
  const afterInvalid = await json(`/api/assets?siteId=${registration.body.user.siteId}`, { cookie });
  assert.equal(afterInvalid.body.length, 1);
});

test("maintenance requests follow the shared lifecycle and reject invalid transitions", async () => {
  const asset = demoAssets[0];
  const memberCreated = await json("/api/team", {
    method: "POST",
    cookie: demoCookie,
    body: JSON.stringify({
      siteId: demoSiteId,
      name: "Maintenance Technician",
      email: "maintenance-tech@example.test",
      password: "TechnicianPassword123!",
      role: "Technician",
    }),
  });
  assert.equal(memberCreated.response.status, 201);
  assert.equal(memberCreated.body.role, "Technician");
  const members = await json("/api/team", { cookie: demoCookie });
  const assignee = members.body.find((member) => member.email === "maintenance-tech@example.test");
  assert.ok(assignee);
  const created = await json("/api/work-requests", {
    method: "POST",
    cookie: demoCookie,
    body: JSON.stringify({
      siteId: demoSiteId,
      assetId: asset.id,
      title: "Test request",
      description: "Test maintenance flow.",
      priority: "High",
    }),
  });
  assert.equal(created.response.status, 201);
  assert.equal(created.body.status, "Submitted");
  const skipped = await json(`/api/work-requests/${created.body.id}`, {
    method: "PATCH",
    cookie: demoCookie,
    body: JSON.stringify({ status: "Completed" }),
  });
  assert.equal(skipped.response.status, 409);

  let request = created.body;
  for (const status of ["Assigned", "In progress", "Completed"]) {
    const updated = await json(`/api/work-requests/${request.id}`, {
      method: "PATCH",
      cookie: demoCookie,
      body: JSON.stringify({
        status,
        ...(status === "Assigned" ? { assignedToId: assignee.id } : {}),
      }),
    });
    assert.equal(updated.response.status, 200);
    assert.equal(updated.body.status, status);
    request = updated.body;
  }
});

test("site event stream publishes newly submitted readings", async () => {
  const controller = new AbortController();
  const response = await fetch(`${baseUrl}/api/events?siteId=${demoSiteId}`, {
    headers: { Cookie: demoCookie },
    signal: controller.signal,
  });
  assert.equal(response.status, 200);
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  const initial = await reader.read();
  assert.match(decoder.decode(initial.value), /"type":"connected"/);

  const asset = demoAssets.find((item) => item.name === "Conveyor 04");
  const vibration = demoMetrics.find((item) => item.name === "Vibration");
  await json("/api/readings", {
    method: "POST",
    cookie: demoCookie,
    body: JSON.stringify({ assetId: asset.id, metricId: vibration.id, value: 5.3 }),
  });
  const event = await reader.read();
  assert.match(decoder.decode(event.value), /"type":"reading\.created"/);
  controller.abort();
});
