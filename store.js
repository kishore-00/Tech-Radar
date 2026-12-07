import { DatabaseSync } from 'node:sqlite';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';

export function openStore(directory) {
  mkdirSync(directory, {recursive:true});
  const db = new DatabaseSync(join(directory, 'techradar.sqlite'));
  db.exec(`PRAGMA journal_mode=WAL;
    PRAGMA foreign_keys=ON;
    CREATE TABLE IF NOT EXISTS boards (id TEXT PRIMARY KEY, checked INTEGER, success INTEGER, error TEXT);
    CREATE TABLE IF NOT EXISTS jobs (id TEXT PRIMARY KEY, board TEXT, payload TEXT, first_seen INTEGER, active INTEGER);
    CREATE TABLE IF NOT EXISTS runs (id INTEGER PRIMARY KEY, started INTEGER, finished INTEGER, succeeded INTEGER);
    CREATE TABLE IF NOT EXISTS revisions (seq INTEGER PRIMARY KEY, at INTEGER, details TEXT);
    CREATE INDEX IF NOT EXISTS revisions_date ON revisions(at);
    CREATE INDEX IF NOT EXISTS jobs_active ON jobs(active,board);
    CREATE TABLE IF NOT EXISTS verification(url TEXT PRIMARY KEY,checked INTEGER,status TEXT,code INTEGER);
    CREATE TABLE IF NOT EXISTS ingestion(run INTEGER,board TEXT,attempts INTEGER,received INTEGER,finished INTEGER,error TEXT,PRIMARY KEY(run,board));
    CREATE TABLE IF NOT EXISTS users (id INTEGER PRIMARY KEY, name TEXT UNIQUE COLLATE NOCASE, hash TEXT, salt TEXT, state TEXT DEFAULT '{}', rev INTEGER DEFAULT 0);
    CREATE TABLE IF NOT EXISTS sessions (token TEXT PRIMARY KEY, user INTEGER REFERENCES users(id), expires INTEGER);
  `);
  return db;
}

export function commitBoard(db, id, jobs, now) {
  db.exec('BEGIN IMMEDIATE');
  try {
    const before=new Map(db.prepare('SELECT id,payload FROM jobs WHERE board=? AND active=1').all(id).map(r=>[r.id,JSON.parse(r.payload)]));
    const changed=db.prepare('INSERT INTO revisions(at,details) VALUES(?,?)');
    function record(job,message){changed.run(now,JSON.stringify({id:job.id,title:job.title,reference:job.reference || '',districts:job.districts || [],message,url:job.url}));}
    for(const job of jobs){
      const old=before.get(job.id);before.delete(job.id);
      if(!old)continue;
      if(old.deadline!==job.deadline) record(job,'Deadline changed from '+(old.deadline || 'Unspecified')+' to '+(job.deadline || 'Unspecified'));
      else if(job.category==='Government recruitment' && ['url','title','description','reference'].some(k=>old[k]!==job[k])) record(job,'Official notice updated');
    }
    for(const old of before.values()) if(old.category==='Government recruitment')record(old,'Removed from the active recruitment list');
    db.prepare('DELETE FROM revisions WHERE at < ?').run(now-90*86400000);
    db.prepare('UPDATE jobs SET active=0 WHERE board=?').run(id);
    const save = db.prepare(`INSERT INTO jobs VALUES(?,?,?,?,1)
      ON CONFLICT(id) DO UPDATE SET payload=excluded.payload, active=1`);
    for (const job of jobs) save.run(job.id,id,JSON.stringify(job),now);
    db.prepare(`INSERT INTO boards VALUES(?,?,?,NULL) ON CONFLICT(id) DO UPDATE SET
      checked=excluded.checked,success=excluded.success,error=NULL`).run(id,now,now);
    db.exec('COMMIT');
  } catch (e) { db.exec('ROLLBACK'); throw e; }
}
