const emailSteps={1:'Initial outreach',2:'First follow-up',3:'Final follow-up'};
const lagosDay=new Intl.DateTimeFormat('en-CA',{dateStyle:'short',timeZone:'Africa/Lagos'});
function validSend(event){
  return event&&/^[a-z0-9_-]{8,120}$/i.test(event.id??'')&&/^[a-z0-9_-]{8,120}$/i.test(event.thread??'')&&typeof event.recipient==='string'&&event.recipient.length<=254&&/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(event.recipient)&&[1,2,3].includes(event.step)&&typeof event.sentAt==='string'&&/^\d{4}-\d{2}-\d{2}T/.test(event.sentAt)&&Number.isFinite(Date.parse(event.sentAt));
}
const productSheetEmails=new Set(productMarketing.sourceEmails);
const allowedRecipient=(workspace,recipient)=>workspace!=='product-marketing'||productSheetEmails.has(recipient.trim().toLowerCase());
async function ingestSends(request,env,workspace='gtm-agencies'){
  if(!env.SEND_SYNC_KEY)return reply({error:'Send sync is not configured.'},503);
  if(!equalTag(request.headers.get('authorization')??'','Bearer '+env.SEND_SYNC_KEY))return reply({error:'Unauthorized.'},401);
  const raw=await request.text();
  if(raw.length>40000)return reply({error:'Payload too large.'},413);
  const payload=JSON.parse(raw);
  if(payload.probe===true){
    await env.DB.prepare('SELECT id FROM confirmed_sends LIMIT 1').first();
    return reply({ok:true,mode:'probe'});
  }
  if(Object.hasOwn(payload,'deliveryNotices'))return ingestDeliveryNotices(payload.deliveryNotices,env,workspace);
  if(Object.hasOwn(payload,'gmailReplies'))return ingestReplies(payload.gmailReplies,env,workspace);
  const items=payload.events;
  if(!Array.isArray(items)||!items.length||items.length>50||!items.every(validSend))return reply({error:'Invalid Gmail-confirmed send.'},400);
  if(!items.every(event=>allowedRecipient(workspace,event.recipient)))return reply({error:'Recipient is missing from the company workbook import.'},400);
  const recorded=new Date().toISOString();
  const statements=items.map(e=>env.DB.prepare('INSERT OR IGNORE INTO confirmed_sends(id,thread,recipient,step,contacted_at,recorded_at,workspace) VALUES (?,?,?,?,?,?,?)').bind(e.id,e.thread,e.recipient.trim().toLowerCase(),e.step,new Date(e.sentAt).toISOString(),recorded,workspace));
  const results=await env.DB.batch(statements);
  return reply({ok:true,accepted:items.length,added:results.reduce((n,r)=>n+(r.meta?.changes??0),0)});
}
async function overlaySends(data,env,workspace='gtm-agencies'){
  const rows=(await env.DB.prepare('SELECT id,thread,recipient,step,contacted_at,recorded_at FROM confirmed_sends WHERE workspace=? ORDER BY contacted_at,id').bind(workspace).all()).results;
  if(!rows.length)return {...data,liveSending:Boolean(env.SEND_SYNC_KEY)};
  const contacts=new Map(), threads=new Map();
  const agencies=data.agencies.map(a=>{
    const agency={...a,events:[...a.events],secondEvents:[...(a.secondEvents??[])]};
    for(const [thread,second] of [[agency.thread,false],[agency.secondThread,true],...agency.events.map(e=>[e.thread,false]),...agency.secondEvents.map(e=>[e.thread,true])])if(thread)threads.set(thread,{agency,second});
    for(const [email,second] of [[agency.email,false],[agency.secondEmail,true]]){
      if(typeof email!=='string'||!email)continue;
      const key=email.trim().toLowerCase();
      if(!contacts.has(key)||!second)contacts.set(key,{agency,second});
    }
    return agency;
  });
  const seen=new Set(agencies.flatMap(a=>[...a.events,...a.secondEvents].map(e=>e.id)));
  let latest='', newestDay=String(data.updated).slice(0,10);
  for(const row of rows){
    if(row.recorded_at>latest)latest=row.recorded_at;
    const match=threads.get(row.thread)??contacts.get(row.recipient);
    if(!match||seen.has(row.id))continue;
    const {agency,second}=match;
    const event={id:row.id,label:emailSteps[row.step],time:row.contacted_at,thread:row.thread};
    const events=second?agency.secondEvents:agency.events;
    events.push(event);
    if(second)agency.secondThread ||= row.thread;else agency.thread ||= row.thread;
    const stamp=lagosDay.format(new Date(row.contacted_at));
    if(stamp>newestDay)newestDay=stamp;
    seen.add(row.id);
  }
  for(const a of agencies)for(const list of [a.events,a.secondEvents])list.sort((x,y)=>Date.parse(x.time)-Date.parse(y.time));
  return {...data,updated:newestDay,agencies,liveSending:Boolean(env.SEND_SYNC_KEY),lastSendSync:latest,sendSyncCount:rows.length};
}
