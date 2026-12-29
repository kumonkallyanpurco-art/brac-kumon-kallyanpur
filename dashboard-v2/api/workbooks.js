import { BOOKS, getRole, send } from "../lib/server.js";
export default function handler(req, res) {
  if (req.method !== "GET") return send(res, 405, { error:"Method not allowed." });
  if (!getRole(req)) return send(res, 401, { error:"Please sign in to view dashboard data." });
  const workbooks = Object.entries(BOOKS).map(([key,cfg]) => ({ key, title:cfg.title, sheets:cfg.sheets }));
  return send(res, 200, { workbooks });
}
