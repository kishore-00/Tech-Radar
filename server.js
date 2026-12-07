import {cleanText,mergeListings,verifyLinks,warnings} from './quality.js';
import {partnerHosts} from './partner-sources.js';
import {setTimeout as delay} from 'node:timers/promises';
import {facts,feedEvent,driveKinds} from './public/student-data.js';
import {jobDistricts} from './public/districts.js';
import http from 'node:http';
import { randomBytes, createHash, scrypt, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
import { readFile } from 'node:fs/promises';
import { boards, readBoard } from './sources.js';
import { openStore, commitBoard } from './store.js';
import { fileURLToPath } from 'node:url';
import { isAllowedRequestOrigin } from './request-origin.js';
import { startScheduler, nextCheck } from './scheduler.js';

const hashPassword = promisify(scrypt);
const root = new URL('./public/', import.meta.url);
const db = openStore(process.env.DATA_DIR || fileURLToPath(new URL('./var/', import.meta.url)));
const frontendOrigin = process.env.FRONTEND_ORIGIN ? new URL(process.env.FRONTEND_ORIGIN).origin : undefined;
const boardId = b => b.provider + '/' + b.slug;
let running = false;
async function sync() {
  if (running) return;
  running = true;
  try {
    const run = db.prepare('INSERT INTO runs(started) VALUES(?)').run(Date.now()).lastInsertRowid;
    let succeeded = 0;
    const pending = [...boards];
    async function consume() {
      while (pending.length) {
        const board = pending.shift();
        for(let attempt=1;attempt<=2;attempt++)try {
          const jobs = await readBoard(board);
          for(const job of jobs){job.title=cleanText(job.title);job.description=cleanText(job.description);job.warnings=warnings(job);}
          commitBoard(db, boardId(board), jobs, Date.now());
          db.prepare('INSERT INTO ingestion VALUES(?,?,?,?,?,NULL)').run(run,boardId(board),attempt,jobs.length,Date.now());
          succeeded++;
          break;
        } catch (err) {
          if(attempt===1){await delay(1000);continue;}
          db.prepare('INSERT INTO ingestion VALUES(?,?,?,?,?,?)').run(run,boardId(board),attempt,0,Date.now(),String(err.message).slice(0,160));
          db.prepare(`INSERT INTO boards VALUES(?,?,NULL,?) ON CONFLICT(id) DO UPDATE SET checked=excluded.checked,error=excluded.error`)
            .run(boardId(board),Date.now(),String(err.message).slice(0,160));
        }
      }
    }
    await Promise.all(Array.from({length:6},consume));
    await verifyLinks(db,partnerHosts);
    db.prepare('DELETE FROM ingestion WHERE finished<?').run(Date.now()-30*86400000);
    db.prepare('UPDATE runs SET finished=?,succeeded=? WHERE id=?').run(Date.now(),succeeded,run);
    console.log('Feed check completed:',succeeded,'of',boards.length,'sources');
  } finally { running = false; }
}
function feed() {
  const current = db.prepare("SELECT payload,first_seen,board,v.checked,v.status FROM jobs LEFT JOIN verification v ON v.url=json_extract(payload,'$.url') WHERE active=1 ORDER BY first_seen,id").all();
  const jobs = [], expired = [], counts = new Map();
  for(const row of current) {
    const job = JSON.parse(row.payload);
    if(row.status==="Expired" || job.expires && job.expires<=Date.now()) { expired.push(job.id);continue; }
    jobs.push({...job,warnings:job.warnings || warnings(job),verification:row.status || "Pending",verified:row.checked,firstSeen:row.first_seen});
    counts.set(row.board,(counts.get(row.board) || 0)+1);
  }
  const rows = new Map(db.prepare('SELECT * FROM boards').all().map(r=>[r.id,r]));
  const coverage = boards.map(board=>{
    const row=rows.get(boardId(board));
    return {provider:board.provider,company:board.company,slug:board.slug,color:board.color, count:row?.success ? counts.get(boardId(board)) ?? 0 : null, success:row?.success, checked:row?.checked, error:row?.error};
  });
  const closed = db.prepare('SELECT id FROM jobs WHERE active=0').all().map(row=>row.id);
  return {jobs:mergeListings(jobs),closed:[...closed,...expired],coverage,updated:Math.max(0,...coverage.map(r=>r.success || 0)),running,
    next:nextCheck(), latestRun:db.prepare('SELECT * FROM runs ORDER BY id DESC LIMIT 1').get()};
}
const digest = token=>createHash('sha256').update(token).digest('hex');
const fail=(status,message)=>Object.assign(new Error(message),{status});
async function body(req) {
  const chunks=[]; let bytes=0;
  for await (const chunk of req) {
    if ((bytes+=chunk.length)>4*1024*1024) throw fail(413,'Account data exceeds 4 MB');
    chunks.push(chunk);
  }
  try {return JSON.parse(Buffer.concat(chunks).toString())} catch {throw fail(400,'Invalid JSON')}
}
function json(res, data, status=200) {
  res.writeHead(status,{'Content-Type':'application/json','Cache-Control':'no-store'});
  res.end(JSON.stringify(data));
}
const attempts = new Map();
const feedCache=new Map();
setInterval(()=>{for(const [key,val] of attempts) if(val.until<Date.now()) attempts.delete(key)},60000).unref();
const server=http.createServer(async(req,res)=>{
  try {
    const path=new URL(req.url,'http://localhost').pathname;
    if (path === '/download/techradar.zip' && req.method === 'GET' && process.env.DOWNLOAD_ARCHIVE) {
      const archive = await readFile(process.env.DOWNLOAD_ARCHIVE);
      res.writeHead(200,{'Content-Type':'application/zip','Content-Disposition':'attachment; filename="techradar.zip"'});res.end(archive);return;
    }
    if (!path.startsWith('/api/')) {
      const name=path==='/'?'index.html':path.slice(1);
      if (req.method!=='GET' || !/^[a-z][\w-]*\.(?:html|css|js|svg|png)$/.test(name)) throw fail(404,'Page unavailable');
      const mime={html:'text/html',js:'text/javascript',css:'text/css',svg:'image/svg+xml',png:'image/png'}[name.split('.').pop()];
      const bytes=await readFile(new URL(name,root)).catch(()=>{throw fail(404,'File unavailable')});
      res.writeHead(200,{'Content-Type':mime+'; charset=utf-8','X-Content-Type-Options':'nosniff','Content-Security-Policy':"default-src 'self'; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'"}); res.end(bytes);return;
    }
    if (req.method==='GET' && path==='/api/tamil-nadu/jobs.csv') {
      const rows=feed().jobs.flatMap(job=>jobDistricts(job).map(district=>[district,job.title,job.company,job.type,job.provider,job.deadline || '',job.url]));
      rows.sort((a,b)=>a[0].localeCompare(b[0]) || a[1].localeCompare(b[1]));
      rows.unshift(['District','Opening','Employer or authority','Type','Source','Notice end date (DD/MM/YYYY)','Original listing']);
      const cell=value=>'"'+String(value ?? '').replace(/^([=+@\-\t\r])/, "'$1").replaceAll('"','""')+'"';
      res.writeHead(200,{'Content-Type':'text/csv; charset=utf-8','Content-Disposition':'attachment; filename="tamil-nadu-jobs.csv"','Cache-Control':'no-store'});
      res.end('\uFEFF'+rows.map(row=>row.map(cell).join(',')).join('\r\n'));
      return;
    }
    if(req.method==='GET' && path==='/api/monitor'){
      const sources=db.prepare(`SELECT b.*, i.attempts,i.received FROM boards b LEFT JOIN ingestion i ON i.board=b.id AND i.run=(SELECT MAX(run) FROM ingestion WHERE board=b.id) ORDER BY b.id`).all();
      const runs=db.prepare(`SELECT r.*,COUNT(i.board) AS completed, SUM(i.attempts-1) AS retries,SUM(i.received) AS received,COUNT(i.error) AS failed FROM runs r LEFT JOIN ingestion i ON r.id=i.run GROUP BY r.id ORDER BY r.id DESC LIMIT 12`).all();
      const verification=db.prepare(`SELECT COALESCE(v.status,'Pending') AS status,COUNT(*) AS count FROM jobs j LEFT JOIN verification v ON v.url=json_extract(payload,'$.url') WHERE active=1 GROUP BY 1`).all();
      return json(res,{running,next:nextCheck(),sources,runs,verification});
    }
    if(req.method==='GET' && path==='/api/job'){
      const id=new URL(req.url,'http://localhost').searchParams.get('id');
      const row=db.prepare('SELECT payload FROM jobs WHERE id=?').get(id);
      if(!row)throw fail(404,'Opening unavailable');
      return json(res,JSON.parse(row.payload));
    }
    if(req.method==='GET' && path==='/api/feed') {
      const checked=db.prepare('SELECT MAX(checked) AS t FROM boards').get().t ?? 0;
      const compact=new URL(req.url,'http://localhost').searchParams.get('compact')==='1';
      const verified=db.prepare('SELECT MAX(checked) AS t FROM verification').get().t || 0;
      const tag='"'+[checked,verified,Number(running),compact,Math.floor(Date.now()/60000)].join('-')+'"';
      res.setHeader('ETag',tag);
      if(req.headers['if-none-match']===tag) { res.writeHead(304);res.end();return; }
      const cached=feedCache.get(compact);
      if(cached?.tag===tag){res.writeHead(200,{'Content-Type':'application/json','Cache-Control':'private, no-cache'});return res.end(cached.bytes);}
      const snapshot=feed();
      snapshot.revisions=db.prepare('SELECT at,details FROM revisions ORDER BY seq DESC').all().map(r=>({...JSON.parse(r.details),at:r.at}));
      if(compact) snapshot.jobs=snapshot.jobs.map(job=>({...job,studentFacts:facts(job),driveKinds:driveKinds(job),hiringEvent:feedEvent(job),description:undefined,summary:''}));
      const bytes=JSON.stringify(snapshot);
      feedCache.set(compact,{tag,bytes});
      res.writeHead(200,{'Content-Type':'application/json','Cache-Control':'private, no-cache'});return res.end(bytes);
    }
    if(req.method!=='GET' && (!req.headers['content-type']?.startsWith('application/json') ||
      !isAllowedRequestOrigin(req.headers.origin, req.headers.host, frontendOrigin))) throw fail(403,'Invalid request origin');
    const token=(req.headers.cookie || '').match(/(?:^|; )session=([0-9a-f]{64})(?:;|$)/)?.[1] || '';
    const user=db.prepare('SELECT users.* FROM users JOIN sessions ON users.id=sessions.user WHERE token=? AND expires>?').get(digest(token),Date.now());
    if(req.method==='GET' && path==='/api/account') return json(res,user?{name:user.name,state:JSON.parse(user.state),rev:user.rev}:{name:null});
    if(req.method==='POST' && ['/api/register','/api/login'].includes(path)) {
      const {name,password}=await body(req);
      if(typeof name!=='string'|| !/^[a-z0-9_.-]{3,40}$/i.test(name)||typeof password!=='string'||password.length<10||password.length>256) throw fail(400,'Use a 3–40 character username and a 10–256 character password.');
      const key=req.socket.remoteAddress;
      let limit=attempts.get(key);
      if(!limit || limit.until<Date.now()) attempts.set(key,limit={count:0,until:Date.now()+600000});
      if(++limit.count>40) throw fail(429,'Too many attempts. Try again later.');
      let record=db.prepare('SELECT * FROM users WHERE name=?').get(name);
      const salt=(path==='/api/login' && record?.salt) || randomBytes(16).toString('hex');
      const hash=await hashPassword(password,salt,64);
      if(path==='/api/register') {
        const insert=db.prepare('INSERT OR IGNORE INTO users(name,hash,salt) VALUES(?,?,?)').run(name,hash.toString('hex'),salt);
        if(!insert.changes) throw fail(409,'Username already in use.');
        record=db.prepare('SELECT * FROM users WHERE name=?').get(name);
      } else if(!record || !timingSafeEqual(hash,Buffer.from(record.hash,'hex'))) throw fail(401,'Incorrect username or password.');
      const newToken=randomBytes(32).toString('hex');
      db.prepare('DELETE FROM sessions WHERE expires<=? OR token=?').run(Date.now(),digest(token));
      db.prepare('INSERT INTO sessions VALUES(?,?,?)').run(digest(newToken),record.id,Date.now()+2592000000);
      res.setHeader('Set-Cookie','session='+newToken+'; HttpOnly; SameSite=Strict; Path=/; Max-Age=2592000'+(process.env.SECURE_COOKIES==='1'?'; Secure':''));
      return json(res,{name:record.name,state:JSON.parse(record.state),rev:record.rev});
    }
    if(req.method==='POST' && path==='/api/logout') {
      db.prepare('DELETE FROM sessions WHERE token=?').run(digest(token));
      res.setHeader('Set-Cookie','session=; Path=/; HttpOnly; SameSite=Strict; Max-Age=0');return json(res,{});
    }
    if(req.method==='PUT' && path==='/api/account') {
      if(!user) throw fail(401,'Sign in again to save.');
      const {state,rev,name}=await body(req);
      if(name!==user.name) throw fail(409,'Account changed. Reload before editing.');
      if(!state || !Array.isArray(state.profile)|| !Array.isArray(state.searches) || !state.saved || !state.tracker) throw fail(400,'Invalid account state');
      const update=db.prepare('UPDATE users SET state=?,rev=rev+1 WHERE id=? AND rev=?').run(JSON.stringify(state),user.id,rev);
      if(!update.changes) throw fail(409,'Account changed elsewhere. Reload before editing.');
      return json(res,{rev:rev+1});
    }
    throw fail(404,'Unknown endpoint');
  } catch(err) { if(!err.status) console.error(err);json(res,{error:err.status?err.message:'Server error'},err.status||500); }
});
const PORT = Number(process.env.PORT || 3000);
const HOST = process.env.RENDER === 'true'
    ? '0.0.0.0'
    : '127.0.0.1';

server.listen(PORT, HOST, () => {
    console.log('TechRadar listening on', server.address());
    startScheduler(sync);
});