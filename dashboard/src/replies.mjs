async function ingestReplies(items,env,workspace){
  const id=/^[a-z0-9_-]{8,120}$/i;
  const valid=item=>item&&id.test(item.id??'')&&id.test(item.thread??'')&&
    typeof item.sender==='string'&&item.sender.length<=254&&/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(item.sender)&&
    allowedRecipient(workspace,item.sender)&&typeof item.receivedAt==='string'&&Number.isFinite(Date.parse(item.receivedAt))&&
    typeof item.auto==='boolean'&&['','Positive','Negative'].includes(item.outcome)&&(!item.auto||item.outcome==='')&&
    typeof item.summary==='string'&&item.summary.length<=320;
  if(!Array.isArray(items)||!items.length||items.length>50||!items.every(valid))return reply({error:'Invalid Gmail reply.'},400);
  const statements=items.map(item=>env.DB.prepare('INSERT OR IGNORE INTO gmail_replies(workspace,id,thread,sender,received_at,auto,outcome,summary) VALUES (?,?,?,?,?,?,?,?)')
    .bind(workspace,item.id,item.thread,item.sender.toLowerCase(),new Date(item.receivedAt).toISOString(),Number(item.auto),item.outcome,item.summary));
  const result=await env.DB.batch(statements);
  return reply({ok:true,added:result.reduce((count,item)=>count+(item.meta?.changes??0),0)});
}
async function overlayReplies(data,env,workspace){
  const {results}=await env.DB.prepare('SELECT id,thread,sender,received_at,auto,outcome,summary FROM gmail_replies WHERE workspace=? ORDER BY received_at,id').bind(workspace).all();
  if(!results.length)return data;
  const byThread=new Map();
  for(const item of results){
    const key=item.thread+'|'+item.sender;
    if(!byThread.has(key))byThread.set(key,[]);
    byThread.get(key).push(item);
  }
  function attach(address,thread,events,previous,outcome){
    const threads=new Set([thread,...(events??[]).map(e=>e.thread)].filter(Boolean));
    const matches=[...threads].flatMap(id=>byThread.get(id+'|'+address?.toLowerCase())??[]);
    const replies=new Map((previous??[]).map(r=>[r.id,r]));
    for(const item of matches)if(!replies.has(item.id))replies.set(item.id,{id:item.id,time:item.received_at,auto:Boolean(item.auto),summary:item.summary});
    const qualified=matches.filter(item=>!item.auto);
    const rating=outcome==='Closed'?outcome:qualified.some(item=>item.outcome==='Positive')?'Positive':outcome||qualified.find(item=>item.outcome==='Negative')?.outcome;
    return {replies:[...replies.values()].sort((a,b)=>Date.parse(b.time)-Date.parse(a.time)),outcome:rating};
  }
  return {...data,agencies:data.agencies.map(a=>{
    const first=attach(a.email,a.thread,a.events,a.replies,a.outcome);
    const second=attach(a.secondEmail,a.secondThread,a.secondEvents,a.secondReplies,a.secondOutcome);
    return {...a,...first,secondReplies:second.replies,secondOutcome:second.outcome};
  })};
}
