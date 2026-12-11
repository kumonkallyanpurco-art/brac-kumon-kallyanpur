import { cookie, clearCookie, setCookie, seal, oauthRedirectUri } from "../../lib/server.js";
export default async function handler(req,res){
 if(req.method!=="GET")return res.status(405).end("Method not allowed");
 const {code,state,error}=req.query||{};
 const expected=cookie(req,"kc_oauth_state"),verifier=cookie(req,"kc_oauth_verifier");
 const clear=["kc_oauth_state=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0","kc_oauth_verifier=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0"];
 if(error||!code||!state||!expected||state!==expected||!verifier||!process.env.DROPBOX_APP_KEY){res.setHeader("Set-Cookie",clear);return res.redirect(302,"/?dropbox=failed");}
 try{
  const body=new URLSearchParams({code,grant_type:"authorization_code",client_id:process.env.DROPBOX_APP_KEY,code_verifier:verifier,redirect_uri:oauthRedirectUri(req)});
  const r=await fetch("https://api.dropbox.com/oauth2/token",{method:"POST",headers:{"Content-Type":"application/x-www-form-urlencoded"},body});
  const j=await r.json().catch(()=>({}));
  if(!r.ok||!j.refresh_token||!j.access_token)throw new Error("Dropbox OAuth token exchange failed.");
  const encrypted=seal({refresh_token:j.refresh_token,access_token:j.access_token,expires_at:Date.now()+(j.expires_in||14400)*1000});
  res.setHeader("Set-Cookie",[...clear,"kc_dropbox="+encodeURIComponent(encrypted)+"; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=31536000"]);
  return res.redirect(302,"/?dropbox=connected");
 }catch(e){res.setHeader("Set-Cookie",clear);return res.redirect(302,"/?dropbox=failed");}
}
