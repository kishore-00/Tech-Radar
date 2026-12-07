import { createHash } from 'node:crypto';
import { districtBoard, locationDistricts } from './public/districts.js';
const day = 86400000;
const timeout = () => ({signal:AbortSignal.timeout(15000)});

function dateIST(text) {
  const match = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(text);
  if (!match) return NaN;
  return Date.parse(match[3]+'-'+match[2]+'-'+match[1]+'T00:00:00+05:30');
}

export function noticePage(markup, board, plainText, now=Date.now()) {
  if (/no notice (?:matched|for) this category/i.test(markup)) return {jobs:[], next:false};
  const table = markup.match(/<table\b[^>]*>\s*<caption[^>]*>\s*Recruitment\s*<\/caption>([\s\S]*?)<\/table>/i)?.[1];
  if (!table || !/<tbody/i.test(table)) throw Error('Recruitment table unavailable');
  const jobs=[];
  for (const row of table.matchAll(/<tr\b[^>]*>([\s\S]*?)<\/tr>/gi)) {
    const cells=[...row[1].matchAll(/<td\b[^>]*>([\s\S]*?)<\/td>/gi)].map(x=>x[1]);
    if (!cells.length) continue;
    if (cells.length!==5) throw Error('Recruitment table changed');
    const [title,description,start,end]=cells.slice(0,4).map(plainText);
    const timestamp=dateIST(start),expires=dateIST(end)+day;
    if (!Number.isFinite(timestamp) || !Number.isFinite(expires) || timestamp>now || expires<=now) continue;
    if (/short\s*list|select(?:ed candidates|ion list)|merit list|appointment order|interview (?:schedule|list|call)|exam(?:ination)? results?|assistance scheme|cancel(?:led|lation)/i.test(title)) continue;
    const link=cells[4].match(/href=["'](https:\/\/[^"']+)["']/i)?.[1];
    const url=link && /^(?:[\w-]+\.)*(?:gov\.in|nic\.in)$/i.test(new URL(link).hostname) ? link : districtBoard(board.district);
    const id='tn-'+board.slug+'-'+createHash('sha256').update(title+'|'+start).digest('hex').slice(0,24);
    jobs.push({id,source:'live',title,description:description.slice(0,2400),summary:'',company:board.company,
      provider:board.provider,districts:[board.district],location:board.district+', India',locations:[board.district+', India'],
      tags:[],color:'mint',category:'Government recruitment',type:'Recruitment notice',workplace:'',level:'',salary:'',
      timestamp,expires,dateLabel:'Applications open',url,deadline:end});
  }
  const page=markup.match(/Page\s*-\s*(\d+)\s+of\s+(\d+)/i);
  return {jobs, next:!!page && +page[1]<+page[2], page:page && +page[1]};
}

export async function readDistrict(board, plainText) {
  const base=districtBoard(board.district);
  const jobs=new Map();
  for(let page=1;page<=100;page++){
    const response=await fetch(page===1?base:base+'page/'+page+'/',timeout());
    if(!response.ok) throw Error('District recruitment HTTP '+response.status);
    const result=noticePage(await response.text(),board,plainText);
    if(result.page && result.page!==page) throw Error('District pagination changed');
    for(const job of result.jobs) jobs.set(job.id,job);
    if(!result.next) return [...jobs.values()];
  }
  throw Error('District pagination incomplete');
}

export async function readTamilNaduEmployer(board) {
  const jobs=new Map();
  for(let offset=0;offset<20000;offset+=100) {
    const url='https://api.smartrecruiters.com/v1/companies/'+board.slug+'/postings?country=in&limit=100&offset='+offset;
    const response=await fetch(url,timeout());
    if(!response.ok) throw Error('Employer HTTP '+response.status);
    const data=await response.json();
    if(!Array.isArray(data.content) || data.offset!==offset || !Number.isInteger(data.totalFound)) throw Error('Invalid employer page');
    for(const item of data.content) {
      const loc=item.location || {};
      if(loc.country?.toLowerCase()!=='in' || !item.name || !/^\d+$/.test(item.id)) continue;
      const districts=locationDistricts([loc.city],loc.country);
      if(!districts.length) continue;
      const id='smartrecruiters-'+board.slug+'-'+item.id;
      const type=item.typeOfEmployment?.label || '';
      jobs.set(id,{id,title:item.name,source:'live',company:board.company,provider:board.provider,districts,location:loc.city+', India',
        locations:[loc.city+', India'],workplace:loc.remote?'Remote':loc.hybrid?'Hybrid':'',category:item.function?.label || '',
        type:/intern/i.test(type+' '+item.name)?'Internship':type,level:'',salary:'',color:'blue',tags:[],summary:'',
        description:'See the employer listing for responsibilities, qualifications and application details.',
        timestamp:Date.parse(item.releasedDate)||null,dateLabel:'Published',url:'https://jobs.smartrecruiters.com/'+board.slug+'/'+item.id});
    }
    if(offset+data.content.length>=data.totalFound) return [...jobs.values()];
    if(data.content.length!==100) throw Error('Incomplete employer page');
  }
  throw Error('Employer pagination incomplete');
}
