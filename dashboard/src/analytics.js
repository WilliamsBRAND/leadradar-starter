const analyticsState={campaign:'all',country:'all',batch:'recent'};
let analyticsDrills=[];
const campaignDefault='GTM outreach';
const analyticsSteps=['Initial outreach','First follow-up','Final follow-up'];
const qualifiesPositive=value=>value==='Positive'||value==='Closed';
function emailStage(label){
  if(thirdEmail.test(label))return 3;
  if(secondEmail.test(label))return 2;
  if(initialEmail.test(label))return 1;
  return 0;
}
const lagosDaysBetween=(from,to)=>Math.floor((Date.parse(day(to)+'T12:00:00Z')-Date.parse(day(from)+'T12:00:00Z'))/86400000);
function analyticsContacts(rows){
  return rows.flatMap(a=>{
    const people=[{email:a.email,name:a.name,events:a.events,replies:a.replies,thread:a.thread,outcome:rating(a),closedAt:a.closedAt},{email:a.secondEmail,name:a.second,events:a.secondEvents,replies:a.secondReplies,thread:a.secondThread,outcome:a.secondOutcome,closedAt:a.secondClosedAt}];
    return people.filter(p=>p.email).map(p=>{
      const events=(p.events??[]).map(e=>({...e,step:emailStage(e.label)})).filter(e=>e.step).sort((x,y)=>Date.parse(x.time)-Date.parse(y.time));
      const reply=(p.replies??[]).filter(x=>!x.auto).sort((x,y)=>Date.parse(x.time)-Date.parse(y.time))[0];
      const credited=reply?events.filter(e=>Date.parse(e.time)<=Date.parse(reply.time)).at(-1):null;
      return {...p,a,campaign:a.campaign||campaignDefault,events,reply,credited};
    });
  });
}
function uniqueRecipients(people){
  return [...new Map(people.map(p=>[p.email.trim().toLowerCase(),p])).values()];
}
function analyticsCount(people,step=0){
  const sent=uniqueRecipients(people.filter(p=>p.events.some(e=>(!step||e.step===step)&&within(e.time)&&(!step||!p.reply||Date.parse(p.reply.time)>=Date.parse(e.time)))));
  const replied=sent.filter(p=>p.credited&&within(p.credited.time)&&(!step||p.credited.step===step));
  return {sent,replied,positive:replied.filter(p=>qualifiesPositive(p.outcome)),closed:replied.filter(p=>p.outcome==='Closed'),negative:replied.filter(p=>p.outcome==='Negative')};
}
const percent=(part,total)=>total?(100*part/total).toFixed(1)+'%':'—';
function metricDrill(people,label,value=people.length){
  if(!people.length)return escape(value);
  const i=analyticsDrills.push({people,title:label})-1;
  return '<button class="text-button" type="button" data-analytics-drill="'+i+'">'+escape(value)+'</button>';
}
function analyticsTable(headers,rows,empty){
  return '<div class="scroll"><table><thead><tr>'+headers.map(h=>'<th scope="col">'+h+'</th>').join('')+'</tr></thead><tbody>'+(rows||'<tr><td colspan="'+headers.length+'">'+escape(empty)+'</td></tr>')+'</tbody></table></div>';
}
function analyticsPanel(title,body,note=''){
  return '<section class="panel analytics-panel"><div class="panelhead"><h2>'+title+'</h2>'+(note?'<small>'+note+'</small>':'')+'</div>'+body+'</section>';
}
function analyticsBars(rows){
  const max=Math.max(1,...rows.map(x=>x.count));
  return '<div class="analytics-bars">'+rows.map(({name,count,total,people,value})=>'<div class="analytics-bar-row"><span>'+escape(name)+'</span><div class="analytics-track" aria-hidden="true"><span style="width:'+Math.round(count/max*100)+'%"></span></div><span>'+(total===0?'No sends yet':metricDrill(people,name,value??count)+(total?' of '+total:''))+'</span></div>').join('')+'</div>';
}
function emailAnalytics(people){
  const steps=analyticsSteps.map((label,i)=>({label,name:'Email '+(i+1),...analyticsCount(people,i+1)}));
  const bars=analyticsBars(steps.map(x=>({name:x.name,count:x.positive.length,total:x.sent.length,people:x.positive})));
  const table=analyticsTable(['Step','Reached','Replies','Positive','Positive rate','Closed'],steps.map(s=>'<tr><td><strong>'+s.name+'</strong><small>'+s.label+'</small></td><td>'+metricDrill(s.sent,s.name+' · Reached')+'</td><td>'+metricDrill(s.replied,s.name+' · Replies')+'<small>'+percent(s.replied.length,s.sent.length)+'</small></td><td>'+metricDrill(s.positive,s.name+' · Positive')+'</td><td>'+percent(s.positive.length,s.sent.length)+'</td><td>'+metricDrill(s.closed,s.name+' · Closed')+'</td></tr>').join(''),'No matching sends.');
  return analyticsPanel('Email performance',bars+table,'New positive replies by step');
}
function countryAnalytics(people,countries){
  const results=countries.map(country=>({country,...analyticsCount(people.filter(p=>p.a.country===country))})).sort((a,b)=>Number(Boolean(b.sent.length))-Number(Boolean(a.sent.length))||(b.positive.length/(b.sent.length||1))-(a.positive.length/(a.sent.length||1))||b.sent.length-a.sent.length||a.country.localeCompare(b.country));
  const withSends=results.filter(x=>x.sent.length);
  const untested=results.filter(x=>!x.sent.length);
  const bars=withSends.length?analyticsBars(withSends.slice(0,7).map(x=>({name:x.country,count:100*x.positive.length/x.sent.length,people:x.positive,value:percent(x.positive.length,x.sent.length)}))):'<p class="panelbody muted">No outreach in this view.</p>';
  const table=analyticsTable(['Country','Reached','Positive','Positive rate','Closed'],withSends.map(x=>'<tr><td>'+escape(x.country)+'</td><td>'+metricDrill(x.sent,x.country+' · Reached')+'</td><td>'+metricDrill(x.positive,x.country+' · Positive')+'</td><td>'+percent(x.positive.length,x.sent.length)+'</td><td>'+metricDrill(x.closed,x.country+' · Closed')+'</td></tr>').join(''),'No sends to compare.');
  const limited=withSends.length===1?'<p class="panelbody muted">Only one country has sends in this view.</p>':'';
  const untestedList=untested.length?'<details class="sequence-note"><summary>'+untested.length+' countries with no outreach in this view</summary><p>'+escape(untested.map(x=>x.country).join(', '))+'</p></details>':'';
  return analyticsPanel('Country performance',bars+table+limited+untestedList,'Positive replies per 100 reached');
}
function funnelAnalytics(people){
  const x=analyticsCount(people);
  const stages=[['Reached',x.sent],['Replied',x.replied],['Positive',x.positive],['Closed',x.closed]];
  return analyticsPanel('Outreach funnel',analyticsBars(stages.map(([name,list],i)=>({name,count:list.length,people:list,value:i&&stages[i-1][1].length?list.length+' · '+percent(list.length,stages[i-1][1].length):list.length})))+'<p class="sequence-note">'+metricDrill(x.negative,'Negative replies')+' negative replies</p>','Percentages are relative to the previous stage');
}
function batchAnalytics(people){
  const currentDay=new Intl.DateTimeFormat('en-CA',{dateStyle:'short',timeZone:'Africa/Lagos'}).format(new Date());
  const groups=batchGroups().filter(b=>within(b.date)).map(b=>{
    const members=uniqueRecipients(people.filter(p=>b.rows.includes(p.a)&&p.email===p.a.email&&p.events.some(e=>e.step===1&&day(e.time)===b.date)));
    return {...b,members,age:Math.max(0,lagosDaysBetween(b.date,currentDay))};
  }).filter(b=>b.members.length);
  const chosen=analyticsState.batch==='recent'?groups.slice(0,4):groups.filter(b=>b.id===analyticsState.batch);
  const values=b=>{
    const positive=b.members.filter(p=>p.reply&&qualifiesPositive(p.outcome));
    return Array.from({length:Math.min(7,b.age)+1},(_,d)=>100*positive.filter(p=>{
      const elapsed=lagosDaysBetween(b.date,p.reply.time);
      return elapsed>=0&&elapsed<=d;
    }).length/b.members.length);
  };
  const color=['#224ec9','#187850','#9d513d','#6948ae'];
  const traces=chosen.map((b,i)=>({b,values:values(b),color:color[i]}));
  const ymax=Math.max(1,...traces.flatMap(t=>t.values));
  const lines=traces.map(t=>'<polyline fill="none" stroke="'+t.color+'" stroke-width="2.5" points="'+t.values.map((v,i)=>(45+i*78)+','+(151-v/ymax*120)).join(' ')+'"/>'+t.values.map((v,i)=>'<circle cx="'+(45+i*78)+'" cy="'+(151-v/ymax*120)+'" r="3" fill="'+t.color+'"/>').join('')).join('');
  const chart=traces.length?'<div class="panelbody"><svg class="analytics-line" viewBox="0 0 550 185" role="img" aria-label="Positive replies per 100 reached by days after the initial email"><path d="M45 24V151H525 M45 91H525" fill="none" stroke="#d6e1ef"/><text x="8" y="33">'+ymax.toFixed(1)+'%</text><text x="20" y="156">0%</text>'+lines+Array.from({length:8},(_,i)=>'<text text-anchor="middle" x="'+(45+i*78)+'" y="174">'+i+'</text>').join('')+'</svg><div class="batch-legend">'+traces.map(t=>'<span style="--trace:'+t.color+'">'+escape(batchDate(t.b.date))+'</span>').join('')+'</div></div>':'<p class="panelbody muted">No qualifying batches in this view.</p>';
  const controls='<div class="panelbody"><label for="analytics-batch">Batches shown</label> <select id="analytics-batch">'+options(Object.fromEntries([['recent','Four most recent'],...groups.map(b=>[b.id,batchDate(b.date)+' · '+b.region])]),analyticsState.batch)+'</select></div>';
  const rows=groups.map(b=>{
    const inWindow=date=>Boolean(date)&&lagosDaysBetween(b.date,date)>=0&&lagosDaysBetween(b.date,date)<=7;
    const observed=b.members.filter(p=>p.reply&&inWindow(p.reply.time));
    const positive=observed.filter(p=>qualifiesPositive(p.outcome));
    const closed=positive.filter(p=>p.outcome==='Closed'&&inWindow(p.closedAt));
    const visits=new Set((portfolioData?.records??[]).filter(x=>x.kind==='visit'&&inWindow(x.firstSeen??x.lastSeen)).map(x=>x.email));
    const engaged=b.members.filter(p=>visits.has(p.email.toLowerCase()));
    return '<tr><td><a href="'+batchLink(b.id,b.region)+'">'+escape(batchDate(b.date))+'</a></td><td>'+b.members.length+'</td><td>'+metricDrill(observed,'Batch replies')+'</td><td>'+metricDrill(positive,'Batch positive replies')+'</td><td>'+percent(positive.length,b.members.length)+'</td><td>'+metricDrill(closed,'Batch closed engagements')+'</td><td>'+(portfolioData?.configured?metricDrill(engaged,'Batch portfolio visitors'):'—')+'</td><td>'+(b.age<7?'Still collecting replies':'7-day window')+'</td></tr>';
  }).join('');
  return analyticsPanel('Batch comparison',controls+chart+analyticsTable(['Batch date','Reached','Replies','Positive','Positive rate','Closed','Portfolio visitors','Window'],rows,'No qualifying batches.'),
  'First seven days · positive replies per 100 reached');
}
function opportunitiesAnalytics(people){
  if(!portfolioData)return analyticsPanel('Engaged, no reply','<p class="panelbody">Loading portfolio activity…</p>');
  if(portfolioData.error)return analyticsPanel('Engaged, no reply','<p class="panelbody">Portfolio activity could not be loaded.</p>');
  const reached=analyticsCount(people).sent;
  const contacts=new Map(reached.map(p=>[p.email.toLowerCase(),p]));
  const activity=(portfolioData.records??[]).filter(r=>within(r.lastSeen)&&contacts.has(r.email));
  const rollup={};
  for(const e of activity){
    const key=e.step+'|'+e.kind;
    (rollup[key]??=new Set()).add(e.email);
  }
  const engagement=analyticsTable(['Email','Engaged visits','Project opens','Contact clicks'],analyticsSteps.map((_,i)=>'<tr><td>Email '+(i+1)+'</td>'+['visit','project','contact'].map(k=>'<td>'+(rollup[i+1+'|'+k]?.size??0)+'</td>').join('')+'</tr>').join(''),'No tracking data.');
  const leads=new Map();
  for(const a of activity){
    const p=contacts.get(a.email);
    if(p.reply)continue;
    if(!leads.has(a.email)||Date.parse(a.lastSeen)>Date.parse(leads.get(a.email).lastSeen))leads.set(a.email,{...a,p});
  }
  const rows=[...leads.values()].map(x=>'<tr><td><button data-lead="'+data.agencies.indexOf(x.p.a)+'">'+escape(x.company)+'</button><small>'+escape(x.name||x.email)+'</small></td><td>'+escape(x.p.a.country)+'</td><td>Email '+x.step+'</td><td>'+escape(portfolioNames[x.kind])+'<small>'+escape(day(x.lastSeen))+'</small></td><td>'+(x.p.thread?'<a href="'+gmail(x.p.thread)+'" target="_blank" rel="noopener">Gmail</a>':'—')+'</td></tr>').join('');
  return analyticsPanel('Portfolio engagement',engagement,'Unique contacts with tracked activity')+
    analyticsPanel('Engaged, no reply',analyticsTable(['Company and contact','Country','Email','Latest activity','Thread'],rows,'No tracked leads without a reply in this view.'));
}
function deliveryAnalytics(rows){
  const events=rows.flatMap(a=>(a.deliveryEvents??[]).filter(n=>within(n.occurred_at)).map(n=>({...n,a}))).sort((a,b)=>b.occurred_at.localeCompare(a.occurred_at));
  const totals=['Bounce','Delay','Blocked'].map(kind=>kind+': '+new Set(events.filter(e=>e.kind===kind).map(e=>e.recipient)).size).join(' · ');
  const body=events.map(e=>'<tr><td><button data-lead="'+data.agencies.indexOf(e.a)+'">'+escape(e.a.company)+'</button><small>'+escape(e.recipient)+'</small></td><td>'+escape(e.kind)+'</td><td>'+escape(day(e.occurred_at))+'</td><td>'+escape(e.diagnostic)+'</td><td><a href="'+gmail(e.id)+'" target="_blank" rel="noopener">Gmail notice</a></td></tr>').join('');
  return analyticsPanel('Delivery issues',analyticsTable(['Company and recipient','Issue','Date','Gmail diagnosis','Evidence'],body,'No matched delivery notices in this view.')+'<p class="sequence-note">Based on notices received by Gmail. Gmail Sent confirms sending. Inbox placement is not available.</p>',totals);
}
function analytics(){
  analyticsDrills=[];
  const regionRows=regionList();
  const available=[...new Set(regionRows.map(a=>a.campaign||campaignDefault))].sort();
  const countryOptions=[...new Set(regionRows.filter(a=>analyticsState.campaign==='all'||(a.campaign||campaignDefault)===analyticsState.campaign).map(a=>a.country).filter(Boolean))].sort();
  const rows=regionRows.filter(a=>(analyticsState.country==='all'||a.country===analyticsState.country)&&(analyticsState.campaign==='all'||(a.campaign||campaignDefault)===analyticsState.campaign));
  const people=analyticsContacts(rows);
  return heading('Analytics','Compare sequence steps, markets, and send batches.')+
    '<div class="toolbar">'+regionFilter()+dateFilter()+'<select id="analytics-campaign" aria-label="Campaign">'+options(Object.fromEntries([['all','All campaigns'],...available.map(s=>[s,s])]),analyticsState.campaign)+'</select><select id="analytics-country" aria-label="Country">'+options(Object.fromEntries([['all','All countries'],...countryOptions.map(s=>[s,s])]),analyticsState.country)+'</select></div>'+
    '<div class="analytics-pair">'+emailAnalytics(people)+countryAnalytics(people,[...new Set(rows.map(a=>a.country).filter(Boolean))])+'</div>'+
    funnelAnalytics(people)+batchAnalytics(people)+deliveryAnalytics(rows)+opportunitiesAnalytics(people);
}
function showAnalyticsDrill(index){
  const selected=analyticsDrills[index];
  if(!selected)return;
  const rows=selected.people.map(p=>'<tr><td>'+escape(p.a.company)+'<small>'+escape(p.name||p.email)+'</small></td><td>'+escape(p.a.country)+'</td><td>'+escape(p.outcome||(p.reply?'Replied':'Sent'))+'</td><td>'+(p.reply?.id||p.thread?'<a href="'+gmail(p.reply?.id||p.thread)+'" target="_blank" rel="noopener">Gmail</a>':'—')+'</td></tr>').join('');
  document.querySelector('#details').innerHTML='<h2>'+escape(selected.title)+'</h2><p class="muted">'+selected.people.length+' contacts in this view</p>'+analyticsTable(['Contact','Country','Outcome','Evidence'],rows,'No matching contacts.');
  dialog.showModal();
}
