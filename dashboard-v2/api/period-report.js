import { getRole, send, supabaseRequest } from "../lib/server.js";
const MONTHS = ["January","February","March","April","May","June","July","August","September","October","November","December"];
export default async function handler(req,res) {
  if(req.method!=="GET") return send(res,405,{error:"Method not allowed."});
  if(!getRole(req)) return send(res,401,{error:"Please sign in again."});
  try {
    const requestId=String(req.query?.requestId||"");
    if(requestId){
      if(!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(requestId)) return send(res,400,{error:"Invalid report request."});
      const r=await supabaseRequest("period_report_requests?id=eq."+encodeURIComponent(requestId)+"&select=id,status,result,error&limit=1");
      const rows=await r.json();const item=rows?.[0];
      if(!item)return send(res,404,{error:"Report request not found."});
      return send(res,200,{status:item.status,result:item.result||null,error:item.error||null});
    }
    const sheet=String(req.query?.sheet||"");
    const month=String(req.query?.month||"");
    const year=Number(req.query?.year);
    if(!["Report","Daily Collection"].includes(sheet)||!MONTHS.includes(month)||!Number.isInteger(year)||year<2000||year>2100)
      return send(res,400,{error:"Select a valid month and year."});
    const r=await supabaseRequest("period_report_requests",{method:"POST",headers:{"Content-Type":"application/json",Prefer:"return=representation"},body:JSON.stringify({sheet,month_name:month,year,status:"pending"})});
    const rows=await r.json();const item=rows?.[0];
    if(!item?.id)throw new Error("Could not queue the Excel calculation.");
    return send(res,202,{requestId:item.id,status:item.status});
  } catch(e) {
    return send(res,502,{error:e?.message||"Excel report service unavailable."});
  }
}
