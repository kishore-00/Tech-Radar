import {readFileSync} from 'node:fs';
import {canonicalUrl,cleanText,shortId} from './quality.js';
import {extractSkills} from './public/board.js';
import {extractFacts} from './public/student-data.js';
import {locationDistricts} from './public/districts.js';

const config=process.env.AUTHORIZED_FEEDS_FILE?JSON.parse(readFileSync(process.env.AUTHORIZED_FEEDS_FILE,'utf8')):[];
export const partnerBoards=[{provider:'Freshershunt RSS',slug:'freshershunt',company:'Freshershunt',url:'https://freshershunt.in/feed/',hosts:['freshershunt.in'],color:'mint'}];
for(const entry of config){
  if(!/^[a-z0-9-]+$/.test(entry.slug)||!entry.name||!canonicalUrl(entry.url)||!Array.isArray(entry.hosts)||!entry.hosts.length || partnerBoards.some(b=>b.slug===entry.slug))throw Error('Invalid authorized feed configuration');
  partnerBoards.push({provider:'Authorized job feed',company:entry.name,slug:entry.slug,url:entry.url,hosts:entry.hosts,color:'blue'});
}
export const partnerHosts=new Set(partnerBoards.flatMap(b=>b.hosts));
export function parseRSS(xml,decode){
  if(!/<rss\b/i.test(xml)||!/<\/channel>/i.test(xml))throw Error('Invalid RSS response');
  return [...xml.matchAll(/<item\b[^>]*>([\s\S]*?)<\/item>/gi)].map(([,item])=>{
    const field=name=>decode((item.match(new RegExp('<'+name+'[^>]*>([\\s\\S]*?)</'+name+'>','i'))?.[1] || '').replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g,'$1'));
    return {title:field('title'),url:field('link'),description:field('description'),published:field('pubDate')};
  });
}
export async function readPartner(board,decode,locationsFor){
  const res=await fetch(board.url,{signal:AbortSignal.timeout(16000)});
  if(!res.ok)throw Error('Feed HTTP '+res.status);
  const rss=board.provider==='Freshershunt RSS';
  const items=rss?parseRSS(await res.text(),decode):(await res.json()).jobs;
  if(!Array.isArray(items))throw Error('Expected jobs array');
  return items.map(item=>{
    const url=canonicalUrl(item.url),title=cleanText(item.title),description=cleanText(item.description);
    if(!url||!board.hosts.includes(new URL(url).hostname)||!title)throw Error('Invalid listing in partner feed');
    const place=cleanText(item.location), locations=place?[place]:locationsFor([title+' '+description]);
    const expires=item.expires?Date.parse(item.expires):null;
    if(item.expires&&!Number.isFinite(expires))throw Error('Invalid closing date');
    return {id:board.slug+'-'+shortId(String(item.id || url)),source:'live',provider:board.provider,title,company:cleanText(item.company)||'Employer unspecified',
      url,description:description.slice(0,2400),summary:description.slice(0,240),color:board.color,locations:locations.length?locations:['Location unspecified'],location:locations[0]||'Location unspecified',
      districts:locationDistricts(locations),type:item.type||(/\bintern(ship)?\b/i.test(title)?'Internship':''),category:item.category||'Hiring notices',level:item.level||(/fresher|trainee|intern|new grad/i.test(title)?'Entry-level':''),workplace:item.workplace||'',salary:'',tags:extractSkills(description),studentFacts:extractFacts(description),expires,deadline:expires?new Intl.DateTimeFormat('en-GB',{timeZone:'Asia/Kolkata'}).format(expires-1):'',timestamp:Date.parse(item.published)||null,dateLabel:'Published',sourceName:board.company};
  });
}
