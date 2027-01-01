const types={'/':'text/html; charset=utf-8','/app.css':'text/css; charset=utf-8','/app.js':'text/javascript; charset=utf-8'};
const reply=(value,status=200)=>Response.json(value,{status,headers:{'cache-control':'private, no-store','x-content-type-options':'nosniff'}});
const states=new Set(['','Positive','Negative','Closed','Needs review']);
function withReviewedOutcomes(data) {
  const reviewed=new Map(starter.agencies.filter(a=>(a.closedEvidence||a.outcomeEvidence||a.outcome&&a.replies?.some(r=>!r.auto))&&a.email).map(a=>[a.email.toLowerCase(),a]));
  return {...data,agencies:data.agencies.map(a=>{
    const decision=typeof a.email==='string'?reviewed.get(a.email.toLowerCase()):null;
    if(!decision) return a;
    if(a.outcome&&!decision.closedEvidence&&!decision.outcomeEvidence)return a;
    return decision.closedEvidence?{...a,outcome:'Closed',closedAt:decision.closedAt,closedEvidence:decision.closedEvidence}:{...a,outcome:decision.outcome,outcomeEvidence:decision.outcomeEvidence};
  })};
}
function snapshotValid(value) {
  return value && /^\d{4}-\d{2}-\d{2}/.test(value.updated) && Array.isArray(value.agencies) && value.agencies.length > 0 && value.agencies.length <= 10000 && value.agencies.every(a=>typeof a.company==='string' && ['US','UK','Europe'].includes(a.region) && Array.isArray(a.events) && Array.isArray(a.replies));
}
const syncTools=[
  {name:'read_refresh_status',description:'Read LeadRadar source dates and agency counts.',inputSchema:{type:'object',properties:{},additionalProperties:false}},
  {name:'import_campaign_region',description:'Replace a verified regional snapshot in private LeadRadar. Include existing and newly reconciled send and reply evidence for each agency.',inputSchema:{type:'object',required:['region','updated','agencies'],properties:{region:{enum:['US','UK','Europe']},updated:{type:'string'},agencies:{type:'array',items:{type:'object'},maxItems:1000}},additionalProperties:false}}
];
async function sync(request,env) {
  const {id,method,params}=await request.json();
  const respond=result=>reply({jsonrpc:'2.0',id,result});
  if(method==='server/discover') return respond({supportedVersions:['2026-07-28'],capabilities:{tools:{}}});
  if(method==='tools/list') return respond({tools:syncTools});
  if(method!=='tools/call') return reply({jsonrpc:'2.0',id,error:{code:-32601,message:'Method not found'}});
  const content=(value,isError=false)=>respond({isError,content:[{type:'text',text:JSON.stringify(value)}]});
  const current=await env.DB.prepare('SELECT payload FROM snapshots WHERE id=1').first();
  const prior=withReviewedOutcomes(current?JSON.parse(current.payload):starter);
  if(params?.name==='read_refresh_status') return content({updated:prior.updated,imported:Boolean(current),regions:Object.fromEntries(['US','UK','Europe'].map(region=>[region,prior.agencies.filter(a=>a.region===region).length]))});
  if(params?.name!=='import_campaign_region') return content({error:'Unknown tool'},true);
  const {region,updated,agencies}=params.arguments??{};
  if(!snapshotValid({updated,agencies})||!agencies.every(a=>a.region===region)) return content({error:'Invalid regional snapshot'},true);
  const priorByEmail=new Map(prior.agencies.filter(a=>a.region===region&&a.closedEvidence&&a.email).map(a=>[a.email.toLowerCase(),a]));
  const merged=agencies.map(a=>{
    const previous=typeof a.email==='string'?priorByEmail.get(a.email.toLowerCase()):null;
    return previous?{...a,outcome:'Closed',closedAt:previous.closedAt,closedEvidence:previous.closedEvidence}:a;
  });
  const payload={...prior,updated,regionUpdated:{...prior.regionUpdated,[region]:updated},agencies:[...prior.agencies.filter(a=>a.region!==region),...merged]};
  await env.DB.prepare('INSERT INTO snapshots(id,payload) VALUES(1,?) ON CONFLICT(id) DO UPDATE SET payload=excluded.payload').bind(JSON.stringify(payload)).run();
  return content({updated,region,count:agencies.length});
}
async function productList(env){
 const row=await env.DB.prepare('SELECT payload FROM snapshots WHERE id=1').first()
 return row?JSON.parse(row.payload).productContacts??[]:[]
}
export default {async fetch(request,env) {
  const {pathname,searchParams}=new URL(request.url);
  const product=searchParams.get('workspace')==='product-marketing';
  const workspace=product?'product-marketing':'gtm-agencies';
  const method=request.method;
  if(pathname==='/api/contact'&&method==='POST'){
    if(!request.headers.get('oai-authenticated-user-id')||request.headers.get('origin')!==new URL(request.url).origin)return reply({error:'Unauthorized'},403)
    const {company,name,email,region,country}=await request.json()
    if(![company,name,email,country].every(v=>typeof v==='string'&&v.trim()&&v.length<150&&!/[<>|]/.test(v))||!/^\S+@[^@\s]+\.\w+$/.test(email)||!['US','UK','Europe',...(product?['Canada']:[])].includes(region))return reply({error:'Check contact fields.'},400)
    const row=await env.DB.prepare("SELECT payload FROM snapshots WHERE id=1").first()
    const base=row?JSON.parse(row.payload):{...starter}
    const field=product?'productContacts':'agencies'
    const list=base[field]??[]
    if(list.some(a=>a.email?.toLowerCase()===email.toLowerCase()))return reply({error:'Already in this workspace.'},409)
    base[field]=[...list,{company,name,email:email.toLowerCase(),region,country,events:[],replies:[],second:'',secondEmail:'',outcome:''}]
    base.updated=new Date().toISOString()
    const result=row?await env.DB.prepare('UPDATE snapshots SET payload=? WHERE id=1 AND payload=?').bind(JSON.stringify(base),row.payload).run():await env.DB.prepare('INSERT OR IGNORE INTO snapshots(id,payload) VALUES(1,?)').bind(JSON.stringify(base)).run()
    if(!(result.meta??result).changes)return reply({error:'Another edit was saved. Try again.'},409)
    return reply({ok:true})
  }
  if(method==='POST'&&pathname==='/api/send-events'){
    try{if(product){const contacts=await productList(env);for(const a of contacts)productSheetEmails.add(a.email)}return await ingestSends(request,env,workspace);}
    catch(error){return reply({error:'Send activity could not be recorded.'},error instanceof SyntaxError?400:503);}
  }
  if(method==='POST'&&pathname==='/api/portfolio-event'){
    try{return await recordPortfolio(request,env);}
    catch(error){return reply({error:'Attribution event could not be recorded.'},error instanceof SyntaxError?400:503);}
  }
  if(pathname==='/api/sequence-copy'){
    const service=Boolean(env.SEND_SYNC_KEY)&&equalTag(request.headers.get('authorization')??'','Bearer '+env.SEND_SYNC_KEY);
    const prefix=product?'product-marketing:':'';
    const owner=!service&&Boolean(request.headers.get('oai-authenticated-user-id'));
    if(!owner&&!(method==='GET'&&service))return reply({error:'Unauthorized.'},401);
    try{
      if(method==='GET'){
        const rows=await env.DB.prepare("SELECT step,subject,body,version FROM sequence_copy WHERE state='approved' AND step IN (?,?,?)").bind(...['initial','follow','final'].map(step=>prefix+step)).all();
        return reply({approved:Object.fromEntries(rows.results.map(({step,...value})=>[step.slice(prefix.length),value]))});
      }
      if(method==='PUT'){
        if(request.headers.get('origin')!==new URL(request.url).origin)return reply({error:'Invalid origin.'},403);
        const {step,subject='',body}=await request.json();
        if(!['initial','follow','final'].includes(step)||
          typeof body!=='string'||!body.trim()||body.length>12000||
          typeof subject!=='string'||subject.length>250||/[\r\n]/.test(subject)||
          (step==='initial'?!subject.trim():Boolean(subject)))return reply({error:'Enter a valid email body and subject.'},400);
        const version=crypto.randomUUID();
        await env.DB.prepare("INSERT INTO sequence_copy (step,state,subject,body,version) VALUES (?,'approved',?,?,?) ON CONFLICT(step,state) DO UPDATE SET subject=excluded.subject,body=excluded.body,version=excluded.version").bind(prefix+step,subject.trim(),body.trim(),version).run();
        return reply({subject:subject.trim(),body:body.trim(),version});
      }
      return reply({error:'Method not allowed.'},405);
    }catch(error){return reply({error:'Sequence copy could not be processed.'},error instanceof SyntaxError?400:503);}
  }
  if (pathname==='/mcp'&&method==='POST') {
    if (!request.headers.get('oai-authenticated-user-id')) return reply({error:'Unauthorized'},401);
    try { return await sync(request,env); } catch { return reply({error:'Sync request could not be processed.'},400); }
  }
  if (method==='GET' && Object.hasOwn(assets,pathname)) {
    const contentType=types[pathname]??(pathname.endsWith('.svg')?'image/svg+xml':pathname.endsWith('.css')?types['/app.css']:types['/app.js']);
    return new Response(assets[pathname],{headers:{'content-type':contentType,'cache-control':'private, no-store','x-content-type-options':'nosniff','referrer-policy':'same-origin'}});
  }
  if (method==='GET'&&pathname==='/api/health') {
    try {
      const current=await env.DB.prepare("SELECT payload FROM snapshots WHERE id=1").first();
      const edits=await env.DB.prepare("SELECT lead,outcome FROM outcomes").all();
      const outcomes=new Map(edits.results.map(x=>[x.lead,x.outcome]));
      const data=withReviewedOutcomes(current?JSON.parse(current.payload):starter);
      const closed=data.agencies.filter(a=>(outcomes.get([a.region,a.company,a.email].join('|'))??a.outcome)==='Closed').length;
      const positive=data.agencies.filter(a=>(outcomes.get([a.region,a.company,a.email].join('|'))??a.outcome)==='Positive').length;
      return reply({status:'ok',release:'delivery-notices',updated:data.updated,closed,positive,portfolioConfigured:Boolean(env.PORTFOLIO_TRACKING_KEY),sendSyncConfigured:Boolean(env.SEND_SYNC_KEY)});
    } catch { return reply({status:'unavailable'},503); }
  }
  if (!pathname.startsWith('/api/')) return reply({error:'Not found'},404);
  // The deployment must be owner-private. Its access gate also authenticates scheduled service writes.
  const visitor=request.headers.get('oai-authenticated-user-id');
  if (!visitor && pathname!=='/api/snapshot') return reply({error:'Sign in to LeadRadar.'},401);
  try {
    if (method==='GET'&&pathname==='/api/source-status') {
      const [snapshot,sends,visits]=await Promise.all([
        env.DB.prepare("SELECT json_extract(payload,'$.updated') AS updated FROM snapshots WHERE id=1").first(),
        env.DB.prepare('SELECT max(recorded_at) AS last_update FROM confirmed_sends WHERE workspace=?').bind('gtm-agencies').first(),
        env.DB.prepare('SELECT max(seen_at) AS last_event FROM portfolio_events').first()
      ]);
      return reply({lastImport:snapshot?.updated??starter.updated,imported:Boolean(snapshot),lastSend:sends?.last_update??null,lastVisit:visits?.last_event??null,portfolioConfigured:Boolean(env.PORTFOLIO_TRACKING_KEY)});
    }
    if (method==='GET'&&pathname==='/api/portfolio') return await portfolioReport(env,workspace);
    if(method==='GET'&&pathname==='/api/dashboard'&&product){
      const edits=await env.DB.prepare("SELECT lead,outcome FROM outcomes WHERE lead LIKE 'product-marketing|%'").all();
      const enriched=await overlayReplies(await overlayDelivery(await overlaySends({...productMarketing,agencies:await productList(env)},env,workspace),env,workspace),env,workspace);
      const {sourceEmails,...dashboard}=enriched;
      return reply(withOutreachQueue({...dashboard,outcomes:Object.fromEntries(edits.results.map(x=>[x.lead,x.outcome]))},workspace));
    }
    if (method==='GET'&&pathname==='/api/dashboard') {
      const current=await env.DB.prepare("SELECT payload FROM snapshots WHERE id=1").first();
      const edits=await env.DB.prepare("SELECT lead, outcome FROM outcomes WHERE lead NOT LIKE 'product-marketing|%'").all();
      const data=current?JSON.parse(current.payload):starter;
      const enriched=await overlayReplies(await overlayDelivery(await overlaySends(withReviewedOutcomes(data),env),env),env,workspace);
      delete enriched.productContacts;return reply(withOutreachQueue({...enriched,outcomes:Object.fromEntries(edits.results.map(x=>[x.lead,x.outcome])),imported:Boolean(current)},workspace));
    }
    if (method==='PUT'&&pathname==='/api/outcome') {
      if (request.headers.get('origin')!==new URL(request.url).origin) return reply({error:'Invalid origin.'},403);
      const {lead,outcome}=await request.json();
      if (typeof lead!=='string'||lead.length>300||!states.has(outcome)) return reply({error:'Invalid outcome.'},400);
      await env.DB.prepare("INSERT INTO outcomes (lead,outcome) VALUES (?,?) ON CONFLICT(lead) DO UPDATE SET outcome=excluded.outcome").bind(lead,outcome).run();
      return reply({ok:true});
    }
    if(method==='PUT'&&pathname==='/api/snapshot') {
      if (!visitor && !env.REFRESH_KEY) return reply({error:'Refresh credential unavailable.'},503);
      if (!visitor && request.headers.get('authorization')!=='Bearer '+env.REFRESH_KEY) return reply({error:'Unauthorized'},401);
      if (visitor&&request.headers.get('origin')!==new URL(request.url).origin) return reply({error:'Invalid origin.'},403);
      if (Number(request.headers.get('content-length'))>3_000_000) return reply({error:'Snapshot is too large'},413);
      const raw=await request.text();
      if (raw.length>3_000_000) return reply({error:'Snapshot is too large'},413);
      const snapshot=JSON.parse(raw);
      snapshot.productContacts=await productList(env);
      if (!snapshotValid(snapshot)) return reply({error:'Invalid snapshot.'},400);
      await env.DB.prepare("INSERT INTO snapshots(id,payload) VALUES(1,?) ON CONFLICT(id) DO UPDATE SET payload=excluded.payload").bind(JSON.stringify(snapshot)).run();
      return reply({ok:true,updated:snapshot.updated,agencies:snapshot.agencies.length});
    }
    return reply({error:'Not found'},404);
  } catch (error) {
    if(error instanceof SyntaxError) return reply({error:'Invalid JSON.'},400);
    return reply({error:'Campaign data is temporarily unavailable.'},503);
  }
}};

