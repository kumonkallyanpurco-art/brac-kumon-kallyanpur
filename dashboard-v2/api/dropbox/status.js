import { getStoredDropbox, send } from "../../lib/server.js";
export default async function handler(req,res){
 if(req.method!=="GET")return send(res,405,{error:"Method not allowed."});
 try{const saved=await getStoredDropbox();return send(res,200,{connected:!!saved?.dropbox_refresh_token});}
 catch(e){return send(res,503,{connected:false,error:e.message||"Dropbox status unavailable."});}
}
