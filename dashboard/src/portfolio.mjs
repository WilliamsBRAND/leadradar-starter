const portfolioKinds=new Set(['visit','project','contact']);
const tokenPattern=/^([a-f0-9]{32})\.([123])\.([a-f0-9]{32})$/;
const bytes=value=>new TextEncoder().encode(value);
async function attributionKey(value){
  return crypto.subtle.importKey('raw',bytes(value),{name:'HMAC',hash:'SHA-256'},false,['sign','verify']);
}
async function tag(key,text){
  return [...new Uint8Array(await crypto.subtle.sign('HMAC',key,bytes(text))).slice(0,16)].map(n=>n.toString(16).padStart(2,'0')).join('');
}
function equalTag(a,b){
  if(a.length!==b.length)return false;
  let diff=0;for(let i=0;i<a.length;i++)diff|=a.charCodeAt(i)^b.charCodeAt(i);
  return diff===0;
}
async function recordPortfolio(request,env){
  if(!env.PORTFOLIO_TRACKING_KEY)return reply({error:'Attribution is not configured.'},503);
  const raw=await request.text();
  if(raw.length>1200)return reply({error:'Payload too large.'},413);
  const body=JSON.parse(raw);
  const token=typeof body?.token==='string'?tokenPattern.exec(body.token):null;
  if(!token||!portfolioKinds.has(body.kind)||!(/^[a-f0-9-]{36}$/i.test(body.session??'')))return reply({error:'Invalid attribution event.'},400);
  const [,lead,step,signature]=token;
  const key=await attributionKey(env.PORTFOLIO_TRACKING_KEY);
  if(!equalTag(signature,await tag(key,'link:'+lead+':'+step)))return reply({error:'Invalid link.'},403);
  await env.DB.prepare('INSERT OR IGNORE INTO portfolio_events (lead,step,kind,session,seen_at) VALUES (?,?,?,?,?)').bind(lead,Number(step),body.kind,body.session,new Date().toISOString()).run();
  return reply({ok:true},202);
}
async function portfolioReport(env,workspace){
  if(!env.PORTFOLIO_TRACKING_KEY)return reply({configured:false,records:[],unmatched:0});
  const rows=(await env.DB.prepare('SELECT lead,step,kind,COUNT(*) AS events,MIN(seen_at) AS first_seen,MAX(seen_at) AS last_seen FROM portfolio_events GROUP BY lead,step,kind ORDER BY last_seen DESC LIMIT 3000').all()).results;
  if(!rows.length)return reply({configured:true,records:[],unmatched:0});
  const product=workspace==='product-marketing';
  const current=product?null:await env.DB.prepare('SELECT payload FROM snapshots WHERE id=1').first();
  const dashboard=product?productMarketing:current?JSON.parse(current.payload):starter;
  const contacts=new Map();
  for(const a of dashboard.agencies){
    for(const c of [{name:a.name,email:a.email},{name:a.second,email:a.secondEmail}]){
      if(!c.email)continue;
      const address=c.email.trim().toLowerCase();
      contacts.set(address,{name:c.name,email:address,company:a.company,region:a.region});
    }
  }
  const key=await attributionKey(env.PORTFOLIO_TRACKING_KEY);
  const namespace=product?'lead:product-marketing:':'lead:';
  const byId=new Map(await Promise.all([...contacts].map(async ([email,contact])=>[await tag(key,namespace+email),contact])));
  const records=rows.flatMap(row=>byId.has(row.lead)?[{...byId.get(row.lead),step:row.step,kind:row.kind,count:row.events,firstSeen:row.first_seen,lastSeen:row.last_seen}]:[]);
  return reply({configured:true,records,unmatched:0});
}
