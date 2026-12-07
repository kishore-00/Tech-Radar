import {createHash} from 'node:crypto';

export function cleanText(value) {
  return String(value ?? '').replace(/\r\n?/g,'\n').replace(/[^\S\n]+/g,' ').replace(/ *\n */g,'\n').replace(/\n{3,}/g,'\n\n').trim();
}
export function canonicalUrl(raw) {
  try {
    const u=new URL(raw);
    if(u.protocol!=='https:' || u.username || u.password)return '';
    for(const key of [...u.searchParams.keys()])if(/^(utm_|fbclid$|gclid$)/i.test(key))u.searchParams.delete(key);
    u.searchParams.sort();
    return u.href;
  } catch {return '';}
}
export function warnings(job) {
  const text=[job.title,job.description,job.summary].join(' ');
  const flags=[];
  if(/\b(?:pay|submit|transfer|deposit)\b.{0,40}\b(?:fee|deposit|payment)\b|\b(?:registration|recruitment|application|training) fee\s*[:₹]|\brefundable (?:deposit|fee)\b/i.test(text))flags.push('A fee or deposit is mentioned. Verify the amount and recipient in the original notice before paying.');
  if(/\b(?:guaranteed (?:job|placement|selection)|100% (?:job guarantee|selection guaranteed))\b/i.test(text))flags.push('The listing makes a placement guarantee. Confirm the claim with the employer.');
  const host=new URL(job.url).hostname;
  if(/(^|\.)(?:bit\.ly|tinyurl\.com|t\.me|wa\.me)$|^xn--/i.test(host))flags.push('The destination uses a shortened, messaging or encoded domain. Confirm the employer’s official address.');
  return flags;
}
export function mergeListings(jobs) {
  const seen=new Map();
  for(const j of jobs) {
    // Government notices can share a PDF or board page across multiple posts.
    const key=canonicalUrl(j.url)+(j.category==='Government recruitment'?'|'+j.title+'|'+(j.reference || ''):'');
    const previous=seen.get(key);
    if(!previous){j.attribution=[j.provider];seen.set(key || j.id,j);continue;}
    previous.attribution=[...new Set([...previous.attribution,j.provider])];
    previous.firstSeen=Math.min(previous.firstSeen,j.firstSeen);
  }
  return [...seen.values()];
}
const fixedHosts=new Set(['job-boards.greenhouse.io','boards.greenhouse.io','jobs.lever.co','jobs.ashbyhq.com','jobs.smartrecruiters.com','freshershunt.in','devpost.com','www.tnpsc.gov.in','www.trb.tn.gov.in','www.upsc.gov.in','upsc.gov.in']);
export function checkable(url,allowed) {
  const u=new URL(url);
  return u.protocol==='https:' && !u.port && !u.username && !u.password && (fixedHosts.has(u.hostname) || u.hostname.endsWith('.nic.in') || u.hostname.endsWith('.gov.in') || u.hostname.endsWith('.devpost.com') || allowed.has(u.hostname));
}
export async function verifyLinks(db,allowed,limit=60) {
  const pending=db.prepare(`SELECT DISTINCT json_extract(payload,'$.url') AS url, v.checked FROM jobs j LEFT JOIN verification v ON v.url=json_extract(payload,'$.url') WHERE active=1 ORDER BY v.checked, url`).all().filter(r=>canonicalUrl(r.url)&&checkable(r.url,allowed)).slice(0,limit);
  async function worker() {
    while(pending.length) {
      const {url}=pending.shift();
      let status='Unavailable',code=null;
      try {
        const r=await fetch(url,{method:'HEAD',redirect:'manual',signal:AbortSignal.timeout(6000)});
        code=r.status;
        await r.body?.cancel();
        status=r.ok?'Reachable':[404,410].includes(code)?'Expired':code>=300&&code<400?'Redirected':'Unconfirmed';
      } catch {}
      db.prepare('INSERT OR REPLACE INTO verification VALUES(?,?,?,?)').run(url,Date.now(),status,code);
    }
  }
  await Promise.all(Array.from({length:6},worker));
}
export const shortId=s=>createHash('sha256').update(s).digest('hex').slice(0,24);
