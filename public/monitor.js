import {exactTime} from './board.js';
const el=id=>document.getElementById(id);
const time=ms=>ms?exactTime(ms):'—';
function table(id,headers,rows){
  const table=document.createElement('table');
  for(const [i,row] of [headers,...rows].entries()){
    const tr=table.insertRow();
    for(const value of row){
      const cell=document.createElement(i?'td':'th');
      cell.textContent=value ?? '—';
      tr.append(cell);
    }
  }
  el(id).replaceChildren(table);
}
async function refresh(){
  try{
    const res=await fetch('/api/monitor');
    if(!res.ok)throw Error();
    const data=await res.json();
    el('status').textContent=(data.running?'Refresh in progress':'Waiting for next refresh')+' · Next check '+time(data.next);
    el('links').textContent=data.verification.map(v=>v.status+' '+v.count).join(' · ') || 'Waiting for listings';
    table('runs',['Started','Finished','Sources completed','Listings received','Retries','Failed sources'],data.runs.map(r=>[time(r.started),time(r.finished),r.completed,r.received,r.retries,r.failed]));
    table('sources',['Source','Last attempt','Last success','Attempts','Listings received','Latest issue'],data.sources.map(s=>[s.id,time(s.checked),time(s.success),s.attempts,s.received,s.error || '—']));
  }catch{el('status').textContent='Monitoring data unavailable. Retrying in one minute.';}
}
refresh();setInterval(refresh,60000);
