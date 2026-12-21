import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2.95.0";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Content-Type": "application/json; charset=utf-8",
  "Cache-Control": "no-store"
};
const url = Deno.env.get("SUPABASE_URL") ?? "";
const key = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
const db = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });

const books = new Set([
  "BRAC_Kumon_Kallyanpur_Monthly_Fee_Tracking.xlsx",
  "Kumon_Kallyanpur_Financial_Management.xlsx",
  "Kallyanpur_Student_History_Tracker.xlsx",
  "BRAC_Kumon_Kallyanpur_Attendance_Leave_Salary_System.xlsx"
]);
const fields: Record<string,string[]> = {
  "student.mark_attendance": ["student_id","class_date","status","remarks"],
  "employee.mark_attendance": ["employee_code","attendance_date","in_time","out_time","remarks"],
  "finance.add_income": ["date","income_type","amount_bdt","payment_method","remarks"],
  "finance.add_expense": ["date","category","amount_bdt","payment_method","voucher","remarks","for_month","details"]
};
const expectedBook: Record<string,string> = {
  "student.mark_attendance": "Kallyanpur_Student_History_Tracker.xlsx",
  "employee.mark_attendance": "BRAC_Kumon_Kallyanpur_Attendance_Leave_Salary_System.xlsx",
  "finance.add_income": "Kumon_Kallyanpur_Financial_Management.xlsx",
  "finance.add_expense": "Kumon_Kallyanpur_Financial_Management.xlsx"
};
const required: Record<string,string[]> = {
  "student.mark_attendance": ["student_id","class_date","status"],
  "employee.mark_attendance": ["employee_code","attendance_date"],
  "finance.add_income": ["date","income_type","amount_bdt"],
  "finance.add_expense": ["date","category","amount_bdt"]
};
const reply = (v: unknown, status = 200) => new Response(JSON.stringify(v), {status,headers:cors});
const token = (r: Request) => {
  const h = r.headers.get("authorization") ?? "";
  return h.startsWith("Bearer ") ? h.slice(7).trim() : "";
};
const isUuid = (s: string) => /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(s);
const validDate = (v: unknown) => { if (typeof v !== "string") return false; const parts = v.split("-"); if (parts.length !== 3 || parts[0].length !== 4 || parts[1].length !== 2 || parts[2].length !== 2) return false; const [y,m,d] = parts.map(Number); const date = new Date(Date.UTC(y,m-1,d)); return date.getUTCFullYear() === y && date.getUTCMonth() === m-1 && date.getUTCDate() === d; };
async function role(r: Request): Promise<string|null> {
  const t = token(r);
  if (!t) return null;
  const hashBuf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(t));
  const hash = Array.from(new Uint8Array(hashBuf), b => b.toString(16).padStart(2,"0")).join("");
  const {data,error} = await db.from("sync_api_tokens").select("role").eq("token_hash",hash).eq("active",true).maybeSingle();
  if (error || !data) return null;
  void db.from("sync_api_tokens").update({last_used_at:new Date().toISOString()}).eq("token_hash",hash);
  return data.role;
}
async function jsonBody(r: Request, max = 32768) {
  const raw = await r.text();
  if (new TextEncoder().encode(raw).length > max) throw new Error("TOO_LARGE");
  try { return JSON.parse(raw); } catch { throw new Error("BAD_JSON"); }
}
function validate(op: string, p: any): string|null {
  const allowed = fields[op];
  if (!allowed) return "Unsupported operation";
  if (!p || typeof p !== "object" || Array.isArray(p)) return "Payload must be an object";
  if (Object.keys(p).some(k => !allowed.includes(k))) return "Unexpected payload field";
  if ((required[op] || []).some(k => p[k] === undefined || p[k] === null || p[k] === "")) return "Missing required field";
  if (op === "student.mark_attendance" && !["Present","Absent","Leave"].includes(String(p.status))) return "Invalid attendance status";
  if (op === "employee.mark_attendance" && !p.in_time && !p.out_time) return "At least one of In Time or Out Time is required";
  for (const k of ["amount_bdt"]) if (p[k] !== undefined && (!Number.isFinite(Number(p[k])) || Number(p[k]) <= 0)) return "Amount must be positive";
  for (const k of ["date","class_date","attendance_date"]) if (p[k] !== undefined && !validDate(p[k])) return "Date must use YYYY-MM-DD";
  return null;
}
function validatePreview(op: string, payload: any, preview: any): string|null {
  if (op !== "student.mark_attendance") return null;
  if (!Array.isArray(preview?.rows) || preview.rows.length !== 1) {
    return "Student attendance preview must identify exactly one existing student row";
  }
  const row = preview.rows[0] ?? {};
  const previewId = String(row.ID ?? row.student_id ?? row["Student ID"] ?? "").trim();
  const previewName = String(row["নাম"] ?? row.student_name ?? row["Student Name"] ?? "").trim();
  const requestedId = String(payload?.student_id ?? "").trim();
  if (!requestedId || previewId !== requestedId) {
    return "Preview student ID does not match the requested Student ID";
  }
  if (!previewName || ["?", "-", "unknown", "not found"].includes(previewName.toLowerCase())) {
    return "Student was not verified in the master workbook";
  }
  return null;
}

async function audit(id: string|null, event: string, actor: string, details: unknown = {}) {
  const {error} = await db.from("sync_events").insert({request_id:id,event_type:event,actor,details});
  if (error) throw error;
}
Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok",{headers:cors});
  if (!url || !key) return reply({error:"Server configuration unavailable"},503);
  const segments = new URL(req.url).pathname.split("/").filter(Boolean);
  const functionIndex = segments.indexOf("kumon-sync-api");
  const path = functionIndex >= 0 ? "/" + segments.slice(functionIndex + 1).join("/") : "/";
  try {
    if (path === "/requests" && req.method === "POST") {
      if (await role(req) !== "admin") return reply({error:"Unauthorized"},401);
      const b = await jsonBody(req);
      const idem = String(b.idempotency_key ?? "").trim();
      const op = String(b.operation ?? "");
      const book = String(b.workbook ?? "");
      const record = String(b.record_key ?? "").trim();
      const err = validate(op,b.payload);
      if (!/^[A-Za-z0-9._:-]{12,100}$/.test(idem)) return reply({error:"Invalid idempotency key"},400);
      if (!books.has(book) || expectedBook[op] !== book) return reply({error:"Operation/workbook mapping mismatch"},400);
      if (!record || record.length > 160) return reply({error:"Invalid record key"},400);
      if (err) return reply({error:err},400);
      const {data:old} = await db.from("sync_requests").select("id,status,idempotency_key").eq("idempotency_key",idem).maybeSingle();
      if (old) return reply({request:old,duplicate:true});
      const {data,error} = await db.from("sync_requests").insert({
        idempotency_key:idem,operation:op,workbook:book,record_key:record,payload:b.payload,
        status:"pending_preview",requested_by:"dashboard"
      }).select("id,status").single();
      if (error) {
        if (error.code === "23505") {
          const {data:dup} = await db.from("sync_requests").select("id,status,idempotency_key").eq("idempotency_key",idem).maybeSingle();
          if (dup) return reply({request:dup,duplicate:true});
        }
        throw error;
      }
      await audit(data.id,"request_created","dashboard",{operation:op,workbook:book,record_key:record});
      return reply({request:data,duplicate:false},201);
    }

    if (path.startsWith("/requests/") && path.endsWith("/approve") && req.method === "POST") {
      if (await role(req) !== "admin") return reply({error:"Unauthorized"},401);
      const parts = path.split("/");
      const id = parts[2] ?? "";
      if (!isUuid(id)) return reply({error:"Invalid request id"},400);
      const {data:pending,error:readError} = await db.from("sync_requests")
        .select("operation,payload,preview").eq("id",id).eq("status","pending_approval").maybeSingle();
      if (readError) throw readError;
      if (!pending) return reply({error:"Request is not pending approval"},409);
      const previewError = validatePreview(pending.operation,pending.payload,pending.preview ?? {});
      if (previewError) return reply({error:"Preview rejected: "+previewError},409);
      const {data,error} = await db.from("sync_requests")
        .update({status:"approved",approved_by:"dashboard-admin",approved_at:new Date().toISOString()})
        .eq("id",id).eq("status","pending_approval").select("id,status").maybeSingle();
      if (error) throw error;
      if (!data) return reply({error:"Request is not pending approval"},409);
      await audit(id,"approved","dashboard-admin");
      return reply({request:data});
    }

    if (path === "/pc/preview-poll" && req.method === "GET") {
      if (await role(req) !== "pc") return reply({error:"Unauthorized"},401);
      const device = new URL(req.url).searchParams.get("device") ?? "";
      if (!/^[A-Za-z0-9._-]{3,80}$/.test(device)) return reply({error:"Invalid device"},400);
      const {data,error} = await db.rpc("claim_sync_previews",{p_device_id:device,p_limit:5});
      if (error) throw error;
      return reply({requests:data ?? []});
    }

    if (path === "/pc/preview" && req.method === "POST") {
      if (await role(req) !== "pc") return reply({error:"Unauthorized"},401);
      const b = await jsonBody(req);
      const id = String(b.request_id ?? ""), device = String(b.device_id ?? ""), status = String(b.status ?? "");
      const preview = b.preview && typeof b.preview === "object" && !Array.isArray(b.preview) ? b.preview : {};
      if (!isUuid(id) || !/^[A-Za-z0-9._-]{3,80}$/.test(device) || !["ready","conflict","failed"].includes(status)) return reply({error:"Invalid preview response"},400);
      if (status === "ready" && (!Array.isArray(preview.rows) || !preview.rows.length || (Array.isArray(preview.errors) && preview.errors.length))) return reply({error:"Valid preview required"},400);
      const {data:request,error:requestError} = await db.from("sync_requests")
        .select("operation,payload").eq("id",id).eq("status","previewing").eq("device_id",device).maybeSingle();
      if (requestError) throw requestError;
      if (!request) return reply({error:"Preview lease not found"},409);
      const validationError = status === "ready" ? validatePreview(request.operation,request.payload,preview) : null;
      const next = status === "ready" && validationError ? "failed" : (status === "ready" ? "pending_approval" : status);
      const {data,error} = await db.from("sync_requests").update({
        status:next,preview,previewed_at:new Date().toISOString(),
        error_code:(status === "failed" || validationError) ? String(b.error_code ?? (validationError ? "PREVIEW_VALIDATION_FAILED" : "PREVIEW_FAILED")).slice(0,80) : null
      }).eq("id",id).eq("status","previewing").eq("device_id",device).select("id,status").maybeSingle();
      if (error) throw error;
      if (!data) return reply({error:"Preview lease not found"},409);
      await audit(id,validationError ? "preview_rejected" : "preview_"+status,device,
        validationError ? {validation_error:validationError,preview} : preview);
      return reply({ok:true,status:next,error:validationError ?? undefined});
    }

    if (path === "/pc/poll" && req.method === "GET") {
      if (await role(req) !== "pc") return reply({error:"Unauthorized"},401);
      const device = new URL(req.url).searchParams.get("device") ?? "";
      if (!/^[A-Za-z0-9._-]{3,80}$/.test(device)) return reply({error:"Invalid device"},400);
      const {data,error} = await db.rpc("claim_sync_requests",{p_device_id:device,p_limit:5});
      if (error) throw error;
      return reply({requests:data ?? []});
    }

    if (path === "/pc/ack" && req.method === "POST") {
      if (await role(req) !== "pc") return reply({error:"Unauthorized"},401);
      const b = await jsonBody(req);
      const id = String(b.request_id ?? ""), device = String(b.device_id ?? ""), status = String(b.status ?? "");
      if (!isUuid(id) || !/^[A-Za-z0-9._-]{3,80}$/.test(device) || !["completed","conflict","failed"].includes(status)) return reply({error:"Invalid acknowledgement"},400);
      const result = b.result && typeof b.result === "object" && !Array.isArray(b.result) ? b.result : {};
      const {data,error} = await db.from("sync_requests").update({
        status,completed_at:new Date().toISOString(),result,
        error_code:status === "failed" ? String(b.error_code ?? "AGENT_FAILED").slice(0,80) : null
      }).eq("id",id).eq("status","processing").eq("device_id",device).select("id,status").maybeSingle();
      if (error) throw error;
      if (!data) return reply({error:"Request lease not found"},409);
      await audit(id,status,device,result);
      return reply({ok:true,status});
    }

    if (path === "/pc/heartbeat" && req.method === "POST") {
      if (await role(req) !== "pc") return reply({error:"Unauthorized"},401);
      const b = await jsonBody(req,4096);
      const device = String(b.device_id ?? "").trim();
      if (!/^[A-Za-z0-9._-]{3,80}$/.test(device)) return reply({error:"Invalid device"},400);
      const {error: leaseError} = await db.rpc("requeue_stale_sync_requests",{p_minutes:20});
      if (leaseError) throw leaseError;
      const {error} = await db.from("sync_devices").upsert({
        id:device,app_version:String(b.app_version ?? "unknown").slice(0,40),status:"online",
        last_seen:new Date().toISOString(),last_sync_at:b.last_sync_at ?? null,
        last_error:b.last_error ? String(b.last_error).slice(0,200) : null
      },{onConflict:"id"});
      if (error) throw error;
      return reply({ok:true});
    }

    if (path === "/status" && req.method === "GET") {
      if (await role(req) !== "admin") return reply({error:"Unauthorized"},401);
      const [a,d] = await Promise.all([
        db.from("sync_requests").select("id,status,operation,workbook,record_key,preview,requested_at,previewed_at,approved_at,started_at,completed_at").order("requested_at",{ascending:false}).limit(100),
        db.from("sync_devices").select("id,status,app_version,last_seen,last_sync_at,last_error")
      ]);
      if (a.error || d.error) throw a.error ?? d.error;
      return reply({requests:a.data ?? [],devices:d.data ?? []});
    }
    return reply({error:"Not found"},404);
  } catch (e) {
    if (e instanceof Error && e.message === "TOO_LARGE") return reply({error:"Request too large"},413);
    if (e instanceof Error && e.message === "BAD_JSON") return reply({error:"Invalid JSON"},400);
    console.error("kumon-sync-api error",e instanceof Error ? e.message : "unknown");
    return reply({error:"Sync API temporarily unavailable"},503);
  }
});