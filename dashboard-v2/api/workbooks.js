import { BOOKS, getRole, send } from "../lib/server.js";
export default function handler(req, res) {
  if (req.method !== "GET") return send(res, 405, { error:"Method not allowed." });
  const role = getRole(req);
  if (!role) return send(res, 401, { error:"Please sign in again." });
  const workbooks = Object.entries(BOOKS).filter(([key, cfg]) => !cfg.adminOnly || role === "admin").map(([key,cfg]) => ({ key, title:cfg.title, sheets:cfg.sheets }));
  return send(res, 200, { workbooks });
}
