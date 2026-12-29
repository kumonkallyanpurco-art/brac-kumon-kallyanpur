import { getRole, send } from "../lib/server.js";
export default function handler(req, res) {
  if (req.method !== "GET") return send(res, 405, { error: "Method not allowed." });
  const role = getRole(req);
  return send(res, 200, { authenticated: !!role, role });
}
