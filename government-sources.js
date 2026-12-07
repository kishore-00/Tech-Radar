import { createHash } from 'node:crypto';

export const commissions = [
  {slug:'tnpsc',company:'Tamil Nadu Public Service Commission',url:'https://www.tnpsc.gov.in/English/Notification.aspx'},
  {slug:'trb',company:'Tamil Nadu Teachers Recruitment Board',url:'https://www.trb.tn.gov.in/notification.php'},
  {slug:'upsc',company:'Union Public Service Commission',url:'https://www.upsc.gov.in/advertisements/'}
].map(board=>({...board,provider:'Public recruitment commission',color:'mint'}));

function istDate(value) {
  const match=/^(\d{1,2})[./-](\d{1,2})[./-](\d{4})$/.exec(value.trim());
  if (!match) return NaN;
  return Date.parse(match[3]+'-'+match[2].padStart(2,'0')+'-'+match[1].padStart(2,'0')+'T00:00:00+05:30');
}
function posting(board,number,title,url,timestamp,additional) {
  const location=board.slug==='upsc'?'India':'Tamil Nadu, India';
  const hash=createHash('sha256').update(number+'|'+title).digest('hex').slice(0,24);
  return {id:'gov-'+board.slug+'-'+hash,source:'live',provider:board.provider,company:board.company,title,
    reference:number,url,timestamp,color:board.color,category:'Government recruitment',type:'Recruitment notice',
    location,locations:[location],districts:[],tags:[],workplace:'',level:'',salary:'',summary:'',...additional};
}
function tableRows(content,header) {
  const table=[...content.matchAll(/<table\b[^>]*>([\s\S]*?)<\/table>/gi)].map(m=>m[1]).find(t=>header.test(t));
  if (!table) throw Error('Official recruitment table unavailable');
  return [...table.matchAll(/<tr\b[^>]*>([\s\S]*?)<\/tr>/gi)].map(row=>
    [...row[1].matchAll(/<td\b[^>]*>([\s\S]*?)<\/td>/gi)].map(cell=>cell[1])).filter(row=>row.length);
}
function officialLink(raw,base) {
  const url=new URL(raw.replaceAll('&amp;','&'),base);
  return url.protocol==='https:' && url.hostname===new URL(base).hostname ? url.href : base;
}
export function stateNotices(markup,board,plain,now=Date.now()) {
  const rows=tableRows(markup,/Notification Number/i);
  const jobs=[];
  for (const cells of rows) {
    if(cells.length<6) continue;
    const start=istDate(plain(cells[3])), end=istDate(plain(cells[4]));
    const link=cells[2].match(/<a\b[^>]*href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/i);
    if(!link || !Number.isFinite(start) || !Number.isFinite(end) || now<start || now>=end+86400000) continue;
    const title=plain(link[2]).replaceAll('&ndash;','–');
    if(!title || /teacher eligibility test/i.test(title)) continue;
    jobs.push(posting(board,plain(cells[1]),title,officialLink(link[1],board.url),start,{
      dateLabel:'Registration opens',deadline:plain(cells[4]),expires:end+86400000,
      description:'Read the official notification for the posts, qualifications and application instructions.'}));
  }
  return jobs;
}

async function fetchText(url) {
  const response=await fetch(url,{signal:AbortSignal.timeout(20000)});
  if(!response.ok) throw Error('Recruitment source HTTP '+response.status);
  return response.text();
}
export function unionNotices(markup, rss, board, plain) {
  const documents=new Map();
  for(const [,item] of rss.matchAll(/<item>([\s\S]*?)<\/item>/gi)){
    const label=item.match(/<description>([\s\S]*?)<\/description>/i)?.[1] || '';
    const link=item.match(/<link>([^<]*)<\/link>/i)?.[1];
    if(link) documents.set(plain(label).replace(/[^\da-z]/gi,'').toLowerCase(),officialLink(link.trim(),board.url));
  }
  const rows=tableRows(markup,/Advertisement Number/i);
  const jobs=[];
  for(const cells of rows){
    if(cells.length<4 || !/Apply Now/i.test(cells[3])) continue;
    const number=plain(cells[0]);
    const timestamp=istDate(plain(cells[1]));
    if(!number || !Number.isFinite(timestamp)) continue;
    const url=documents.get(number.replace(/[^\da-z]/gi,'').toLowerCase()) || board.url;
    jobs.push(posting(board,number,'UPSC '+number,url,timestamp,{dateLabel:'Advertisement published',
      description:'UPSC lists this advertisement as active. Consult the official document for individual posts, eligibility and the closing time.'}));
  }
  return jobs;
}
export async function readCommission(board,plain) {
  const markup=await fetchText(board.url);
  if(board.slug!=='upsc') return stateNotices(markup,board,plain);
  const rss=await fetchText('https://www.upsc.gov.in/rss-feed/').catch(()=>'');
  return unionNotices(markup,rss,board,plain);
}
