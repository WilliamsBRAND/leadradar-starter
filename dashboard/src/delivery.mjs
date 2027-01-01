const noticeKinds=new Set(['Bounce','Delay','Blocked']);
async function ingestDeliveryNotices(items,env,workspace='gtm-agencies'){
  const valid=n=>n&&/^[a-z0-9_-]{8,120}$/i.test(n.id??'')&&typeof n.recipient==='string'&&n.recipient.length<=254&&/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(n.recipient)&&noticeKinds.has(n.kind)&&typeof n.occurredAt==='string'&&Number.isFinite(Date.parse(n.occurredAt))&&typeof n.diagnostic==='string'&&n.diagnostic.length<=240;
  if(!Array.isArray(items)||!items.length||items.length>50||!items.every(valid))return reply({error:'Invalid Gmail delivery notice.'},400);
  if(!items.every(notice=>allowedRecipient(workspace,notice.recipient)))return reply({error:'Recipient is missing from the company workbook import.'},400);
  const operations=items.map(n=>env.DB.prepare('INSERT OR IGNORE INTO delivery_notices (id,recipient,kind,occurred_at,diagnostic,workspace) VALUES (?,?,?,?,?,?)').bind(n.id,n.recipient.toLowerCase(),n.kind,new Date(n.occurredAt).toISOString(),n.diagnostic,workspace));
  const results=await env.DB.batch(operations);
  return reply({ok:true,accepted:items.length,added:results.reduce((n,r)=>n+(r.meta?.changes??0),0)});
}
async function overlayDelivery(data,env,workspace='gtm-agencies'){
  const result=await env.DB.prepare('SELECT id,recipient,kind,occurred_at,diagnostic FROM delivery_notices WHERE workspace=? ORDER BY occurred_at DESC').bind(workspace).all();
  const byRecipient=new Map();
  for(const n of result.results){
    if(!byRecipient.has(n.recipient))byRecipient.set(n.recipient,[]);
    byRecipient.get(n.recipient).push(n);
  }
  return {...data,agencies:data.agencies.map(a=>({...a,deliveryEvents:[...new Map([...(a.deliveryEvents??[]),...(byRecipient.get(a.email?.toLowerCase())??[]),...(byRecipient.get(a.secondEmail?.toLowerCase())??[])].map(n=>[n.id,n])).values()]}))};
}
