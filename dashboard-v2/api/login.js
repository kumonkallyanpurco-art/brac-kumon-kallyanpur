import { send, issueToken } from "../lib/server.js";
export default function handler(req, res) {
  if (req.method !== "POST") return send(res, 405, { error:"Method not allowed." });
  let role, password;
  try { ({ role, password } = req.body || {}); } catch { return send(res, 400, { error:"Invalid request." }); }
  role = String(role || "");
  if (!["admin", "instructor"].includes(role)) return send(res, 400, { error:"Choose Admin or Instructor." });
  const expected = role === "admin" ? process.env.DASHBOARD_ADMIN_PASSWORD : process.env.DASHBOARD_INSTRUCTOR_PASSWORD;
  if (!expected || typeof password !== "string" || password.length > 200 || password !== expected) return send(res, 401, { error:"Incorrect login details." });
  try { return send(res, 200, { token:issueToken(role), role, expiresIn:43200 }); }
  catch { return send(res, 503, { error:"Secure sign-in is not configured yet." }); }
}
