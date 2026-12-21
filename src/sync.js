const WORKBOOKS = new Set([
  "BRAC_Kumon_Kallyanpur_Monthly_Fee_Tracking.xlsx",
  "Kumon_Kallyanpur_Financial_Management.xlsx",
  "Kallyanpur_Student_History_Tracker.xlsx",
  "BRAC_Kumon_Kallyanpur_Attendance_Leave_Salary_System.xlsx"
]);

// Typed operations only. Raw cell addresses, formulas, SQL, and arbitrary file paths are rejected.
const OPERATIONS = new Set([
  "student.update_profile",
  "student.mark_attendance",
  "student.record_fee_payment",
  "employee.mark_attendance",
  "employee.record_leave",
  "finance.add_income",
  "finance.add_expense",
  "finance.record_salary",
  "finance.record_royalty"
]);

function reply(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": "no-store",
      "x-content-type-options": "nosniff"
    }
  });
}

function bearer(request) {
  const h = request.headers.get("authorization") || "";
  return h.startsWith("Bearer ") ? h.slice(7).trim() : "";
}

function isUuid(value) {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
}

async function readJson(request, maxBytes = 32768) {
  const len = Number(request.headers.get("content-length") || 0);
  if (len > maxBytes) throw new Error("BODY_TOO_LARGE");
  const raw = await request.text();
  if (new TextEncoder().encode(raw).length > maxBytes) throw new Error("BODY_TOO_LARGE");
  try { return JSON.parse(raw); } catch { throw new Error("INVALID_JSON"); }
}

function dbConfig(env) {
  const base = String(env.SUPABASE_URL || "").replace(/\/+$/, "");
  const key = String(env.SUPABASE_SERVICE_ROLE_KEY || "");
  if (!/^https:\/\/[a-z0-9-]+\.supabase\.co$/i.test(base) || !key) {
    throw new Error("SYNC_BACKEND_NOT_CONFIGURED");
  }
  return { base, key };
}

async function db(env, path, options = {}) {
  const { base, key } = dbConfig(env);
  const headers = new Headers(options.headers || {});
  headers.set("apikey", key);
  headers.set("authorization", "Bearer " + key);
  headers.set("content-type", "application/json");
  headers.set("accept", "application/json");
  const response = await fetch(base + "/rest/v1/" + path, {
    ...options, headers
  });
  const raw = await response.text();
  let value = null;
  if (raw) {
    try { value = JSON.parse(raw); }
    catch { throw new Error("SYNC_DATABASE_BAD_RESPONSE"); }
  }
  if (!response.ok) {
    // Do not return database details or secrets to the browser.
    const e = new Error("SYNC_DATABASE_ERROR");
    e.status = response.status;
    throw e;
  }
  return value;
}

async function audit(env, requestId, eventType, actor, details = {}) {
  await db(env, "sync_events", {
    method: "POST",
    headers: { Prefer: "return=minimal" },
    body: JSON.stringify({
      request_id: requestId || null,
      event_type: eventType,
      actor,
      details
    })
  });
}

function adminAllowed(request, env) {
  return !!env.DASHBOARD_PASSWORD && bearer(request) === env.DASHBOARD_PASSWORD;
}
function pcAllowed(request, env) {
  return !!env.PC_AGENT_TOKEN && bearer(request) === env.PC_AGENT_TOKEN;
}

async function createRequest(request, env) {
  if (!adminAllowed(request, env)) return reply({ error: "Unauthorized" }, 401);
  const body = await readJson(request);
  const idempotencyKey = String(body.idempotency_key || "").trim();
  const operation = String(body.operation || "");
  const workbook = String(body.workbook || "");
  const recordKey = String(body.record_key || "").trim();
  const payload = body.payload;

  if (idempotencyKey.length < 12 || idempotencyKey.length > 100 ||
      !/^[A-Za-z0-9._:-]+$/.test(idempotencyKey)) {
    return reply({ error: "Invalid idempotency_key" }, 400);
  }
  if (!OPERATIONS.has(operation)) return reply({ error: "Unsupported operation" }, 400);
  if (!WORKBOOKS.has(workbook)) return reply({ error: "Unknown master workbook" }, 400);
  if (!recordKey || recordKey.length > 160) return reply({ error: "Invalid record_key" }, 400);
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
    return reply({ error: "payload must be an object" }, 400);
  }
  const forbidden = ["cell", "cell_address", "formula", "file_path", "sql", "workbook_path"];
  if (forbidden.some(k => Object.prototype.hasOwnProperty.call(payload, k))) {
    return reply({ error: "Raw cell/file instructions are not accepted" }, 400);
  }

  const existing = await db(env,
    "sync_requests?select=id,status,idempotency_key& idempotency_key=eq." +
    encodeURIComponent(idempotencyKey).replace(/%20/g, "%20")
  );
  if (Array.isArray(existing) && existing.length) return reply({ request: existing[0], duplicate: true });

  const rows = await db(env, "sync_requests", {
    method: "POST",
    headers: { Prefer: "return=representation" },
    body: JSON.stringify({
      idempotency_key: idempotencyKey,
      operation,
      workbook,
      record_key: recordKey,
      payload,
      status: "pending_approval",
      requested_by: "dashboard"
    })
  });
  const row = Array.isArray(rows) ? rows[0] : null;
  if (!row) return reply({ error: "Could not create request" }, 502);
  await audit(env, row.id, "request_created", "dashboard", { operation, workbook, record_key: recordKey });
  return reply({ request: { id: row.id, status: row.status }, duplicate: false }, 201);
}

async function approveRequest(request, env, id) {
  if (!adminAllowed(request, env)) return reply({ error: "Unauthorized" }, 401);
  if (!isUuid(id)) return reply({ error: "Invalid request id" }, 400);
  const rows = await db(env,
    "sync_requests?id=eq." + encodeURIComponent(id) + "&status=eq.pending_approval",
    {
      method: "PATCH",
      headers: { Prefer: "return=representation" },
      body: JSON.stringify({ status: "approved", approved_by: "dashboard-admin", approved_at: new Date().toISOString() })
    }
  );
  if (!Array.isArray(rows) || !rows.length) return reply({ error: "Request is not pending approval" }, 409);
  await audit(env, id, "approved", "dashboard-admin");
  return reply({ request: { id, status: "approved" } });
}

async function pcPoll(request, env) {
  if (!pcAllowed(request, env)) return reply({ error: "Unauthorized" }, 401);
  const device = String(new URL(request.url).searchParams.get("device") || "").trim();
  if (!/^[A-Za-z0-9._-]{3,80}$/.test(device)) return reply({ error: "Invalid device id" }, 400);
  const rows = await db(env, "rpc/claim_sync_requests", {
    method: "POST",
    body: JSON.stringify({ p_device_id: device, p_limit: 5 })
  });
  return reply({ requests: Array.isArray(rows) ? rows : [] });
}

async function pcAck(request, env) {
  if (!pcAllowed(request, env)) return reply({ error: "Unauthorized" }, 401);
  const body = await readJson(request);
  const id = String(body.request_id || "");
  const device = String(body.device_id || "");
  const status = String(body.status || "");
  if (!isUuid(id) || !/^[A-Za-z0-9._-]{3,80}$/.test(device) ||
      !["completed", "conflict", "failed"].includes(status)) {
    return reply({ error: "Invalid acknowledgement" }, 400);
  }
  const result = body.result && typeof body.result === "object" && !Array.isArray(body.result)
    ? body.result : {};
  const rows = await db(env,
    "sync_requests?id=eq." + encodeURIComponent(id) +
    "&status=eq.processing&device_id=eq." + encodeURIComponent(device),
    {
      method: "PATCH",
      headers: { Prefer: "return=representation" },
      body: JSON.stringify({
        status,
        completed_at: new Date().toISOString(),
        result,
        error_code: status === "failed" ? String(body.error_code || "AGENT_FAILED").slice(0, 80) : null
      })
    }
  );
  if (!Array.isArray(rows) || !rows.length) return reply({ error: "Request lease not found or already acknowledged" }, 409);
  await audit(env, id, status, device, result);
  return reply({ ok: true, status });
}

async function pcHeartbeat(request, env) {
  if (!pcAllowed(request, env)) return reply({ error: "Unauthorized" }, 401);
  const body = await readJson(request, 4096);
  const device = String(body.device_id || "").trim();
  if (!/^[A-Za-z0-9._-]{3,80}$/.test(device)) return reply({ error: "Invalid device id" }, 400);
  const rows = await db(env, "sync_devices?on_conflict=id", {
    method: "POST",
    headers: { Prefer: "resolution=merge-duplicates,return=representation" },
    body: JSON.stringify({
      id: device,
      app_version: String(body.app_version || "unknown").slice(0, 40),
      status: "online",
      last_seen: new Date().toISOString(),
      last_sync_at: body.last_sync_at || null,
      last_error: body.last_error ? String(body.last_error).slice(0, 200) : null
    })
  });
  return reply({ ok: true, device: Array.isArray(rows) ? rows[0] : null });
}

async function syncStatus(request, env) {
  if (!adminAllowed(request, env)) return reply({ error: "Unauthorized" }, 401);
  const [requests, devices] = await Promise.all([
    db(env, "sync_requests?select=id,status,operation,workbook,record_key,requested_at,approved_at,started_at,completed_at&order=requested_at.desc&limit=100"),
    db(env, "sync_devices?select=id,status,app_version,last_seen,last_sync_at,last_error")
  ]);
  return reply({ requests: requests || [], devices: devices || [] });
}

export async function handleSync(request, env) {
  const url = new URL(request.url);
  const path = url.pathname;
  try {
    if (path === "/api/sync/requests" && request.method === "POST") return await createRequest(request, env);
    const approve = path.match(/^\/api\/sync\/requests\/([0-9a-f-]+)\/approve$/i);
    if (approve && request.method === "POST") return await approveRequest(request, env, approve[1]);
    if (path === "/api/sync/pc/poll" && request.method === "GET") return await pcPoll(request, env);
    if (path === "/api/sync/pc/ack" && request.method === "POST") return await pcAck(request, env);
    if (path === "/api/sync/pc/heartbeat" && request.method === "POST") return await pcHeartbeat(request, env);
    if (path === "/api/sync/status" && request.method === "GET") return await syncStatus(request, env);
    return reply({ error: "Not found" }, 404);
  } catch (error) {
    if (error?.message === "BODY_TOO_LARGE") return reply({ error: "Request body too large" }, 413);
    if (error?.message === "INVALID_JSON") return reply({ error: "Invalid JSON" }, 400);
    if (error?.message === "SYNC_BACKEND_NOT_CONFIGURED") return reply({ error: "Sync backend is not configured" }, 503);
    const status = Number(error?.status);
    if (status === 409) return reply({ error: "Duplicate or conflicting request" }, 409);
    return reply({ error: "Sync service temporarily unavailable" }, 503);
  }
}
