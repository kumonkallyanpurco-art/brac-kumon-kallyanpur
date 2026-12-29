import { clearCookie, send } from "../lib/server.js";
export default function handler(req, res) {
  if (req.method !== "POST") return send(res, 405, { error: "Method not allowed." });
  clearCookie(res, "kc_session");
  return send(res, 200, { signedOut: true });
}
