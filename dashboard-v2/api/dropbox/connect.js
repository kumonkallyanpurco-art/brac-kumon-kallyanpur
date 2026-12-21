import { randomBytes, createHash } from "node:crypto";
import { setCookie, send, getRole } from "../../lib/server.js";
export default function handler(req,res){
 if(req.method!=="GET")return send(res,405,{error:"Method not allowed."});
 if(getRole(req)!=="admin")return send(res,403,{error:"Admin access required."});
 const key=process.env.DROPBOX_APP_KEY;if(!key)return send(res,503,{error:"Dropbox App Key is not configured."});
 const verifier=randomBytes(48).toString("base64url");
 const challenge=createHash("sha256").update(verifier).digest("base64url");
 setCookie(res,"kc_oauth_verifier",verifier,600);
 const p=new URLSearchParams({client_id:key,response_type:"code",token_access_type:"offline",code_challenge:challenge,code_challenge_method:"S256"});
 return send(res,200,{authorizationUrl:"https://www.dropbox.com/oauth2/authorize?"+p.toString()});
}
