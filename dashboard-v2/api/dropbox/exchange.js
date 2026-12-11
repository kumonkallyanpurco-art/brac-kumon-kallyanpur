import { cookie, clearCookie, setCookie, seal, send } from "../../lib/server.js";
export default async function handler(req,res){
 if(req.method!=="POST")return send(res,405,{error:"Method not allowed."});
 const verifier=cookie(req,"kc_oauth_verifier"),code=String(req.body?.code||"").trim();
 if(!verifier||!code||code.length>2048||!process.env.DROPBOX_APP_KEY)return send(res,400,{error:"Authorization code is missing or expired. Start the Dropbox connection again."});
 try{
  const body=new URLSearchParams({code,grant_type:"authorization_code",client_id:process.env.DROPBOX_APP_KEY,code_verifier:verifier});
  const r=await fetch("https://api.dropbox.com/oauth2/token",{method:"POST",headers:{"Content-Type":"application/x-www-form-urlencoded"},body});
  const j=await r.json().catch(()=>({}));
  if(!r.ok||!j.refresh_token||!j.access_token)throw new Error("Dropbox did not accept the authorization code. Please try connecting again.");
  const encrypted=seal({refresh_token:j.refresh_token,access_token:j.access_token,expires_at:Date.now()+(j.expires_in||14400)*1000});
  res.setHeader("Set-Cookie",[
   "kc_oauth_verifier=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0",
   "kc_dropbox="+encodeURIComponent(encrypted)+"; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=31536000"
  ]);
  return send(res,200,{connected:true});
 }catch(e){clearCookie(res,"kc_oauth_verifier");return send(res,401,{error:e.message||"Dropbox connection failed."});}
}
