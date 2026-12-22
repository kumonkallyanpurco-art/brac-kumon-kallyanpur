import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import * as XLSX from "xlsx";

process.env.SESSION_SECRET = "test-session-secret-not-for-production";
process.env.DASHBOARD_ADMIN_PASSWORD = "test-admin-password";
process.env.DASHBOARD_INSTRUCTOR_PASSWORD = "test-instructor-password";
process.env.DROPBOX_APP_KEY = "test-dropbox-app-key";
process.env.SUPABASE_URL = "https://supabase.invalid";
process.env.SUPABASE_ANON_KEY = "test-publishable-key";
process.env.DASHBOARD_DATA_SECRET = "test-dashboard-data-secret";

const { issueToken, seal } = await import("../lib/server.js");
const login = (await import("../api/login.js")).default;
const chat = (await import("../api/chat.js")).default;
const sheet = (await import("../api/sheet.js")).default;
const workbooks = (await import("../api/workbooks.js")).default;
const dropboxConnect = (await import("../api/dropbox/connect.js")).default;
const dropboxExchange = (await import("../api/dropbox/exchange.js")).default;
const dropboxStatus = (await import("../api/dropbox/status.js")).default;

function response() {
  return {
    statusCode: 200,
    headers: {},
    status(code) { this.statusCode = code; return this; },
    setHeader(name, value) { this.headers[name.toLowerCase()] = value; },
    json(body) { this.body = body; return this; }
  };
}
function request(method, role, body = {}) {
  return {
    method, body, query: {},
    headers: role ? { authorization: "Bearer " + issueToken(role) } : {}
  };
}

test("temporary login requires no password and always grants read-only Instructor access", async () => {
  const noPassword = response();
  login(request("POST", null, {}), noPassword);
  assert.equal(noPassword.statusCode, 200);
  assert.equal(noPassword.body.role, "instructor");
  assert.equal(noPassword.body.accessMode, "temporary-read-only");
  assert.ok(noPassword.body.token);

  const attemptedAdmin = response();
  login(request("POST", null, { role: "admin", password: process.env.DASHBOARD_ADMIN_PASSWORD }), attemptedAdmin);
  assert.equal(attemptedAdmin.statusCode, 200);
  assert.equal(attemptedAdmin.body.role, "instructor");
});

test("old saved sessions are invalidated after switching to temporary access", async () => {
  const { createHmac } = await import("node:crypto");
  const payload = Buffer.from(JSON.stringify({ role: "admin", exp: Math.floor(Date.now() / 1000) + 3600, iss: "kallyanpur-center" })).toString("base64url");
  const signature = createHmac("sha256", process.env.SESSION_SECRET).update(payload).digest("base64url");
  const res = response();
  await chat({ method: "POST", body: { message: "hello" }, headers: { authorization: "Bearer " + payload + "." + signature } }, res);
  assert.equal(res.statusCode, 401);
});

test("all workbook APIs reject requests without a signed session", async () => {
  const chatRes = response();
  await chat(request("POST", null, { message: "hello" }), chatRes);
  assert.equal(chatRes.statusCode, 401);
  const sheetRes = response();
  await sheet(request("GET", null), sheetRes);
  assert.equal(sheetRes.statusCode, 401);
  const booksRes = response();
  workbooks(request("GET", null), booksRes);
  assert.equal(booksRes.statusCode, 401);
});

test("workbook list discovers every worksheet from the current Dropbox files", async () => {
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, XLSX.utils.aoa_to_sheet([["Header"], ["Value"]]), "Complete Sheet A");
  XLSX.utils.book_append_sheet(workbook, XLSX.utils.aoa_to_sheet([["Header"], ["Value"]]), "Complete Sheet B");
  const bytes = XLSX.write(workbook, { type: "buffer", bookType: "xlsx" });
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async (url) => {
    if (String(url).includes("/rest/v1/dashboard_private_config")) {
      return new Response(JSON.stringify([{
        dropbox_refresh_token: seal({ value: "test-refresh-token" }),
        dropbox_access_token: seal({ value: "test-access-token" }),
        access_expires_at: Date.now() + 3600000
      }]), { status: 200, headers: { "content-type": "application/json" } });
    }
    if (String(url).includes("content.dropboxapi.com/2/files/download")) {
      return new Response(bytes, { status: 200 });
    }
    throw new Error("Unexpected network request in workbook-list test: " + String(url));
  };
  try {
    const res = response();
    await workbooks(request("GET", "admin"), res);
    assert.equal(res.statusCode, 200);
    assert.equal(res.body.workbooks.length, 4);
    for (const book of res.body.workbooks) {
      assert.deepEqual(book.sheets, ["Complete Sheet A", "Complete Sheet B"]);
    }
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("Instructor cannot access the AI Assistant API or approval queue", async () => {
  const statusRes = response();
  await chat(request("POST", "instructor", { action: "status" }), statusRes);
  assert.equal(statusRes.statusCode, 403);
  assert.match(statusRes.body.error, /Admin only/);

  const readRes = response();
  await chat(request("POST", "instructor", { message: "How many active students?" }), readRes);
  assert.equal(readRes.statusCode, 403);
  assert.match(readRes.body.error, /Admin only/);

  const editRes = response();
  await chat(request("POST", "instructor", { message: "add expense 1500 Internet" }), editRes);
  assert.equal(editRes.statusCode, 403);
});

test("Employee In/Out attendance changes cannot be sent through Instructor AI access", async () => {
  const res = response();
  await chat(request("POST", "instructor", { message: "Rumpa In 10:00 Out 18:00" }), res);
  assert.equal(res.statusCode, 403);
  assert.match(res.body.error, /Admin only/);
  assert.equal(res.body.pending_request_id, undefined);
});

test("unsupported Excel edits are rejected before any preview request is created", async () => {
  const messages = [
    "change student level to 4A",
    "update class time to 4pm",
    "add fee payment for Umar",
    "update employee salary",
    "edit expense category",
    "apply leave for Rumpa",
    "mark royalty paid"
  ];
  for (const role of ["admin"]) {
    for (const message of messages) {
      const res = response();
      await chat(request("POST", role, { message }), res);
      assert.equal(res.statusCode, 200, message);
      assert.equal(res.body.mode, "read_only", message);
      assert.match(res.body.answer, /সমর্থিত নয়/, message);
      assert.equal(res.body.pending_request_id, undefined, message);
    }
  }
});

test("Dropbox OAuth endpoints require an Admin session", async () => {
  for (const handler of [dropboxConnect, dropboxExchange, dropboxStatus]) {
    const noSession = response();
    await handler(request(handler === dropboxConnect || handler === dropboxStatus ? "GET" : "POST", null), noSession);
    assert.equal(noSession.statusCode, 403);
    const instructor = response();
    await handler(request(handler === dropboxConnect || handler === dropboxStatus ? "GET" : "POST", "instructor"), instructor);
    assert.equal(instructor.statusCode, 403);
  }
});

test("Admin can start Dropbox OAuth and check connection status", async () => {
  const connectRes = response();
  await dropboxConnect(request("GET", "admin"), connectRes);
  assert.equal(connectRes.statusCode, 200);
  assert.match(connectRes.body.authorizationUrl, /^https:\/\/www\.dropbox\.com\/oauth2\/authorize\?/);
  assert.ok(connectRes.headers["set-cookie"]?.includes("kc_oauth_verifier"));

  const exchangeRes = response();
  await dropboxExchange(request("POST", "admin", { code: "test-code" }), exchangeRes);
  assert.equal(exchangeRes.statusCode, 400); // Admin session alone is insufficient without the PKCE verifier cookie.

  const originalFetch = globalThis.fetch;
  globalThis.fetch = async () => new Response("[]", { status: 200, headers: { "content-type": "application/json" } });
  try {
    const statusRes = response();
    await dropboxStatus(request("GET", "admin"), statusRes);
    assert.equal(statusRes.statusCode, 200);
    assert.equal(statusRes.body.connected, false);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("Android PWA manifest and service worker cache only the static app shell", () => {
  const manifest = JSON.parse(readFileSync(new URL("../manifest.webmanifest", import.meta.url), "utf8"));
  assert.equal(manifest.display, "standalone");
  assert.ok(manifest.start_url);
  assert.ok(manifest.icons.some((icon) => icon.src === "/icon.svg"));

  const sw = readFileSync(new URL("../sw.js", import.meta.url), "utf8");
  assert.match(sw, /const CACHE=/);
  assert.match(sw, /pathname\.startsWith\("\/api\/"\)\)return/);
  assert.match(sw, /\/index\.html/);
  assert.match(sw, /\/styles\.css/);
  assert.match(sw, /\/app\.js/);
});

test("temporary login UI has no password or role selector", () => {
  const app = readFileSync(new URL("../app.js", import.meta.url), "utf8");
  assert.match(app, /No password is required right now/);
  assert.doesNotMatch(app, /id="password"/);
  assert.doesNotMatch(app, /id="role"/);
});

test("Dropbox UI sends the signed Admin session to protected OAuth endpoints", () => {
  const app = readFileSync(new URL("../app.js", import.meta.url), "utf8");
  assert.match(app, /api\("\/api\/dropbox\/status"\)/);
  assert.match(app, /api\("\/api\/dropbox\/connect"\)/);
  assert.match(app, /authorization":"Bearer "\+state\.token/);
});
