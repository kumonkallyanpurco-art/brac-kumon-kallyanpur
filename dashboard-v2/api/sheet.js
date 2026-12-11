import { BOOKS, getRole, readSheet, send, setCookie } from "../lib/server.js";
export default async function handler(req,res) {
 if(req.method!=="GET")return send(res,405,{error:"Method not allowed."});
 const role=getRole(req);if(!role)return send(res,401,{error:"Please sign in again."});
 const {book,sheet}=req.query||{};const cfg=BOOKS[book];
 if(!cfg||!cfg.sheets.includes(sheet))return send(res,404,{error:"Section not available."});
 if(cfg.adminOnly&&role!=="admin")return send(res,403,{error:"Admin access required."});
 try{
  const data=await readSheet(req,book,sheet);
  if(data.auth&&typeof data.auth==="object"&&data.auth.cookie)setCookie(res,"kc_dropbox",data.auth.cookie,31536000);
  return send(res,200,{book,sheet,rows:data.rows,range:data.range,updatedAt:new Date().toISOString(),source:"Dropbox-synced Excel"});
 }catch(e){return send(res,502,{error:e.message||"Unable to load Excel data."});}
}
