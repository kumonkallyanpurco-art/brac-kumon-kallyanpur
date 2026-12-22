import { send, issueToken } from "../lib/server.js";

// Temporary password-free mode: all visitors receive Instructor (read-only) access.
// Admin privileges and AI access stay disabled until password login is restored.
export default function handler(req, res) {
  if (req.method !== "POST") return send(res, 405, { error: "Method not allowed." });
  try {
    return send(res, 200, { token: issueToken("instructor"), role: "instructor", expiresIn: 43200, accessMode: "temporary-read-only" });
  } catch {
    return send(res, 503, { error: "Dashboard access is temporarily unavailable." });
  }
}
