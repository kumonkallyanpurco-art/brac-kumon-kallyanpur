import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2.95.0";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Content-Type": "application/json; charset=utf-8"
};

function reply(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: corsHeaders });
}

const url = Deno.env.get("SUPABASE_URL") ?? "";
const anonKey = Deno.env.get("SUPABASE_ANON_KEY") ?? Deno.env.get("SUPABASE_PUBLISHABLE_KEY") ?? "";
const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return reply({ ok: false, error: "Use POST." }, 405);
  if (!url || !anonKey || !serviceKey) return reply({ ok: false, error: "Server configuration is incomplete." }, 500);

  const authHeader = req.headers.get("Authorization") ?? "";
  const token = authHeader.startsWith("Bearer ") ? authHeader.slice(7) : "";
  if (!token) return reply({ ok: false, error: "Authentication required." }, 401);

  const callerClient = createClient(url, anonKey, {
    global: { headers: { Authorization: "Bearer " + token } },
    auth: { persistSession: false, autoRefreshToken: false }
  });
  const { data: callerData, error: callerError } = await callerClient.auth.getUser(token);
  const caller = callerData.user;
  if (callerError || !caller) return reply({ ok: false, error: "Invalid session." }, 401);
  if (caller.app_metadata?.role !== "admin" || caller.app_metadata?.active !== true) {
    return reply({ ok: false, error: "Administrator permission required." }, 403);
  }

  const admin = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });

  try {
    const body = await req.json();
    const action = String(body.action ?? "");

    if (action === "list") {
      const { data, error } = await admin.auth.admin.listUsers({ page: 1, perPage: 200 });
      if (error) throw error;
      const ids = (data.users ?? []).map((u) => u.id);
      const profilesResult = ids.length
        ? await admin.from("profiles").select("id,display_name,active,role").in("id", ids)
        : { data: [], error: null };
      if (profilesResult.error) throw profilesResult.error;
      const profiles = new Map((profilesResult.data ?? []).map((p) => [p.id, p]));
      const users = (data.users ?? []).map((u) => {
        const profile = profiles.get(u.id);
        return {
          id: u.id,
          email: u.email ?? "",
          display_name: profile?.display_name ?? "",
          role: u.app_metadata?.role ?? "unassigned",
          active: u.app_metadata?.active === true && profile?.active === true,
          created_at: u.created_at
        };
      });
      return reply({ ok: true, users });
    }

    if (action === "create") {
      const email = String(body.email ?? "").trim().toLowerCase();
      const password = String(body.password ?? "");
      const displayName = String(body.display_name ?? "").trim();
      const role = String(body.role ?? "");
      if (!email || !email.includes("@")) return reply({ ok: false, error: "A valid email address is required." }, 400);
      if (password.length < 12) return reply({ ok: false, error: "Use an initial password with at least 12 characters." }, 400);
      if (!displayName) return reply({ ok: false, error: "Display name is required." }, 400);
      if (!["admin", "instructor"].includes(role)) return reply({ ok: false, error: "Choose Admin or Instructor." }, 400);

      const { data, error } = await admin.auth.admin.createUser({
        email,
        password,
        email_confirm: true,
        app_metadata: { role, active: true }
      });
      if (error) throw error;
      const { error: profileError } = await admin.from("profiles").insert({
        id: data.user.id,
        display_name: displayName,
        role,
        active: true
      });
      if (profileError) {
        await admin.auth.admin.deleteUser(data.user.id);
        throw profileError;
      }
      await admin.from("audit_logs").insert({
        actor_uid: caller.id, action: "create_user", entity_type: "user",
        entity_id: data.user.id, after_data: { email, role, active: true, display_name: displayName }
      });
      return reply({ ok: true, user: { id: data.user.id, email, role, active: true, display_name: displayName } });
    }

    if (action === "update") {
      const id = String(body.id ?? "");
      const role = String(body.role ?? "");
      const active = body.active === true;
      const displayName = String(body.display_name ?? "").trim();
      if (!id || !["admin", "instructor"].includes(role) || !displayName) {
        return reply({ ok: false, error: "User ID, display name and a valid role are required." }, 400);
      }
      if (id === caller.id && !active) return reply({ ok: false, error: "You cannot deactivate your own administrator account." }, 400);
      const { data: existing, error: existingError } = await admin.auth.admin.getUserById(id);
      if (existingError || !existing.user) return reply({ ok: false, error: "User not found." }, 404);
      if (!active && existing.user.app_metadata?.role === "admin") {
        const { data: all, error: listError } = await admin.auth.admin.listUsers({ page: 1, perPage: 200 });
        if (listError) throw listError;
        const activeAdmins = (all.users ?? []).filter((u) => u.app_metadata?.role === "admin" && u.app_metadata?.active === true);
        if (activeAdmins.length <= 1) return reply({ ok: false, error: "The center must keep at least one active administrator." }, 400);
      }
      const nextMetadata = { ...(existing.user.app_metadata ?? {}), role, active };
      const { error: updateError } = await admin.auth.admin.updateUserById(id, { app_metadata: nextMetadata });
      if (updateError) throw updateError;
      const { error: profileError } = await admin.from("profiles").upsert({
        id, display_name: displayName, role, active, updated_at: new Date().toISOString()
      });
      if (profileError) throw profileError;
      await admin.from("audit_logs").insert({
        actor_uid: caller.id, action: "update_user", entity_type: "user", entity_id: id,
        after_data: { role, active, display_name: displayName }
      });
      return reply({ ok: true });
    }

    if (action === "delete") {
      const id = String(body.id ?? "");
      if (!id || id === caller.id) return reply({ ok: false, error: "You cannot delete your own administrator account." }, 400);
      const { data: existing, error: existingError } = await admin.auth.admin.getUserById(id);
      if (existingError || !existing.user) return reply({ ok: false, error: "User not found." }, 404);
      if (existing.user.app_metadata?.role === "admin" && existing.user.app_metadata?.active === true) {
        const { data: all, error: listError } = await admin.auth.admin.listUsers({ page: 1, perPage: 200 });
        if (listError) throw listError;
        const activeAdmins = (all.users ?? []).filter((u) => u.app_metadata?.role === "admin" && u.app_metadata?.active === true);
        if (activeAdmins.length <= 1) return reply({ ok: false, error: "The center must keep at least one active administrator." }, 400);
      }
      await admin.from("audit_logs").insert({
        actor_uid: caller.id, action: "delete_user", entity_type: "user", entity_id: id,
        before_data: { email: existing.user.email ?? "", role: existing.user.app_metadata?.role ?? "" }
      });
      const { error } = await admin.auth.admin.deleteUser(id);
      if (error) throw error;
      return reply({ ok: true });
    }

    return reply({ ok: false, error: "Unknown action." }, 400);
  } catch (error) {
    console.error("center-admin-users failed", error);
    return reply({ ok: false, error: "The account operation could not be completed." }, 500);
  }
});
