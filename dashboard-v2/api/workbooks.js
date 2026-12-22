import { BOOKS, getRole, readAllSheets, send } from "../lib/server.js";

export default async function handler(req, res) {
  if (req.method !== "GET") return send(res, 405, { error: "Method not allowed." });
  const role = getRole(req);
  if (!role) return send(res, 401, { error: "Please sign in again." });

  try {
    // Discover worksheet names from each current Dropbox workbook instead of
    // relying on the short, legacy sheet lists in BOOKS. Only names are sent
    // to the browser; workbook cell values remain server-side.
    const workbooks = await Promise.all(
      Object.entries(BOOKS).map(async ([key, cfg]) => {
        const sheets = await readAllSheets(req, key);
        return {
          key,
          title: cfg.title,
          sheets: sheets.map((sheet) => sheet.name)
        };
      })
    );
    return send(res, 200, { workbooks });
  } catch (error) {
    return send(res, 502, {
      error: error?.message || "Unable to load workbook structure from Dropbox."
    });
  }
}
