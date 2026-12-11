import { cookie, unseal, send } from "../../lib/server.js";
export default function handler(req,res){
 if(req.method!=="GET")return send(res,405,{error:"Method not allowed."});
 const saved=unseal(cookie(req,"kc_dropbox"));
 return send(res,200,{connected:!!saved?.refresh_token});
}
