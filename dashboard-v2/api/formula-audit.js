import { BOOKS, readFormulaAudit, send } from "../lib/server.js";
export default async function handler(req,res) {
 if(req.method!=="GET")return send(res,405,{error:"Method not allowed."});
 const {book,sheet,maxRow}=req.query||{};
 if(!BOOKS[book]||!BOOKS[book].sheets.includes(sheet))return send(res,404,{error:"Section not available."});
 try{return send(res,200,await readFormulaAudit(book,sheet,Math.min(1000,Math.max(1,Number(maxRow)||100))))}
 catch(e){return send(res,502,{error:e.message||"Unable to inspect workbook formulas."})}
}
