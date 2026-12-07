import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { startScheduler } from '../scheduler.js';
import { openStore, commitBoard } from '../store.js';
import { selectJobs } from '../public/board.js';
import { sampleJobs } from '../public/data.js';

test('refresh at startup, :00 and :30 while no browser is present, without overlap', async () => {
  let now = Date.UTC(2026,11,5,10,16), release;
  let ticks=0, delay, scheduled;
  const timer = (fn,ms)=>{scheduled=fn;delay=ms;};
  const first=startScheduler(()=>{ ticks++; return new Promise(resolve=>{release=resolve;}); }, {now:()=>now,timer});
  assert.equal(ticks,1);assert.equal(delay,14*60000);
  now+=delay;await scheduled();assert.equal(ticks,1);assert.equal(delay,30*60000);
  release();await first;
  for(let i=0;i<2;i++){ now+=delay;const result=scheduled();release();await result; }
  assert.equal(ticks,3);
});
test('complete snapshots close missing jobs, retain history and roll back an incomplete update', () => {
  const directory=mkdtempSync(join(tmpdir(),'radar-test-'));
  const db=openStore(directory);
  try {
    commitBoard(db,'A',[{id:'a'},{id:'b'}],1);
    commitBoard(db,'B',[{id:'c'}],1);
    assert.throws(()=>commitBoard(db,'A',[{}],2));
    assert.equal(db.prepare('select count(*) as n from jobs where active=1').get().n,3);
    commitBoard(db,'A',[{id:'b'}],3);
    assert.deepEqual(db.prepare('select active,first_seen from jobs order by id').all().map(r=>[r.active,r.first_seen]),[[0,1],[1,1],[1,1]]);
  } finally {db.close();rmSync(directory,{recursive:true});}
});
test('remote, internships and city aliases use distinct listing attributes',()=>{
  const results=criteria=>selectJobs(sampleJobs,'',criteria,'newest',[],Date.now());
  assert.ok(results({kind:'Internships'}).every(j=>j.type==='Internship'));
  assert.ok(results({kind:'Remote jobs'}).every(j=>j.workplace==='Remote'));
  assert.ok(results({kind:'Local jobs', area:'Bangalore'}).length);
  assert.equal(results({kind:'Local jobs',area:'Mumbai'}).some(j=>j.location!=='Mumbai, India'),false);
});

import { districts, locationDistricts, jobDistricts } from '../public/districts.js';
import { noticePage } from '../district-sources.js';
test('district matching covers all 38 districts and distinguishes reused place names',()=>{
  assert.equal(new Set(districts).size,38);
  for (const name of districts) assert.deepEqual(locationDistricts([name+', Tamil Nadu']),[name]);
  assert.deepEqual(locationDistricts(['Trichy','Tiruchirappalli','Hosur'],'in'),['Tiruchirappalli','Krishnagiri']);
  assert.deepEqual(locationDistricts(['Salem, Oregon','Remote, India']),[]);
  assert.deepEqual(jobDistricts({type:'Hackathon',location:'Chennai, India'}),[]);
});
test('district notices enforce application window in IST and exclude selection results',()=>{
  const board={slug:'madurai',district:'Madurai',company:'Madurai District Administration',provider:'District administration'};
  const table=t=>'<table><caption>Recruitment</caption><tbody><tr><td>'+t+'</td><td>Apply online</td><td>01/12/2026</td><td>06/12/2026</td><td></td></tr></tbody></table>';
  const parse=(title,now)=>noticePage(table(title),board,s=>s,Date.parse(now)).jobs;
  assert.equal(parse('Staff Nurse','2026-12-06T18:29:59Z').length,1);
  assert.equal(parse('Staff Nurse','2026-12-06T18:30:00Z').length,0);
  assert.equal(parse('Selected candidates','2026-12-05T12:00Z').length,0);
});

import {commissions,stateNotices,unionNotices} from '../government-sources.js';
import {recentOpenings,isGovernment} from '../public/notifications.js';
test('commission notices require an open registration window and an official link',()=>{
  const table='<table><th>Notification Number</th><tr><td>1</td><td>1/2026</td><td><a href="/n.pdf">Assistant Engineer</a></td><td>01/12/2026</td><td>06/12/2026</td><td></td></tr></table>';
  const plain=s=>s.replace(/<[^>]*>/g,'').trim();
  const [job]=stateNotices(table,commissions[0],plain,Date.parse('2026-12-06T04:00Z'));
  assert.equal(job.url,'https://www.tnpsc.gov.in/n.pdf');assert.ok(isGovernment(job));
  assert.equal(stateNotices(table,commissions[0],plain,Date.parse('2026-12-06T18:30Z')).length,0);
  const unionTable='<table><th>Advertisement Number</th><tr><td>Advertisement No. 14</td><td>27/11/2026</td><td>1MB</td><td>Apply Now</td></tr></table>';
  assert.equal(unionNotices(unionTable,'',commissions[2],plain)[0].url,commissions[2].url);
});
test('inbox uses first detection, suppresses sample, expired and old jobs, and sorts newest first',()=>{
  const now=Date.now();const j={title:'Role',source:'live',firstSeen:now-1000};
  const jobs=[j,{...j,title:'Newer',firstSeen:now},{...j,expires:now},{...j,source:'sample'},{...j,type:'Hackathon'},{...j,firstSeen:now-8*86400000}];
  assert.deepEqual(recentOpenings(jobs,now).map(row=>row.title),['Newer','Role']);
});

import {extractFacts,filterValues,calendarFile,feedEvent} from '../public/student-data.js';
test('student evidence retains source wording, multiple options and missing values',()=>{
 const text='Batch of 2026 or 2027. Currently pursuing B.Tech in Computer Science. No prior experience required. No pre-placement offer is available.';
 const job={studentFacts:extractFacts(text)};
 assert.deepEqual(filterValues(job,'batch'),['2026','2027']);assert.equal(job.studentFacts.ppo.quote,'No pre-placement offer is available.');
 assert.deepEqual(filterValues(job,'stipend'),['Unspecified']);
});
test('calendar exports escape text and distinguish deadlines from interview dates',()=>{
 const entry=feedEvent({id:'a',title:'Walk-in interview',description:'Interview date: 09/12/2026',location:'Chennai'});
 assert.equal(entry.date,'2026-12-09');assert.equal(entry.label,'Event date');
 assert.match(calendarFile('Meet, team','2026-12-09','a'),/DTSTART;VALUE=DATE:20261209/);
 assert.match(calendarFile('Meet, team','2026-12-09','a'),/BEGIN:VALARM/);
});
test('retrying a changed deadline records a single revision',()=>{
 const dir=mkdtempSync(join(tmpdir(),'radar-'));const db=openStore(dir);
 try{const j={id:'j',title:'Exam',deadline:'01/12/2026'};commitBoard(db,'board',[j],1);j.deadline='09/12/2026';commitBoard(db,'board',[j],2);commitBoard(db,'board',[j],3);
 assert.equal(db.prepare('select count(*) n from revisions').get().n,1);}
 finally{db.close();rmSync(dir,{recursive:true});}
});
