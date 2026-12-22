import { BOOKS, send } from "../lib/server.js";
export default function handler(req, res) {
  if (req.method !== "GET") return send(res, 405, { error:"Method not allowed." });
  const workbooks = Object.entries(BOOKS).map(([key,cfg]) => ({ key, title:cfg.title, sheets:cfg.sheets }));
  return send(res, 200, { workbooks });
}
