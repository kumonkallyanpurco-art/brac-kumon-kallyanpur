import { randomBytes, createHash } from "node:crypto";
import { clearCookie, setCookie, oauthRedirectUri } from "../../lib/server.js";
export default function handler(req,res){
 if(req.method!=="GET")return res.status(405).end("Method not allowed");
 const key=process.env.DROPBOX_APP_KEY;if(!key)return res.status(503).send("Dropbox App Key is not configured.");
 const state=randomBytes(24).toString("base64url"),verifier=randomBytes(48).toString("base64url");
 const challenge=createHash("sha256").update(verifier).digest("base64url");
 setCookie(res,"kc_oauth_state",state,600);
 res.setHeader("Set-Cookie",[
  "kc_oauth_state="+encodeURIComponent(state)+"; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=600",
  "kc_oauth_verifier="+encodeURIComponent(verifier)+"; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=600"
 ]);
 const p=new URLSearchParams({client_id:key,response_type:"code",token_access_type:"offline",code_challenge:challenge,code_challenge_method:"S256",state,redirect_uri:oauthRedirectUri(req)});
 res.redirect(302,"https://www.dropbox.com/oauth2/authorize?"+p.toString());
}
