import {eligibility,internship,facts,dateKey,deadline,safeUrl,calendarFile,feedEvent} from './student-data.js';
import {districts,jobDistricts} from './districts.js';
export function studentTools({state,jobs,trackedJob,skills,escape:e,save,update,refresh,notice}){
 const $=s=>document.querySelector(s);
 const s=()=>state().student ??= {};
 const list=k=>s()[k] ??= [];
 const unspecified='Unspecified';
 const tamilType={'Recruitment notice':'அரசு வேலைவாய்ப்பு அறிவிப்பு','Internship':'பயிற்சிப் பணி','Full-time':'முழுநேரப் பணி','Part-time':'பகுதிநேரப் பணி','Contract':'ஒப்பந்தப் பணி','Hackathon':'ஹேக்கத்தான்'};
 let month=dateKey().slice(0,7), revisions=[];
 const dl=(title,entries)=>'<h3>'+e(title)+'</h3><dl class="detail-facts">'+entries.map(([k,v])=>'<div><dt>'+e(k)+'</dt><dd>'+e(v || unspecified)+'</dd></div>').join('')+'</dl>';
 const btn=(action,label,id='')=>'<button type="button" class="button quiet" data-st="'+action+'" data-key="'+e(id)+'">'+e(label)+'</button>';
 const link=(url,label)=>safeUrl(url)?'<a class="text-button" href="'+e(safeUrl(url))+'" target="_blank" rel="noopener noreferrer">'+e(label)+'</a>':'';
 const options=values=>values.map(v=>'<option>'+e(v)+'</option>').join('');
 function download(text,name,type){const url=URL.createObjectURL(new Blob([text],{type}));const a=document.createElement('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}
 const field=(label,name,type='text',required=true)=>'<label>'+label+' <input name="'+name+'" type="'+type+'" '+(required?'required':'')+'></label>';
 const follows=(kind,value)=>list('follows').some(f=>f.kind===kind && f.value===value);
 function details(job){
   const evidence=list('projects').filter(p=>job.tags.includes(p.skill));
   const required=facts(job);
   const rows=Object.entries(eligibility).map(([k,name])=>[name,required[k]?.quote]);
   const comparison=list('compare').some(j=>j.id===job.id);
   return '<section class="student-detail">'+dl('Eligibility in the listing',rows)+
    (job.type==='Internship'?dl('Internship terms',Object.entries(internship).map(([k,name])=>[name,required[k]?.quote || (k==='stipend'?job.salary:'')]))+btn('compare',comparison?'Remove from comparison':'Compare internship',job.id):'')+
    (job.source==='live'?btn('followjob',follows('Role',job.id)?'Unfollow role':'Follow role',job.id):'')+
    (job.deadline && deadline(job)?btn('ics','Calendar reminder',job.id):'')+
    (s().tamil?'<div lang="ta"><h3>வாய்ப்பு விவரம்</h3><p>'+e(tamilType[job.type] || 'வேலைவாய்ப்பு')+' · பணி: '+e(job.title)+' · நிறுவனம்: '+e(job.company)+' · இடம்: '+e(job.location)+' · விண்ணப்பிக்க கடைசி நாள்: '+e(job.deadline || 'குறிப்பிடப்படவில்லை')+'</p></div>':'')+
    (evidence.length?'<h3>Your project evidence</h3>'+evidence.map(p=>'<p>'+link(p.url,p.name)+' · '+e(p.skill)+'</p>').join(''):'')+'</section>';
 }
 function compare(){
   const rows=list('compare').map(j=>trackedJob(j.id)||j);
   if(!rows.length)return '<p>Open an internship and select Compare internship.</p>';
   const columns=[['Source',j=>j.source],['Location',j=>j.location],...Object.entries(internship).map(([k,label])=>[label,j=>facts(j)[k]?.quote || (k==='stipend'?j.salary:'')])];
   return '<div class="comparison"><table><thead><tr><th>Terms</th>'+rows.map(j=>'<th>'+e(j.title)+'<br>'+e(j.company)+btn('compare','Remove',j.id)+'</th>').join('')+'</tr></thead><tbody>'+
    columns.map(([label,value])=>'<tr><th>'+e(label)+'</th>'+rows.map(j=>'<td>'+e(value(j)||unspecified)+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>';
 }
 function events(){return [...jobs().map(j=>j.hiringEvent || feedEvent(j)).filter(Boolean),...list('events')];}
 function calendar(){
   const visible=events().filter(ev=>!ev.date || ev.date.startsWith(month)).sort((a,b)=>(a.date||'z').localeCompare(b.date||'z'));
   return '<p><a href="https://www.ncs.gov.in/job-fair-list" target="_blank" rel="noopener noreferrer">National Career Service job fairs</a></p><label>Month <input type="month" id="drive-month" value="'+e(month)+'"></label>'+ (visible.map(ev=>'<article><b>'+e(ev.date || 'Date unannounced')+' · '+e(ev.label || 'Event date')+'</b><p>'+e(ev.title)+' · '+e(ev.kind)+'</p><p>Venue: '+e(ev.venue||unspecified)+' · Eligibility: '+e(ev.who||unspecified)+'</p>'+link(ev.url,'Registration / official details')+(ev.date?btn('eventics','Add to calendar',ev.id):'')+(ev.personal?btn('removeevent','Remove',ev.id):'')+'</article>').join('')||'<p>No dated drives found for this month.</p>')+
    '<details><summary>Add an event from an official announcement</summary><form data-stform="event">'+field('Event','title')+'<label>Type <select name="kind">'+options(['Graduate drive','Campus drive','Off-campus drive','Pooled campus','Walk-in','Apprenticeship'])+'</select></label>'+field('Event date','date','date')+field('Venue','venue')+field('Who can attend','who')+field('Official registration URL','url','url')+'<button>Add to my calendar</button></form></details>';
 }
 function comparisonChecklist(){
   const saved=Object.values(state().saved);
   if(!saved.length)return '<p>Save an opening to create its application checklist.</p>';
   return saved.map(j=>'<details><summary>'+e(j.title)+' · '+e(j.company)+'</summary><p>Application deadline: '+e((trackedJob(j.id)||j).deadline||unspecified)+'</p>'+btn('requirements','Add requirements from listing',j.id)+tasks(j.id,'Checklist')+
     '<form data-stform="task" data-key="'+e(j.id)+'"><label>Item type <select name="kind">'+options(['Document','Portfolio link','Assessment','Deadline'])+'</select></label>'+field('Item or requirement','name')+field('Post name (optional)','post','text',false)+field('Due date (optional)','date','date',false)+'<button>Add item</button></form></details>').join('');
 }
 function tasks(id,group){return list('tasks').filter(t=>t.job===id && t.group===group).map(t=>'<p><label><input type="checkbox" data-complete="'+e(t.id)+'" '+(t.done?'checked':'')+'> '+e([t.kind,t.post,t.name,t.date].filter(Boolean).join(' · '))+'</label> '+btn('removetask','Remove',t.id)+'</p>').join('');}
 function tracker(){
  return Object.values(state().tracker).map(r=>{
   const history=r.history||[], since=history.at(-1)?.at || (r.status==='Planning'?r.added:null);
   return '<details><summary>'+e(r.job.title)+' · '+e(r.status)+'</summary><p>'+ (since?Math.floor((Date.now()-since)/86400000)+' days in current stage':'Current stage start unrecorded')+'</p>'+
    history.map((h,i)=>'<p>'+e(h.from)+' → '+e(h.to)+' · '+dateKey(h.at)+(i || h.from==='Planning'?' · '+Math.floor((h.at-(i?history[i-1].at:r.added))/86400000)+' days in prior stage':'')+'</p>').join('')+
    tasks(r.job.id,'Tracker')+'<form data-stform="reminder" data-key="'+e(r.job.id)+'"><label>Activity <select name="kind">'+options(['Interview','Assessment','Follow-up'])+'</select></label>'+field('Description','name')+field('Date','date','date')+'<button>Schedule</button></form></details>';
  }).join('') || '<p>Add a role to your tracker to schedule an activity.</p>';
 }
 function due(){
  const start=dateKey(),end=dateKey(Date.now()+6*86400000);
  const items=list('tasks').filter(t=>!t.done && t.date && t.date<=end && (state().saved[t.job]||state().tracker[t.job])).map(t=>({date:t.date,title:(trackedJob(t.job)?.title || '')+' · '+t.name}));
  for(const saved of Object.values(state().saved)){const job=trackedJob(saved.id)||saved,d=deadline(job);if(d && d>=start && d<=end)items.push({date:d,title:job.title+' · Application closes'});}
  return items.sort((a,b)=>a.date.localeCompare(b.date)).map(t=>'<p>'+e(t.date)+' · '+e(t.title)+(t.date<start?' · Overdue':'')+'</p>').join('') || '<p>No outstanding items due in the next seven days.</p>';
 }
 function alertList(){
  const subscriptions=list('follows');
  function matches(j,f){return f.kind==='Role'?j.id===f.value:f.kind==='District'?(j.districts||jobDistricts(j)).includes(f.value):(j.title+' '+(j.reference||'')).toLowerCase().includes(f.value.toLowerCase());}
  const items=revisions.filter(r=>subscriptions.some(f=>r.at>=f.since && matches(r,f))).map(r=>({title:r.title,text:r.message,date:dateKey(r.at),url:r.url}));
  for(const job of jobs()){
    const followers=subscriptions.filter(f=>matches(job,f));if(!followers.length)continue;
    if(job.expires>Date.now() && job.expires-Date.now()<=7*86400000)items.push({title:job.title,text:'Application closing',date:deadline(job),url:job.url});
    if(job.firstSeen && followers.some(f=>job.firstSeen>=f.since))items.push({title:job.title,text:'New matching opening',date:dateKey(job.firstSeen),url:job.url});
  }
  return items.sort((a,b)=>b.date.localeCompare(a.date)).map(t=>'<p>'+e(t.date)+' · '+e(t.text)+' · '+(link(t.url,t.title)||e(t.title))+'</p>').join('') || '<p>No new changes or approaching deadlines for your follows.</p>';
 }
 const section=(title,body)=>'<section><h2>'+title+'</h2>'+body+'</section>';
 function render(force=false){
   const agenda=due();
   if($('#student-due').innerHTML!==agenda){$('#student-due').innerHTML=agenda;$('#student-due').parentElement.open=!agenda.includes('No outstanding items');}
   $('#student-alerts').innerHTML=alertList();
   document.body.classList.toggle('compact-list',!!s().compact);
   if(location.hash!=='#students' || (!force && document.activeElement?.closest('#student-panels form')))return;
   $('#student-panels').innerHTML=section('Browse preferences','<label><input data-pref="tamil" type="checkbox" '+(s().tamil?'checked':'')+'> Tamil notice summaries / தமிழ்</label> <label><input data-pref="compact" type="checkbox" '+(s().compact?'checked':'')+'> Low-data listing view</label> '+btn('offline','Download saved deadlines for offline use'))+
    section('Following',list('follows').map(f=>'<p>'+e(f.kind)+' · '+e(f.label)+' '+btn('unfollow','Remove',f.id)+'</p>').join('')+
    '<form data-stform="district"><label>District <select name="value">'+options(districts)+'</select></label><button>Follow district</button></form><form data-stform="exam">'+field('Exam name or notification number','value')+'<button>Follow exam</button></form>')+
    section('Internship comparison',compare())+section('Hiring calendar',calendar())+section('Application checklists',comparisonChecklist())+
    section('Project evidence',list('projects').map(p=>'<p>'+link(p.url,p.name)+' · '+e(p.skill)+' '+btn('removeproject','Remove',p.id)+'</p>').join('')+
     '<form data-stform="project">'+field('Project, repository or hackathon entry','name')+field('Evidence URL','url','url')+'<label>Demonstrated skill <select name="skill">'+options(skills)+'</select></label><button>Link project</button></form>')+
    section('Interviews, assessments and follow-ups',tracker());
 }
 function follow(kind,value,label){if(!follows(kind,value))list('follows').push({kind,value,label,since:Date.now(),id:crypto.randomUUID()});}
 function persist(){save();render(true);}
 document.addEventListener('submit',event=>{
   const form=event.target,action=form.dataset.stform;if(!action)return;
   event.preventDefault();const values=Object.fromEntries(new FormData(form));
   for(const key of Object.keys(values))values[key]=values[key].trim();
   if(Object.values(values).some(v=>v.length>2000))return notice('Please keep each field under 2,000 characters.');
   if(values.url && !safeUrl(values.url))return notice('Enter an HTTPS link.');
   if(action==='district'||action==='exam')follow(action==='exam'?'Exam':'District',values.value,values.value);
   if(action==='project')list('projects').push({...values,id:crypto.randomUUID()});
   if(action==='event'){list('events').push({...values,personal:true,id:crypto.randomUUID()});month=values.date.slice(0,7);}
   if(action==='task'||action==='reminder')list('tasks').push({...values,id:crypto.randomUUID(),job:form.dataset.key,group:action==='task'?'Checklist':'Tracker',done:false});
   persist();
 });
 document.addEventListener('change',event=>{
   const el=event.target;
   if(el.id==='drive-month'){month=el.value || dateKey().slice(0,7);render();}
   if(el.dataset.pref){s()[el.dataset.pref]=el.checked;persist();if(el.dataset.pref==='compact')refresh();}
   if(el.dataset.complete){const task=list('tasks').find(t=>t.id===el.dataset.complete);if(task)task.done=el.checked;persist();}
 });
 document.addEventListener('click',async event=>{
   const el=event.target.closest('[data-st]');if(!el)return;
   const key=el.dataset.key,action=el.dataset.st,job=trackedJob(key);
   if(action==='requirements' && job){
     let full=job;
     if(job.source==='live' && job.description===undefined){
       try{const result=await fetch('/api/job?id='+encodeURIComponent(key));if(!result.ok)throw Error();full=await result.json();}
       catch{return notice('Could not load the full requirements. Please retry.');}
     }
     const lines=[full.description,full.requirements].filter(Boolean).join('\n').split(/\n+|(?<=[.!?])\s+/);
     const checklist=list('tasks');
     let added=0;
     function add(kind,name,date=''){
       if(checklist.some(t=>t.job===key && t.name===name))return;
       checklist.push({id:crypto.randomUUID(),job:key,group:'Checklist',name,kind,date,done:false});added++;
     }
     for(const line of lines.filter(l=>/submit|upload|attach|bring|required/i.test(l))){
       if(/certificate|résumé|resume|marksheet|transcript|identity proof/i.test(line))add('Document',line);
       else if(/portfolio|github/i.test(line))add('Portfolio link',line);
       else if(/assessment|aptitude test/i.test(line))add('Assessment',line);
     }
     if(deadline(job))add('Deadline','Application deadline',deadline(job));
     notice(added?added+' checklist items added':'No additional requirements found. Add items from the official notice below.');
   }
   if(action==='offline'){
    const rows=Object.values(state().saved).map(saved=>{const j=trackedJob(saved.id)||saved;return '<li>'+e(j.title)+' · '+e(j.company)+' · '+e(j.deadline||unspecified)+'</li>';});
    const pending=list('tasks').filter(t=>!t.done && t.date && (state().saved[t.job] || state().tracker[t.job])).map(t=>'<li>'+e(t.date)+' · '+e(trackedJob(t.job)?.title || '')+' · '+e(t.name)+'</li>');
    download('<!doctype html><meta charset=utf-8><title>Saved deadlines</title><h1>Saved deadlines</h1><p>Snapshot '+dateKey()+' (IST)</p><ul>'+rows.concat(pending).join('')+'</ul>','saved-deadlines.html','text/html');return;
   }
   if(action==='ics' || action==='eventics'){const ev=action==='ics'?{title:job.title,date:deadline(job)}:events().find(v=>v.id===key);if(ev?.date)download(calendarFile(ev.title,ev.date,key),'reminder.ics','text/calendar');return;}
   if(action==='compare'){const items=list('compare');if(items.some(j=>j.id===key))s().compare=items.filter(j=>j.id!==key);else if(job)items.push(job);}
   if(action==='followjob' && job){if(follows('Role',key))s().follows=list('follows').filter(f=>!(f.kind==='Role'&&f.value===key));else follow('Role',key,job.title);}
   const collection={unfollow:'follows',removeproject:'projects',removeevent:'events',removetask:'tasks'}[action];
   if(collection)s()[collection]=list(collection).filter(item=>item.id!==key);
   persist();if(job && $('#job-dialog').open)update(job);
 });
 return {render,details,setRevisions:rows=>{revisions=rows||[];}};
}
