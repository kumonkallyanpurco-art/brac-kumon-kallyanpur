import { BOOKS, getRole, readSheet, send } from "../lib/server.js";
export default async function handler(req,res) {
 if(req.method!=="GET")return send(res,405,{error:"Method not allowed."});
 if(!getRole(req))return send(res,401,{error:"Please sign in to view dashboard data."});
 const {book,sheet}=req.query||{};const cfg=BOOKS[book];
 if(!cfg||!cfg.sheets.includes(sheet))return send(res,404,{error:"Section not available."});
 try{
  const data=await readSheet(req,book,sheet,String(req.query?.refresh||"")==="1");
  return send(res,200,{book,sheet,rows:data.rows,attendanceSummary:data.attendanceSummary||[],range:data.range,updatedAt:new Date().toISOString(),source:"Dropbox-synced Excel",sourceModifiedAt:data.sourceFileMeta?.server_modified||null,sourceRevision:data.sourceFileMeta?.rev||null,sourceContentHash:data.sourceFileMeta?.content_hash||null});
 }catch(e){return send(res,502,{error:e.message||"Unable to load Excel data."});}
}
