import {createServer} from 'node:http';
import {readFileSync,mkdirSync} from 'node:fs';
import {DatabaseSync} from 'node:sqlite';
import {fileURLToPath} from 'node:url';
import {Readable} from 'node:stream';
import worker from '../cloudflare/worker.js';

const localhost='http://127.0.0.1:8787';
const dataDir=new URL('../.local-data/',import.meta.url);
mkdirSync(dataDir,{recursive:true,mode:0o700});
const db=new DatabaseSync(fileURLToPath(new URL('frazeo.sqlite',dataDir)));
db.exec('PRAGMA foreign_keys=ON; PRAGMA busy_timeout=4000;');
if(!db.prepare("SELECT name FROM sqlite_master WHERE name='users'").get()) {
  db.exec('BEGIN IMMEDIATE');
  for(const file of ['install.sql','accounts.sql']) db.exec(readFileSync(new URL('../cloudflare/'+file,import.meta.url),'utf8'));
  db.exec('COMMIT');
}
db.exec(readFileSync(new URL('../cloudflare/upgrade-50.sql',import.meta.url),'utf8'));
const DB={
  prepare(sql) {
    return {bind(...args) {
      const statement=db.prepare(sql);
      return {first:async()=>statement.get(...args),all:async()=>({results:statement.all(...args)}),run:async()=>({meta:statement.run(...args)})};
    }};
  },
  async batch(statements) {
    db.exec('BEGIN IMMEDIATE');
    try {
      const results=[];
      for(const statement of statements) results.push(await statement.run());
      db.exec('COMMIT');
      return results;
    } catch(error) {db.exec('ROLLBACK');throw error;}
  }
};
const env={SITE_ORIGIN:localhost,DB};
const types={html:'text/html; charset=utf-8',js:'text/javascript; charset=utf-8',css:'text/css; charset=utf-8',json:'application/json; charset=utf-8',webp:'image/webp'};
createServer(async(req,res)=>{
  try {
    const url=new URL(req.url,localhost);
    const name=url.pathname;
    if(name.startsWith('/api/')) {
      const init={method:req.method,headers:req.headers};
      if(!['GET','HEAD'].includes(req.method)) Object.assign(init,{body:Readable.toWeb(req),duplex:'half'});
      const response=await worker.fetch(new Request(localhost+name.slice(4)+url.search,init),env);
      res.writeHead(response.status,Object.fromEntries(response.headers));
      res.end(Buffer.from(await response.arrayBuffer()));
      return;
    }
    const path=name==='/'?'/index.html':name;
    if(!/^\/(?:assets\/)?[a-z0-9-]+\.(html|js|json|css|webp)$/.test(path)) {res.writeHead(404).end();return;}
    let content=readFileSync(new URL('..'+path,import.meta.url));
    if(path==='/assets/api.js') content=content.toString().replace("AI_API_URL = ''","AI_API_URL = location.origin + '/api'");
    res.writeHead(200,{'Content-Type':types[path.split('.').at(-1)],'Cache-Control':'no-store'}).end(content);
  } catch(error) {res.writeHead(error.code==='ENOENT'?404:500).end();}
}).listen(8787,'127.0.0.1',()=>console.log('ФразеоLab · '+localhost+'/'));
