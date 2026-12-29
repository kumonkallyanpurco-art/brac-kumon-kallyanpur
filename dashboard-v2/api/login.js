import { timingSafeEqual } from "node:crypto";
import { issueToken, send, setCookie } from "../lib/server.js";

function matches(candidate, expected) {
  if (!candidate || !expected) return false;
  const a = Buffer.from(String(candidate), "utf8");
  const b = Buffer.from(String(expected), "utf8");
  return a.length === b.length && timingSafeEqual(a, b);
}

export default function handler(req, res) {
  if (req.method !== "POST") return send(res, 405, { error: "Method not allowed." });
  const host = req.headers["x-forwarded-host"] || req.headers.host;
  const origin = req.headers.origin;
  if (origin && host) {
    try {
      if (new URL(origin).host !== String(host).split(",")[0].trim()) return send(res, 403, { error: "Request origin is not allowed." });
    } catch { return send(res, 403, { error: "Request origin is not allowed." }); }
  }

  const role = String(req.body?.role || "").trim().toLowerCase();
  const password = String(req.body?.password || "");
  if (!["admin", "instructor"].includes(role) || password.length > 256) return send(res, 400, { error: "Choose a valid access type and enter the password." });

  const expected = role === "admin" ? process.env.DASHBOARD_ADMIN_PASSWORD : process.env.DASHBOARD_INSTRUCTOR_PASSWORD;
  if (!expected || !process.env.SESSION_SECRET) return send(res, 503, { error: "Secure login is not configured. Please contact the Admin." });
  if (!matches(password, expected)) return send(res, 401, { error: "Incorrect access type or password." });

  try {
    const token = issueToken(role);
    setCookie(res, "kc_session", token, 43200);
    return send(res, 200, { authenticated: true, role, expiresIn: 43200 });
  } catch {
    return send(res, 503, { error: "Secure login is temporarily unavailable." });
  }
}
