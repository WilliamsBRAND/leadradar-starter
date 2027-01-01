const screen=document.querySelector('#screen');
const dialog=document.querySelector('#detail');
const sidebarToggle=document.querySelector('#sidebar-toggle');
if(sidebarToggle){
  const shell=document.querySelector('#app-shell');
  function setSidebar(open) {
    const label=open?'Close sidebar':'Open sidebar';
    shell.dataset.sidebar=open?'open':'closed';
    sidebarToggle.setAttribute('aria-expanded',String(open));
    sidebarToggle.setAttribute('aria-label',label);
    sidebarToggle.title=label;
  }
  let saved;
  try{saved=localStorage.getItem('leadradar.sidebar');}catch{}
  setSidebar(saved!=='closed');
  sidebarToggle.onclick=()=>{
    const open=sidebarToggle.getAttribute('aria-expanded')!=='true';
    setSidebar(open);
    try{localStorage.setItem('leadradar.sidebar',open?'open':'closed');}catch{}
  };
}
const productWorkspace=new URLSearchParams(location.search).get('workspace')==='product-marketing';
const workspacePicker=document.querySelector('#workspace-picker');
if(workspacePicker){
  workspacePicker.value=productWorkspace?'product-marketing':'gtm-agencies';
  workspacePicker.onchange=()=>{location.href=(workspacePicker.value==='product-marketing'?'?workspace=product-marketing':'/')+'#overview';};
}
const workspaceApi=path=>productWorkspace?path+'?workspace=product-marketing':path;
const names={overview:'Overview',campaigns:'Campaigns',sequences:'Sequences',leads:'Leads',inbox:'Inbox',portfolio:'Portfolio',analytics:'Analytics',settings:'Settings'};
const regions={all:'All regions',US:'United States',UK:'United Kingdom',Europe:'Europe',...(productWorkspace?{Canada:'Canada'}:{})};
const labels=['Emails sent','Replied','Positive','Closed','Negative'];
const state={region:'all',days:'all',query:'',status:'All stages',page:0};
const dateFormat=new Intl.DateTimeFormat('en-CA',{timeZone:'Africa/Lagos',dateStyle:'short'});
const day=value=>value?.length===10?value:value?dateFormat.format(new Date(value)):'';
const escape=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const gmail=id=>'https://mail.google.com/mail/u/0/#all/'+encodeURIComponent(id);
let data;

function within(date){
  if(state.days==='all') return true;
  const cutoff=new Date(data.updated.slice(0,10)+'T12:00:00Z');
  cutoff.setUTCDate(cutoff.getUTCDate()-Number(state.days)+1);
  return day(date)>=cutoff.toISOString().slice(0,10);
}
const key=a=>[...(productWorkspace?['product-marketing',a.campaign]:[]),a.region,a.company,a.email].join('|');
const rating=a=>data.outcomes[key(a)]??a.outcome??'';
function countedSends(events){
  const firstByStep=new Map();
  for(const event of events){
    const key=emailStage(event.label)||event.id||event;
    const first=firstByStep.get(key);
    if(!first||Date.parse(event.time)<Date.parse(first.time))firstByStep.set(key,event);
  }
  return [...firstByStep.values()].filter(event=>within(event.time));
}
const sent=a=>[...countedSends(a.events),...countedSends(a.secondEvents??[])];
const allReplies=a=>[...(a.replies??[]),...(a.secondReplies??[])];
const replies=a=>allReplies(a).filter(x=>!x.auto&&within(x.time));
const stage=a=>rating(a)||(allReplies(a).some(r=>!r.auto)?'Replied':allReplies(a).some(r=>r.auto)?'Auto-reply':a.events.length?'Sent':'Not contacted');
const resolvedOutcomes=new Set(['Positive','Negative','Closed']);
const deliveryNotices=a=>(a.deliveryEvents??[]).filter(n=>within(n.occurred_at));
const matches=(a,s)=>s==='Delivery issues'&&deliveryNotices(a).length>0||s==='All stages'||s==='Follow-ups'&&Boolean(nextFollowUp(a))||s==='Emails sent'&&sent(a).length>0||s==='Replied'&&replies(a).length>0||(stage(a)===s||s==='Positive'&&stage(a)==='Closed')&&(resolvedOutcomes.has(s)?state.days==='all'||(s==='Closed'&&a.closedAt?within(a.closedAt):replies(a).length>0):true);
const sendDateFormat=new Intl.DateTimeFormat('en-GB',{dateStyle:'medium',timeZone:'UTC'});
function nextFollowUp(a){
  const schedule=sequenceSchedule(a);
  if(!schedule||!a.events.length||resolvedOutcomes.has(rating(a))||a.replies?.length||a.deliveryEvents?.some(n=>n.recipient===a.email?.toLowerCase()&&['Bounce','Blocked'].includes(n.kind))) return null;
  if(lastStepDate(a,thirdEmail)) return null;
  const firstFollowUp=lastStepDate(a,secondEmail);
  const date=eligibleDay(firstFollowUp||lastStepDate(a,initialEmail),schedule,firstFollowUp?'final':'first');
  return date?{a,date,label:firstFollowUp?'Final follow-up':'First follow-up'}:null;
}
const showFollowUp=item=>sendDateFormat.format(new Date(item.date+'T12:00:00Z'));
function followUpTiming(item, now=new Date()){
  const today=day(now.toISOString());
  const initial=lastStepDate(item.a,initialEmail);
  const plan=plannedBatchFollowUps({region:item.a.region,campaign:item.a.campaign||campaignDefault,date:initial});
  const planned=item.label==='First follow-up'?plan.first:plan.final;
  if(planned&&planned>=today&&planned>=item.date)return 'Planned '+batchDate(planned)+' · subject to Gmail checks and capacity';
  const window=sequenceSchedule(item.a)?.window;
  return item.date<=today
    ? 'Eligible · queued for a weekday run'+(window?' ('+window+')':'')
    : 'Eligible from '+showFollowUp(item)+(window?' · weekday runs at '+window:'');
}

function followUpQueue(rows){
  const due=rows.map(nextFollowUp).filter(Boolean).sort((a,b)=>a.date.localeCompare(b.date)||a.a.company.localeCompare(b.a.company));
  const items=due.slice(0,5).map(item=>'<div class="row"><button class="text-button" data-lead="'+data.agencies.indexOf(item.a)+'">'+escape(item.a.company)+'</button><p class="muted">'+escape(item.label)+' · '+escape(followUpTiming(item))+'</p></div>').join('');
  return panel('Follow-ups by contact','<p class="muted">Dates are estimates. Check Gmail and your sending schedule before following up.</p>'+(items||'<div class="row"><p>No eligible follow-up dates in this view.</p></div>')+(due.length>5?'<div class="row"><a href="#leads?status=Follow-ups">View all '+due.length+' contacts awaiting follow-up</a></div>':''));
}
const regionList=()=>data.agencies.filter(a=>state.region==='all'||a.region===state.region);
const groups=rows=>[rows.reduce((n,a)=>n+sent(a).length,0),...labels.slice(1).map(s=>rows.filter(a=>matches(a,s)).length)];
const heading=(title,sub)=>'<div class="hero"><h1>'+title+'</h1>'+(sub?'<p class="muted">'+sub+'</p>':'')+'</div>';
const options=(values,selected)=>Object.entries(values).map(([v,l])=>'<option value="'+escape(v)+'"'+(v===selected?' selected':'')+'>'+escape(l)+'</option>').join('');
const regionFilter=()=>'<select id="region" aria-label="Region">'+options(regions,state.region)+'</select>';
const dateFilter=()=>'<select id="range" aria-label="Report date range">'+options({all:'All time',7:'Last 7 days',14:'Last 14 days',30:'Last 30 days'},state.days)+'</select>';
const panel=(title,body)=>'<section class="panel"><div class="panelhead"><h2>'+title+'</h2></div><div class="panelbody">'+body+'</div></section>';
const pill=s=>'<span class="pill '+escape(s)+'">'+escape(s)+'</span>';

function conversationTable(rows){
  const conversations=rows.filter(a=>replies(a).length||matches(a,'Closed')).map(a=>{
    const recent=replies(a).slice().sort((a,b)=>Date.parse(b.time)-Date.parse(a.time))[0];
    const status=stage(a);
    const next={Positive:'Review next step',Replied:'Review reply',Closed:'Engagement confirmed',Negative:'Outreach ended','Needs review':'Classify reply'}[status]||'Review conversation';
    return {a,recent,status,next,activity:status==='Closed'&&a.closedAt?a.closedAt:recent?.time};
  }).sort((a,b)=>Number(b.status!=='Closed'&&b.status!=='Negative')-Number(a.status!=='Closed'&&a.status!=='Negative')||Date.parse(b.activity??0)-Date.parse(a.activity??0));
  const body=conversations.map(({a,recent,status,next,activity})=>'<tr><td><button data-lead="'+data.agencies.indexOf(a)+'">'+escape(a.company)+'</button><small>'+escape(a.name||'')+'</small></td><td>'+pill(status)+'</td><td>'+escape(day(activity)||'—')+'</td><td>'+escape(next)+'</td><td>'+(a.thread?'<a href="'+gmail(status==='Closed'&&a.closedEvidence?a.closedEvidence.id:recent?.id??a.thread)+'" target="_blank" rel="noopener">Gmail</a>':'—')+'</td></tr>').join('');
  return '<section class="panel"><div class="panelhead"><div><h2>Active conversations</h2><small>Human replies and their latest outcomes</small></div><a href="#inbox">Open inbox</a></div><div class="scroll"><table><thead><tr><th>Company and contact</th><th>Outcome</th><th>Last activity</th><th>Next step</th><th>Evidence</th></tr></thead><tbody>'+(body||'<tr><td colspan="5">No human replies or closed outcomes in this view.</td></tr>')+'</tbody></table></div></section>';
}

function portfolioOverview(){
  const count=new Set((portfolioData?.records??[]).filter(r=>r.kind==='visit'&&within(r.lastSeen)&&(state.region==='all'||r.region===state.region)).map(r=>r.email)).size;
  const status=!portfolioData?'Loading portfolio activity…':portfolioData.error?'Portfolio activity could not be loaded.':!portfolioData.configured?'Portfolio attribution is not configured.':count+' contacts with an attributed visit';
  return '<div id="portfolio-overview">'+panel('Portfolio activity','<p>'+escape(status)+'</p><a href="#portfolio">View portfolio activity</a>')+'</div>';
}
function overview(){
  const rows=regionList(), counts=groups(rows);
  const events=rows.flatMap(sent);
  const active=productWorkspace?new Set(rows.filter(a=>sent(a).length&&a.email).map(a=>a.email)).size:rows.reduce((n,a)=>n+Number(countedSends(a.events).length>0)+Number(countedSends(a.secondEvents??[]).length>0),0);
  const metrics=labels.map((s,i)=>'<a class="metric" href="#'+(i?'inbox':'leads')+'?status='+encodeURIComponent(s)+'"><span>'+s+'</span><b>'+counts[i]+'</b><small>'+([active+' unique contacts','Human responses','Includes closed engagements','Confirmed outcome','Declined or not hiring'][i])+'</small></a>').join('');
  const affected=rows.filter(a=>deliveryNotices(a).length).length;
  const delivery=panel('Delivery issues','<p>'+affected+' '+(affected===1?'company':'companies')+' with Gmail delivery notices</p><a href="#leads?status=Delivery+issues">View delivery issues</a>');
  const daily={}; for(const e of events) daily[day(e.time)]=(daily[day(e.time)]??0)+1;
  const points=Object.entries(daily).sort(([a],[b])=>a.localeCompare(b));
  const peak=Math.max(1,...points.map(x=>x[1]));
  const chart=points.length?'<div class="bars" role="img" aria-label="Emails sent by date">'+points.map(([d,n])=>'<span title="'+escape(d+' · '+n+' emails')+'" style="height:'+Math.round(n/peak*100)+'%"></span>').join('')+'</div><div class="range muted"><small>'+escape(points[0][0])+'</small><small>'+escape(points.at(-1)[0])+'</small></div>':'<p class="muted">No confirmed sends in this view.</p>';
  const comparison=Object.keys(regions).filter(k=>k!=='all'&&(state.region==='all'||k===state.region)).map(k=>{
    const cohort=data.agencies.filter(a=>a.region===k), g=groups(cohort);
    const market=data.marketCounts?.[k];
    const roster=productWorkspace?'<td>'+(market?.companies??'—')+'</td><td>'+(market?.contacts??'—')+'</td>':'<td>'+cohort.length+'</td>';
    return '<tr><td><a data-region="'+k+'" href="#leads">'+regions[k]+'</a></td>'+roster+g.map(n=>'<td>'+n+'</td>').join('')+'</tr>';
  }).join('');
  return heading('Outreach overview',productWorkspace?'Campaign performance across your product marketing outreach.':'Campaign performance across your GTM tracker.')+(!data.agencies.length?welcome():'')+'<div class="toolbar">'+regionFilter()+dateFilter()+'</div><div class="metrics">'+metrics+'</div><div class="pair">'+panel('Sending activity',chart)+followUpQueue(rows)+'</div>'+delivery+portfolioOverview()+conversationTable(rows)+'<section class="panel"><div class="panelhead"><h2>Regional performance</h2></div><div class="scroll"><table><thead><tr><th>Region</th>'+(productWorkspace?'<th>Companies</th><th>Verified contacts</th>':'<th>Agencies</th>')+''+labels.map(x=>'<th>'+x+'</th>').join('')+'</tr></thead><tbody>'+comparison+'</tbody></table></div></section>';
}

function leadTable(inbox){
  const query=state.query.trim().toLowerCase();
  const rows=regionList().filter(a=>(!inbox||allReplies(a).length||rating(a))&&matches(a,state.status)&&[a.company,a.name,a.email,a.second,a.country].join(' ').toLowerCase().includes(query));
  const limit=20, offset=state.page*limit;
  const showDates=state.status==='Follow-ups';
  const ordered=showDates?[...rows].sort((a,b)=>nextFollowUp(a).date.localeCompare(nextFollowUp(b).date)||a.company.localeCompare(b.company)):rows;
  const body=ordered.slice(offset,offset+limit).map(a=>{
    const next=showDates?nextFollowUp(a):null;
    const activity=next?escape(followUpTiming(next))+'<small>'+escape(next.label)+'</small>':escape(day([...allReplies(a)].sort((x,y)=>Date.parse(y.time)-Date.parse(x.time))[0]?.time||a.events.at(-1)?.time)||'—');
    return '<tr><td><button data-lead="'+data.agencies.indexOf(a)+'">'+escape(a.company)+'</button><small>'+escape(a.country)+'</small></td><td>'+escape(a.name||'—')+'<small>'+escape(a.email)+'</small></td><td>'+pill(stage(a))+(deliveryNotices(a).length?'<small>'+escape([...new Set(deliveryNotices(a).map(n=>n.kind))].join(', '))+'</small>':'')+'</td><td>'+sequenceProgress(a)+'</td><td>'+activity+'</td><td>'+(a.thread?'<a href="'+gmail(a.thread)+'" target="_blank" rel="noopener">Gmail</a>':'—')+'</td></tr>';
  }).join('');
  const stages=['All stages','Emails sent','Delivery issues','Follow-ups','Replied','Positive','Closed','Negative','Auto-reply','Needs review','Not contacted'];
  return heading(inbox?'Inbox':'Leads',inbox?'Review replies and their source messages.':'Find any company or listed contact in your outreach tracker.')+'<div class="toolbar"><input id="query" type="search" aria-label="Search leads" placeholder="Search companies or contacts" value="'+escape(state.query)+'">'+regionFilter()+dateFilter()+'<select id="status" aria-label="Campaign status">'+options(Object.fromEntries(stages.map(x=>[x,x])),state.status)+'</select></div><section class="panel"><div class="panelhead"><h2>Matching '+(inbox?'conversations':'companies')+'</h2><small role="status">'+rows.length+' results</small></div><div class="scroll"><table><thead><tr><th>Company</th><th>First contact</th><th>Outcome</th><th>Sequence step</th><th>'+(showDates?'Follow-up timing':'Last activity')+'</th><th>Thread</th></tr></thead><tbody>'+(body||'<tr><td colspan="6">No matching records.</td></tr>')+'</tbody></table></div><div class="pager controls"><button class="button" data-page="-1" '+(offset===0?'disabled':'')+'>Previous</button><button class="button" data-page="1" '+(offset+limit>=rows.length?'disabled':'')+'>Next</button><small>Page '+(state.page+1)+' of '+Math.max(1,Math.ceil(rows.length/limit))+'</small></div></section>';
}
const initialEmail=/\b(initial outreach|first email|email 1)\b/i;
const secondEmail=/\b(first follow-up|second email|email 2)\b/i;
const thirdEmail=/\b(final follow-up|second follow-up|third email|email 3)\b/i;
function sequenceSchedule(a){
  const schedule=a.schedule;
  if(schedule&&[schedule.firstDelay,schedule.finalDelay].every(n=>Number.isInteger(n)&&n>=0&&n<=365)) return schedule;
  if(productWorkspace)return {firstDelay:3,finalDelay:3,weekdaysOnly:true,window:'noon WAT'};
  return a.region==='US'&&!a.campaign?{firstDelay:3,finalDelay:3,weekdaysOnly:true,window:'2 p.m. WAT'}:null;
}
function eligibleDay(sendDay,schedule,step){
  if(!sendDay||!schedule) return '';
  const date=new Date(sendDay+'T12:00:00Z');
  if(!Number.isFinite(date.getTime())) return '';
  date.setUTCDate(date.getUTCDate()+(step==='final'?schedule.finalDelay:schedule.firstDelay));
  while(schedule.weekdaysOnly&&(date.getUTCDay()===0||date.getUTCDay()===6)) date.setUTCDate(date.getUTCDate()+1);
  return date.toISOString().slice(0,10);
}
function lastStepDate(a,step){
  return a.events.filter(e=>step.test(e.label)).map(e=>day(e.time)).filter(Boolean).sort().at(-1)||'';
}
function sequenceProgress(a){
  if(lastStepDate(a,thirdEmail)) return 'Email 3<small>Final follow-up</small>';
  if(lastStepDate(a,secondEmail)) return 'Email 2<small>First follow-up</small>';
  return lastStepDate(a,initialEmail)?'Email 1<small>Initial outreach</small>':'Not started';
}
function batchGroups(){
  const groups=new Map();
  for(const a of data.agencies){
    const date=lastStepDate(a,initialEmail);
    if(!date) continue;
    const campaign=a.campaign||'GTM outreach';
    const id=[a.region,campaign,date,...(a.templateId?[a.templateId]:[])].join('|');
    if(!groups.has(id)) groups.set(id,{id,date,region:a.region,campaign,rows:[]});
    groups.get(id).rows.push(a);
  }
  return [...groups.values()]
    .filter(batch=>new Set(batch.rows.map(a=>String(a.email||'').trim().toLowerCase()).filter(Boolean)).size>=25)
    .sort((a,b)=>b.date.localeCompare(a.date)||a.id.localeCompare(b.id));
}
function batchSteps(a){
  const next=nextFollowUp(a);
  const first=lastStepDate(a,secondEmail), final=lastStepDate(a,thirdEmail);
  const firstDue=next?.label==='First follow-up'?next.date:'';
  return {first,final,firstDue,finalDue:next?.label==='Final follow-up'?next.date:'',projectedFinal:eligibleDay(firstDue,sequenceSchedule(a),'final')};
}
function batchDate(value){
  return value?sendDateFormat.format(new Date(value+'T12:00:00Z')):'';
}
function batchLink(id,region){
  const params=new URLSearchParams();
  if(region!=='all') params.set('region',region);
  if(id) params.set('batch',id);
  return '#campaigns'+(params.size?'?'+escape(params.toString()):'');
}
function stepLabel(done,due,projection){
  if(done) return batchDate(done)+' · Sent';
  if(due) return batchDate(due)+' · Eligible';
  if(projection) return batchDate(projection)+' · If Email 2 sends on time';
  return '—';
}
function plannedBatchFollowUps(){return {}}
function plannedBatchLabel(date,conditional=false){
  return date?'<small>'+escape((conditional?'Planned if Email 2 sends Dec 10: ':'Planned: ')+batchDate(date))+'</small>':'';
}
function batchListRow(batch,region){
  const plan=plannedBatchFollowUps(batch);
  const steps=batch.rows.map(batchSteps);
  const first=steps.filter(s=>s.first).length, final=steps.filter(s=>s.final).length;
  const dates=field=>steps.map(s=>s[field]).filter(Boolean).sort();
  const range=values=>values.length?batchDate(values[0])+(values[0]===values.at(-1)?'':' – '+batchDate(values.at(-1))):'';
  const firstDue=dates('firstDue'), finalDue=dates('finalDue'), projection=dates('projectedFinal');
  const today=day(new Date().toISOString());
  const plannedNext=[firstDue.length&&plan.first,finalDue.length&&plan.final,plan.conditional&&projection.length&&plan.final].filter(date=>date&&date>=today).sort()[0];
  const eligibleNext=[...firstDue,...finalDue].sort()[0];
  const next=plannedNext||eligibleNext;
  const positive=batch.rows.filter(a=>rating(a)==='Positive'||rating(a)==='Closed').length;
  const replied=batch.rows.filter(a=>a.replies?.some(r=>!r.auto)).length;
  const delivery=batch.rows.filter(a=>a.deliveryEvents?.some(n=>n.recipient===a.email?.toLowerCase())).length;
  const windows=new Set(batch.rows.map(a=>sequenceSchedule(a)?.window||''));
  const nextWindow=windows.size===1?[...windows][0]:'';
  const firstText=!plan.first&&firstDue.length?'Eligible '+range(firstDue):'';
  const finalText=plan.final?'':finalDue.length?'Eligible '+range(finalDue):projection.length?'Projected '+range(projection):'';
  const nextStatus=plannedNext?'Planned follow-up':next&&next<today?'Eligible since':nextWindow||'Earliest eligible';
  return '<tr><td><a class="run-date" href="'+batchLink(batch.id,region)+'">'+escape(batchDate(batch.date))+'</a><small>'+escape(batch.campaign)+' · '+escape(regions[batch.region])+'</small></td><td>'+batch.rows.length+'</td><td>'+replied+'</td><td>'+positive+'</td><td>'+delivery+'</td><td>'+first+' sent'+(firstText?'<small>'+escape(firstText)+'</small>':'')+plannedBatchLabel(plan.first)+'</td><td>'+final+' sent'+(finalText?'<small>'+escape(finalText)+'</small>':'')+plannedBatchLabel(plan.final,plan.conditional)+'</td><td>'+(next?escape(batchDate(next))+'<small>'+escape(nextStatus)+'</small>':'—')+'</td></tr>';
}
function batchDetails(batch,region){
  const plan=plannedBatchFollowUps(batch);
  const rows=batch.rows.map(a=>{
    const steps=batchSteps(a);
    return '<tr><td><button data-lead="'+data.agencies.indexOf(a)+'">'+escape(a.company)+'</button><small>'+escape(a.name||a.email||'')+'</small></td><td>'+escape(batchDate(lastStepDate(a,initialEmail)))+'<small>Confirmed in Gmail</small></td><td>'+escape(stepLabel(steps.first,steps.firstDue))+'</td><td>'+escape(stepLabel(steps.final,steps.finalDue,steps.projectedFinal))+'</td><td>'+pill(stage(a))+(deliveryNotices(a).length?'<small>'+escape([...new Set(deliveryNotices(a).map(n=>n.kind))].join(', '))+'</small>':'')+'</td><td>'+(a.thread?'<a target="_blank" rel="noopener" href="'+gmail(a.thread)+'">Gmail</a>':'—')+'</td></tr>';
  }).join('');
  return '<div class="campaign-page">'+heading('Batch · '+escape(batchDate(batch.date)),escape(batch.campaign)+' · '+escape(regions[batch.region]))+
  '<div class="toolbar"><a href="'+batchLink('',region)+'">Back to campaigns</a><a class="button" href="#sequences?region='+encodeURIComponent(batch.region)+'">View sequence</a></div>'+
  (plan.first||plan.final?panel('Planned follow-ups',(plan.first?'<p>Email 2'+plannedBatchLabel(plan.first)+'</p>':'')+(plan.final?'<p>Email 3'+plannedBatchLabel(plan.final,plan.conditional)+'</p>':'')):'')+
  '<section class="panel"><div class="panelhead"><h2>'+batch.rows.length+' confirmed initial sends</h2><small>Dates in WAT</small></div><div class="scroll"><table><thead><tr><th>Company and contact</th><th>Initial email</th><th>First follow-up</th><th>Final follow-up</th><th>Outcome</th><th>Thread</th></tr></thead><tbody>'+rows+'</tbody></table></div></section></div>';
}
function campaigns(){
  const params=new URLSearchParams(location.hash.split('?')[1]||'');
  if(params.has('step')) return sequences();
  const region=Object.hasOwn(regions,params.get('region'))?params.get('region'):'all';
  const batches=batchGroups().filter(b=>region==='all'||b.region===region);
  const selected=batches.find(b=>b.id===params.get('batch'));
  if(selected) return batchDetails(selected,region);
  const filters=Object.entries(regions).map(([r,label])=>'<a href="'+batchLink('',r)+'"'+(r===region?' aria-current="page"':'')+'>'+escape(label)+'</a>').join('');
  const body=batches.map(b=>batchListRow(b,region)).join('');
  return '<div class="campaign-page">'+heading('Campaigns','Track each send batch, its replies, and its follow-up dates.')+'<div class="campaign-regions" role="navigation" aria-label="Campaign region">'+filters+'</div>'+
  '<section class="panel"><div class="panelhead"><div><h2>Send batches</h2><small>'+batches.length+' batches · WAT</small></div><a class="button" href="#sequences?region='+(region==='all'?'US':encodeURIComponent(region))+'">View sequences</a></div>'+
  '<div class="scroll"><table><thead><tr><th>Batch date</th><th>Initial sends</th><th>Human replies</th><th>Positive replies</th><th>Delivery issues</th><th>First follow-up</th><th>Final follow-up</th><th>Next follow-up</th></tr></thead><tbody>'+(body||'<tr><td colspan="8">No confirmed send batches in this region.</td></tr>')+'</tbody></table></div><div class="sequence-note">Batch totals exclude days with fewer than 25 recipients of the same email. Positive replies include closed engagements. Eligibility dates do not reserve a sending slot.</div></section></div>';
}
let sequenceCopies;
function onSequences(){
  return location.hash.split('?')[0]==='#sequences';
}
async function loadSequenceCopies(){
  try{
    const response=await fetch(workspaceApi('/api/sequence-copy'),{cache:'no-store'});
    if(!response.ok)throw Error();
    sequenceCopies=await response.json();
  }catch{
    sequenceCopies={error:true};
  }
  if(onSequences()&&!document.querySelector('#sequence-editor')?.open)render();
}
function sequenceMarkup(body){
  const link=(label,url)=>'<a href="'+escape(url)+'" target="_blank" rel="noopener noreferrer">'+escape(label)+'</a>';
  return body.split(/(LinkedIn · Website|https:\/\/[^\s<>"']+)/g).map((part,index)=>{
    if(index%2===0)return escape(part);

    const url=part.replace(/[.,!?;:)]+$/,'');
    return link(url,url)+escape(part.slice(url.length));
  }).join('');
}
function sequenceEditor(step,subject,body){
  if(!sequenceCopies)return '<p class="sequence-note">Loading editor…</p>';
  if(sequenceCopies.error)return '<p class="sequence-note">Editor unavailable. <button type="button" class="button" id="reload-sequence">Try again</button></p>';
  return '<details class="sequence-note" id="sequence-editor"><summary>Edit email</summary><div class="sequence-edit">'+
    (step==='initial'?'<label for="edit-subject">Subject</label><input id="edit-subject" maxlength="250" value="'+escape(subject)+'">':'')+
    '<label for="edit-body">Email body</label><textarea id="edit-body" rows="14" maxlength="12000">'+escape(body)+'</textarea>'+
    '<small>Personalize with {name} and {company}.</small>'+
    '<div class="controls"><button type="button" class="button" id="preview-sequence">Preview</button><button type="button" class="button" id="save-sequence" data-step="'+step+'">Save email</button></div>'+
    '<small id="sequence-save-status" role="status"></small><pre class="sequence-copy" id="sequence-preview" hidden></pre></div></details>';
}
async function saveSequence(button){
  const editor=document.querySelector('#sequence-editor');
  const status=editor.querySelector('#sequence-save-status');
  const step=button.dataset.step;
  const subject=editor.querySelector('#edit-subject')?.value??'';
  const body=editor.querySelector('#edit-body').value;
  const controls=editor.querySelectorAll('button');
  for(const control of controls)control.disabled=true;
  status.textContent='Saving…';
  try{
    const response=await fetch(workspaceApi('/api/sequence-copy'),{method:'PUT',headers:{'content-type':'application/json'},body:JSON.stringify({step,subject,body})});
    const value=await response.json();
    if(!response.ok){status.textContent=value.error||'Could not save copy.';return;}
    sequenceCopies.approved[step]=value;
    if(editor.isConnected){
      document.querySelector('#sequence-text').innerHTML=sequenceMarkup(value.body);
      if(step==='initial')document.querySelector('#sequence-subject-text').textContent=value.subject;
    }
    status.textContent='Saved to this dashboard.';
  }catch{
    status.textContent='Could not save copy.';
  }finally{
    for(const control of controls)control.disabled=false;
  }
}
function sequences(){
  const copy=data.sequenceCopy??campaignCopy;
  const params=new URLSearchParams(location.hash.split('?')[1]||'');
  const region=Object.hasOwn(regions,params.get('region'))&&params.get('region')!=='all'?params.get('region'):'US';
  const step=Object.hasOwn(copy.steps,params.get('step'))?params.get('step'):'initial';
  const isUS=region==='US';
  const editable=true;
  const visible=Object.entries(copy.steps);
  const selected=copy.steps[step];
  const cohort=data.agencies.filter(a=>a.region===region);
  const reached=cohort.filter(a=>a.events.length>0).length;
  const href=(r,s)=>'#sequences?region='+encodeURIComponent(r)+'&amp;step='+encodeURIComponent(s);
  const tabs=(productWorkspace?[['US','US'],['UK','UK'],['Europe','Europe'],['Canada','Canada']]:[['US','US'],['UK','UK'],['Europe','Europe']]).map(([r,label])=>'<a href="'+href(r,step)+'"'+(r===region?' aria-current="page"':'')+'>'+label+'</a>').join('');
  const nav=visible.map(([id,item],index)=>'<a class="sequence-step" href="'+href(region,id)+'"'+(step===id?' aria-current="step"':'')+'><span class="step-number">'+(index+1)+'</span><span><strong>'+item.label+'</strong><small>'+item.when+'</small></span></a>').join('');
  const approved=editable?sequenceCopies?.approved?.[step]:null;
  const subject=step==='initial'?(approved?.subject??copy.subject):'Reply in the original Gmail thread';
  const body=approved?.body??selected.body;
  const legacy='';
  const caption='Shared across regions · Dashboard edits do not enable Gmail sending.';
  return '<div class="campaign-page">'+heading('Sequences',productWorkspace?'Product Marketing outreach':'GTM outreach')+
    '<div class="campaign-regions" role="navigation" aria-label="Campaign region">'+tabs+'</div>'+
    '<div class="campaign-context"><div><h2>'+escape(regions[region])+'</h2><p class="muted">'+escape(caption)+'</p></div><small>'+reached+' of '+cohort.length+(productWorkspace?' lead records reached':' agencies contacted')+'</small></div>'+
    '<div class="campaign-layout"><div class="sequence-nav" role="navigation" aria-label="Email sequence">'+nav+'</div>'+
    '<section class="sequence-reader" aria-labelledby="sequence-heading"><div class="panelhead"><div><h2 id="sequence-heading">'+selected.label+'</h2><small>'+selected.attachment+'</small></div><div class="controls"><button type="button" class="button" id="copy-script">Copy email</button><span class="sequence-clipboard" id="copy-status" role="status"></span></div></div>'+
    '<div class="sequence-subject"><strong>Subject</strong> · '+'<span id="sequence-subject-text">'+escape(subject)+'</span></div><pre id="sequence-text" class="sequence-copy">'+sequenceMarkup(body)+'</pre>'+(editable?sequenceEditor(step,subject,body):'')+(selected.evidence?'<p class="sequence-note"><a target="_blank" rel="noopener" href="'+gmail(selected.evidence)+'">Open example in Gmail</a></p>':'')+legacy+'</section></div></div>';
}
const portfolioNames={visit:'Engaged visit',project:'Project opened',contact:'Contact opened'};
let portfolioData,portfolioLoad;
async function fetchPortfolio(){
  if(!portfolioLoad)portfolioLoad=fetch(workspaceApi('/api/portfolio'),{cache:'no-store'}).then(response=>{
    if(!response.ok)throw Error('Unavailable');
    return response.json();
  }).finally(()=>{portfolioLoad=undefined;});
  return portfolioLoad;
}
function portfolio(){
  const intro=heading('Portfolio','Portfolio activity from tagged outreach links.');
  if(!portfolioData)return intro+panel('Lead activity','<p role="status">Loading portfolio activity…</p>');
  if(portfolioData.error)return intro+panel('Lead activity','<p>Portfolio activity could not be loaded.</p>');
  if(!portfolioData.configured)return intro+panel('Lead activity','<p>Portfolio attribution is not configured.</p>');
  const records=portfolioData.records.filter(row=>state.region==='all'||row.region===state.region);
  const body=records.map(row=>'<tr><td>'+escape(row.company)+'</td><td>'+escape(row.name||row.email)+'</td><td>Email '+row.step+'</td><td>'+escape(portfolioNames[row.kind])+'</td><td>'+row.count+'</td><td>'+escape(day(row.lastSeen))+'</td></tr>').join('');
  return intro+'<div class="toolbar">'+regionFilter()+'</div><section class="panel"><div class="panelhead"><h2>Lead activity</h2></div><div class="scroll"><table><thead><tr><th>Company</th><th>Contact</th><th>Sequence step</th><th>Activity</th><th>Sessions</th><th>Last activity</th></tr></thead><tbody>'+(body||'<tr><td colspan="6">No attributed activity in this view.</td></tr>')+'</tbody></table></div><div class="sequence-note">Visits count after interaction with the page. Forwarded links can be attributed to the original recipient.</div></section>';
}
let sourceStatus=null;
let sourceStatusPending=false;
const settingsTime=new Intl.DateTimeFormat('en-GB',{timeZone:'Africa/Lagos',dateStyle:'medium',timeStyle:'short'});
const displaySourceTime=value=>value?.length===10?batchDate(value):value?settingsTime.format(new Date(value))+' WAT':'—';
const connection=(title,status,description,detail,link='')=>'<div class="connection-row"><div><h3>'+title+'</h3><p class="muted">'+description+'</p></div><div><strong>'+escape(status)+'</strong><small>'+escape(detail)+'</small></div>'+(link||'<span></span>')+'</div>';
function settings(){
  return heading('Settings')+welcome()+panel('Connections','<p>Gmail events · '+(sourceStatus?.lastSend?'Last send '+escape(sourceStatus.lastSend):'No confirmed sends')+'</p><p>Portfolio tracking · '+(sourceStatus?.portfolioConfigured?'Configured':'Off')+'</p><p>Display time zone · Africa/Lagos</p><p>Dashboard updates every 20 seconds. Sending is managed separately.</p>')
}

async function checkConnections(){
  if(sourceStatusPending)return;
  sourceStatusPending=true;
  render();
  try{
    const response=await fetch('/api/source-status',{cache:'no-store'});
    if(!response.ok)throw Error();
    sourceStatus={...await response.json(),checkedAt:new Date().toISOString()};
  }catch{sourceStatus={...sourceStatus,error:true};}
  finally{
    sourceStatusPending=false;
  if(location.hash.split('?')[0]==='#settings')render();
  }
}
function leadDetail(a){
  const target=document.querySelector('#details');
  const secondHistory=(a.secondEvents??[]).map(e=>({...e,label:e.label+' · Second contact'}));
  const history=[...a.events,...(a.conversationEvents??[]),...secondHistory,...(a.secondReplies??[]).map(r=>({...r,label:(r.auto?'Auto-reply':'Human reply')+' · Second contact'})),...(a.replies??[]).map(r=>({...r,label:r.auto?'Auto-reply':'Human reply'}))].sort((x,y)=>Date.parse(y.time)-Date.parse(x.time));
  if(a.closedEvidence) history.unshift({...a.closedEvidence,time:a.closedAt});
  target.innerHTML='<h2>'+escape(a.company)+'</h2><p class="muted">'+escape(a.country)+'</p><h3>First contact</h3><p>'+escape(a.name||'—')+' · '+escape(a.email||'—')+'</p><h3>Second listed contact</h3><p>'+escape(a.second||'—')+' · '+escape(a.secondEmail||'—')+'</p><h3>Outcome</h3><div class="controls"><select id="outcome" aria-label="Outcome">'+options({'':'Unclassified',Positive:'Positive',Negative:'Negative',Closed:'Closed','Needs review':'Needs review'},rating(a))+'</select><button class="button" id="save-outcome">Save outcome</button><span role="status" id="outcome-status"></span></div><h3>Campaign timeline</h3>'+ (history.map(e=>'<div class="row"><a href="'+gmail(e.id)+'" target="_blank" rel="noopener">'+escape(e.label)+'</a><small>'+escape(day(e.time))+' WAT</small>'+(e.summary?'<p>'+escape(e.summary)+'</p>':'')+'</div>').join('')||'<p class="muted">No confirmed campaign activity.</p>')+(a.thread?'<p><a href="'+gmail(a.thread)+'" target="_blank" rel="noopener">Open original Gmail thread</a></p>':'');
  const next=nextFollowUp(a);
  if(a.deliveryEvents?.length)target.insertAdjacentHTML('beforeend','<h3>Delivery notices</h3>'+a.deliveryEvents.map(n=>'<div class="row"><a href="'+gmail(n.id)+'" target="_blank" rel="noopener">'+escape(n.kind)+'</a><small>'+escape(day(n.occurred_at))+' WAT · '+escape(n.diagnostic)+'</small></div>').join(''));
  if(a.secondThread)target.insertAdjacentHTML('beforeend','<p><a href="'+gmail(a.secondThread)+'" target="_blank" rel="noopener">Open second contact’s Gmail thread</a></p>');
  if(next) target.insertAdjacentHTML('beforeend','<h3>Next follow-up</h3><p>'+escape(next.label)+' · '+escape(followUpTiming(next))+'</p>');
  target.insertAdjacentHTML('beforeend','<h3>Portfolio activity</h3><div id="lead-portfolio">Loading…</div>');
  const leadPortfolio=target.querySelector('#lead-portfolio');
  fetchPortfolio().then(report=>{
    const emails=[a.email,a.secondEmail].filter(Boolean).map(s=>s.trim().toLowerCase());
    const rows=report.records.filter(r=>emails.includes(r.email));
    leadPortfolio.innerHTML=rows.length?rows.map(r=>'<p>'+escape(r.name||r.email)+' · Email '+r.step+' · '+escape(portfolioNames[r.kind])+' · '+r.count+'</p>').join(''):'<p>No attributed portfolio activity.</p>';
  }).catch(()=>{leadPortfolio.textContent='Portfolio activity is unavailable.';});
  document.querySelector('#save-outcome').onclick=async()=>{
    const select=document.querySelector('#outcome'), status=document.querySelector('#outcome-status');
    status.textContent='Saving…';
    try {
      const response=await fetch('/api/outcome',{method:'PUT',headers:{'content-type':'application/json'},body:JSON.stringify({lead:key(a),outcome:select.value})});
      if(!response.ok) throw Error();
      data.outcomes[key(a)]=select.value; status.textContent='Saved'; render();
    }catch{status.textContent='Could not save outcome.';}
  };
  dialog.showModal();
}
function render(){
  const [path]=location.hash.slice(1).split('?');
  const page=Object.hasOwn(names,path)?path:'overview';
  document.querySelector('#breadcrumb').textContent=names[page];
  const sheetLink=document.querySelector('#workspace-sheet');
  if(sheetLink&&data.sheetUrl)sheetLink.href=data.sheetUrl;
  for(const a of document.querySelectorAll('nav a')) a.toggleAttribute('aria-current',a.hash==='#'+page),a.hash==='#'+page&&a.setAttribute('aria-current','page');
  screen.innerHTML=({overview,campaigns,sequences,leads:()=>leadTable(false),inbox:()=>leadTable(true),portfolio,analytics,settings})[page]();
  if(page==='leads'||page==='settings'||page==='overview') bindSetup();
  for(const [id,field] of [['region','region'],['range','days'],['status','status']]){
    const input=document.querySelector('#'+id); if(input) input.onchange=()=>{state[field]=input.value;state.page=0;if(page==='analytics'){analyticsState.batch='recent';if(field==='region')analyticsState.country='all';}render();};
  }
  for(const field of ['campaign','country','batch']){
    const input=document.querySelector('#analytics-'+field);
    if(input)input.onchange=()=>{analyticsState[field]=input.value;if(field!=='batch')analyticsState.batch='recent';if(field==='campaign')analyticsState.country='all';render();};
  }
  const query=document.querySelector('#query');
  if(query) query.oninput=()=>{const end=query.selectionStart;state.query=query.value;state.page=0;render();const next=document.querySelector('#query');next.focus();next.setSelectionRange(end,end);};
}
screen.addEventListener('click',e=>{
  const button=e.target.closest('[data-lead],[data-page],[data-region],[data-analytics-drill],#reload,#copy-script,#check-connections,#reload-sequence,#preview-sequence,#save-sequence'); if(!button)return;
  if(button.dataset.analyticsDrill!==undefined)return showAnalyticsDrill(Number(button.dataset.analyticsDrill));
  if(button.id==='check-connections')return checkConnections();
  if(button.id==='reload-sequence')return loadSequenceCopies();
  if(button.id==='save-sequence')return saveSequence(button);
  if(button.id==='preview-sequence'){
    const preview=document.querySelector('#sequence-preview');
    const subject=document.querySelector('#edit-subject')?.value;
    const body=document.querySelector('#edit-body').value;
    const renderSample=value=>value.replaceAll('{name}',data.agencies[0]?.name||'{name}').replaceAll('{company}',data.agencies[0]?.company||'{company}');
    preview.innerHTML=(subject?escape(renderSample(subject))+'\n\n':'')+sequenceMarkup(renderSample(body));
    preview.hidden=false;
    return;
  }
  if(button.id==='copy-script') {
    const status=document.querySelector('#copy-status');
    const copy=document.querySelector('#sequence-text').textContent;
    if (!navigator.clipboard) {status.textContent='Select and copy the email text.'; return;}
    navigator.clipboard.writeText(copy).then(()=>status.textContent='Copied').catch(()=>status.textContent='Select and copy the email text.');
    return;
  }
  if(button.id==='reload') return load();
  if(button.dataset.lead!==undefined) return leadDetail(data.agencies[Number(button.dataset.lead)]);
  if(button.dataset.region){state.region=button.dataset.region;if(location.hash==='#leads')render();return;}
  state.page+=Number(button.dataset.page);render();
});
function route(){
  const params=new URLSearchParams(location.hash.split('?')[1]||'');
  const status=params.get('status');
  state.status=status==='Other replies'?'Replied':status||'All stages';state.query='';state.page=0;render();
  if(!productWorkspace&&location.hash.split('?')[0]==='#settings')checkConnections();
  if(onSequences()&&!sequenceCopies)loadSequenceCopies();
  refreshVisiblePortfolio();
}
function refreshVisiblePortfolio(){
  const route=location.hash;
  const page=route.split('?')[0];
  if(!['#overview','#portfolio','#analytics'].includes(page)||dialog?.open||portfolioLoad)return;
  if(page==='#overview'&&!document.querySelector('#portfolio-overview'))return;
  fetchPortfolio().then(report=>{
    const changed=JSON.stringify(report)!==JSON.stringify(portfolioData);
    portfolioData=report;
    if(changed&&location.hash===route&&!dialog?.open)render();
  }).catch(()=>{
    if(portfolioData)return;
    portfolioData={error:true};
    if(location.hash===route&&!dialog?.open)render();
  });
}
let dashboardRevision='';
let loadingDashboard=false;
async function load(background=false){
  if(document.querySelector('#add-contact')?.open||loadingDashboard||background&&(document.visibilityState!=='visible'||dialog?.open||(document.activeElement?.id==='query'||document.querySelector('#sequence-editor')?.open)))return;
  loadingDashboard=true;
  try{
    const res=await fetch(workspaceApi('/api/dashboard'),{cache:'no-store'});
    if(!res.ok)throw Error();
    const raw=await res.text();
    if(background&&raw===dashboardRevision)return;
    const latest=JSON.parse(raw);
    if(background&&(dialog?.open||document.activeElement?.id==='query'||document.querySelector('#sequence-editor')?.open))return;
    data=latest;
    dashboardRevision=raw;
    if(background)render();else route();
  } catch {
    if(!background)screen.innerHTML='<p role="alert">LeadRadar couldn’t load its campaign data.</p><button class="button" id="reload">Try again</button>';
  } finally {loadingDashboard=false;}
}
window.addEventListener('hashchange',()=>{if(data)route();});load();
window.setInterval?.(()=>{
  load(true);
  if(document.visibilityState==='visible')refreshVisiblePortfolio();
},20000);

function welcome(){
 return '<section class="panel start"><div><h2>'+(data.agencies.length?'Manage your outreach':'Set up your workspace')+'</h2><p>Add a contact, then write your three emails. Nothing sends from this dashboard.</p></div><div class="controls"><button class="button primary" id="new-contact">Add lead</button><a class="button" href="#sequences">Write sequence</a></div></section>'
}
function bindSetup(){
 if(location.hash.startsWith('#leads'))screen.insertAdjacentHTML('afterbegin','<button class="button primary" id="new-contact">Add lead</button>')
 const button=document.querySelector('#new-contact')
 if(!button)return
 button.onclick=()=>{
 const modal=document.createElement('dialog')
 modal.id='add-contact'
 modal.innerHTML='<form class="sequence-edit"><h2>Add lead</h2>'+['Company','Name','Email','Country'].map(label=>'<label>'+label+'<input required maxlength="149" name="'+label.toLowerCase()+'" type="'+(label==='Email'?'email':'text')+'"></label>').join('')+'<label>Region <select name="region">'+Object.keys(regions).slice(1).map(k=>'<option>'+k+'</option>').join('')+'</select></label><p role="alert"></p><div class="controls"><button class="button primary">Save lead</button><button type="button" class="button">Cancel</button></div></form>'
 document.body.append(modal)
 modal.onclose=()=>modal.remove()
 modal.querySelector('[type=button]').onclick=()=>modal.close()
 modal.querySelector('form').onsubmit=async e=>{
 e.preventDefault()
 const body=Object.fromEntries([...new FormData(e.target)].map(([k,v])=>[k,v.trim()]))
 try{
 const res=await fetch(workspaceApi('/api/contact'),{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(body)})
 if(!res.ok)throw Error((await res.json()).error)
 modal.close()
 await load()
 location.hash='leads'
 }catch(err){modal.querySelector('[role=alert]').textContent=err.message}
 }
 modal.showModal()
 }
}
