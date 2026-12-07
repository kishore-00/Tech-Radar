export const eligibility={batch:'Graduation year',degree:'Degree',branch:'Branch',cgpa:'CGPA requirement',backlog:'Backlog policy',experience:'Experience required',student:'Current-student eligibility'};
export const internship={stipend:'Stipend',duration:'Duration',hours:'Weekly hours',start:'Start date',ppo:'Pre-placement offer'};
const patterns={
 cgpa:/\b(?:(?:minimum|min\.?|at least)\s+)?CGPA\s*(?:(?:of|at least|above|minimum)\s*|[:≥>=]\s*)*\d+(?:\.\d+)?(?:\s*\/\s*10)?|\b(?:minimum\s+|at least\s+)?\d+(?:\.\d+)?\+?\s*(?:or above\s*)?CGPA\b/i,
 backlog:/\b(?:no (?:active |standing |current |pending )?(?:backlogs?|arrears?)|(?:up to |maximum |at most )?\d+ (?:active )?backlogs?(?: allowed)?|(?:active )?backlogs? (?:are )?(?:not allowed|allowed|permitted))\b/i,
 batch:/(?:class of|batch(?:es)?(?: of)?|graduat(?:ing|ion year|es? of))\s*[:–-]?\s*(?:20\d{2})(?:\s*(?:to|[-–,/&]|or)\s*20\d{2})*|20\d{2}\s*(?:batch|graduates)/i,
 degree:/\b(?:bachelor(?:’s|'s|s)?|master(?:’s|'s|s)?|B\.?\s?Tech|M\.?\s?Tech|B\.?E(?=\.|\s+degree)|BCA|MCA|BSc|MSc|diploma|Ph\.?D)\b/i,
 branch:/\b(?:computer science|information technology|electronics(?: and communication)? engineering|mechanical engineering|electrical engineering|civil engineering|computer engineering)\b/i,
 experience:/\b(?:no (?:prior )?(?:work )?experience (?:required|necessary)|freshers? (?:welcome|can apply)|\d+\s*(?:(?:to|[-–])\s*\d+)?\+?\s*(?:years?|months?)(?: of)? (?:\w+ ){0,3}experience)\b/i,
 student:/\b(?:currently (?:enrolled|pursuing|studying)|final[- ]year students?|current students?|students? (?:are eligible|can apply|only)|graduates only|students? (?:are )?not eligible)\b/i,
 stipend:/\bstipend\b|₹[\d,]+\s*(?:per|\/)\s*month/i,duration:/\b(?:duration|\d+[- ](?:month|week)s? internship|internship (?:for|of) \d+)/i,
 hours:/\b\d+(?:\s*[-–]\s*\d+)?\s*(?:hours?|hrs?)\s*(?:a|per|\/)\s*week/i,start:/\b(?:start date|starts on|starting (?:on|from))\b/i,
 ppo:/\b(?:PPO|pre[- ]placement offer|conversion to full[- ]time)\b/i
};
export function extractFacts(text='') {
 const sentences=text.split(/\n+|(?<=[.!?])\s+(?=[A-Z])/).map(s=>s.trim()).filter(Boolean);
 const facts={};
 for(const [key,re] of Object.entries(patterns)){
   const line=sentences.find(s=>re.test(s)); if(!line)continue;
   const all=[...new Set(sentences.flatMap(s=>[...s.matchAll(new RegExp(re.source,'gi'))].map(m=>m[0])))];
   const values=key==='student'?[line.slice(0,240)]:key==='batch'?[...new Set(all.flatMap(v=>v.match(/20\d{2}/g)||[]))]:all;
   const m=line.match(re);const left=Math.max(0,m.index-85);
   facts[key]={value:m[0],values,quote:line.slice(left,Math.max(left+240,m.index+m[0].length))};
 }
 return facts;
}
const cache=new WeakMap();
export function facts(job){
 if(job.studentFacts)return job.studentFacts;
 if(!cache.has(job))cache.set(job,extractFacts([job.requirements,job.description,job.work,job.summary].filter(Boolean).join('\n')));
 return cache.get(job);
}
export function dateKey(ms=Date.now()){return new Date(ms+19800000).toISOString().slice(0,10);}
export function deadline(job){return job.expires?dateKey(job.expires-1):'';}
export function safeUrl(value){try{const u=new URL(value);return u.protocol==='https:'?u.href:'';}catch{return '';}}
export function driveKinds(job){
 if(Array.isArray(job.driveKinds))return job.driveKinds;
 const text=job.title+' '+(job.description || '');
 return [['Pooled campus',/pooled?[- ]campus/i],['Off-campus drive',/off[- ]campus/i],['Campus drive',/campus (?:hiring|placement|drive|recruitment)/i],['Walk-in',/walk[- ]in (?:drive|interview|recruitment)/i],['Apprenticeship',/\bapprentice(?:ship)?s?\b/i],['Graduate trainee',/graduate(?: engineer)? trainee/i],['Mass hiring',/mass[- ](?:hiring|recruitment)|bulk hiring/i],['Graduate drive',/graduate (?:hiring|recruitment) drive/i]].filter(([,re])=>re.test(text)).map(([kind])=>kind);
}
export function eventKind(job){return driveKinds(job)[0];}
export function feedEvent(job){
 const kind=eventKind(job); if(!kind)return;
 const text=[job.title,job.description].join(' ');
 const match=text.match(/(?:event date|drive date|interview date|walk[- ]in (?:on|date))\s*[:–-]?\s*(\d{1,2})[./-](\d{1,2})[./-](20\d{2})/i);
 const date=match?[match[3],match[2].padStart(2,'0'),match[1].padStart(2,'0')].join('-'):deadline(job);
 return {id:job.id,date,kind,title:job.title,venue:job.location,who:facts(job).student?.quote || facts(job).degree?.quote,url:job.url,label:match?'Event date':date?'Application deadline':'Date unannounced'};
}
export function calendarFile(title,date,id){
 const escape=s=>String(s).replace(/\\/g,'\\\\').replace(/\r?\n/g,'\\n').replace(/([,;])/g,'\\$1');
 return ['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//TechRadar//Student calendar//EN','BEGIN:VEVENT','UID:'+escape(id)+'@techradar','DTSTAMP:'+new Date().toISOString().replace(/[-:]/g,'').replace(/\.\d{3}/,''),'DTSTART;VALUE=DATE:'+date.replaceAll('-',''),'SUMMARY:'+escape(title),'BEGIN:VALARM','TRIGGER:-P1D','ACTION:DISPLAY','DESCRIPTION:'+escape(title),'END:VALARM','END:VEVENT','END:VCALENDAR',''].join('\r\n');
}

export function filterValues(job,key){
 const f=facts(job)[key];return f?.values?.length?f.values:f?[f.value]:['Unspecified'];
}
