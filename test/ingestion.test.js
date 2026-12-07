import test from 'node:test';
import assert from 'node:assert/strict';
import {warnings,mergeListings,checkable} from '../quality.js';
import {parseRSS} from '../partner-sources.js';
import {extractFacts} from '../public/student-data.js';
import {selectJobs} from '../public/board.js';

test('group syndicated URLs and retain distinct posts in a shared notice',()=>{
 const job={id:'a',url:'https://careers.example.org/jobs/1',provider:'Employer',firstSeen:2};
 const other={...job,id:'b',url:job.url+'?utm_medium=rss',provider:'Partner',firstSeen:1};
 const [record]=mergeListings([job,other]);
 assert.deepEqual(record.attribution,['Employer','Partner']);assert.equal(record.firstSeen,1);
 assert.equal(mergeListings(['Officer','Assistant'].map(title=>({...job,title,category:'Government recruitment'}))).length,2);
});
test('review signals and limited verification destinations',()=>{
 assert.equal(warnings({url:'https://bit.ly/demo',title:'Guaranteed placement',description:'Pay a recruitment fee.'}).length,3);
 assert.equal(checkable('https://jobs.lever.co/role',new Set()),true);
 assert.equal(checkable('https://jobs.lever.co.example.org/role',new Set()),false);
});
test('eligibility wording and multi-region graduate drive discovery',()=>{
 const description='Minimum CGPA 7.0. No active backlogs.';
 const facts=extractFacts(description);
 assert.equal(facts.cgpa.value,'Minimum CGPA 7.0');assert.equal(facts.backlog.value,'No active backlogs');
 const job={title:'Graduate engineer trainee',description,locations:['Chennai, India','Bengaluru, India'],tags:[]};
 for(const region of ['Tamil Nadu','Karnataka','South India'])assert.equal(selectJobs([job],'',{region,kind:'Graduate trainee'},'regional',[],Date.now()).length,1);
});
test('RSS headline, description and source link stay paired',()=>{
 const [item]=parseRSS('<rss><channel><item><title><![CDATA[Trainee]]></title><link>https://freshershunt.in/example/</link><description>Walk-in</description></item></channel></rss>',s=>s);
 assert.equal(item.title,'Trainee');assert.equal(item.description,'Walk-in');assert.equal(item.url,'https://freshershunt.in/example/');
 assert.throws(()=>parseRSS('<html></html>',s=>s));
});
