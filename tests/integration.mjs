import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import worker from '../cloudflare/worker.js';
const db=new DatabaseSync(':memory:');
db.exec(readFileSync(new URL('../cloudflare/install.sql',import.meta.url),'utf8'));
const env={SITE_ORIGIN:'https://example.invalid',DB:{
  prepare(sql){return {bind(...args){const statement=db.prepare(sql);return {first:async()=>statement.get(...args),all:async()=>({results:statement.all(...args)}),run:async()=>({meta:statement.run(...args)})};}};}
}};
const call=async(path,headers={})=>worker.fetch(new Request('https://worker.invalid'+path,{headers}),env);
assert.equal(db.prepare('SELECT COUNT(*) AS n FROM phrases').get().n,50);
assert.equal(db.prepare("SELECT COUNT(*) AS n FROM tasks WHERE stage=''").get().n,250);
for(const stage of ['before','after']) assert.equal(db.prepare('SELECT SUM(points) AS n FROM tasks WHERE stage=?').get(stage).n,20);
let response=await call('/catalog');
assert.equal(response.status,200);
assert.equal((await response.json()).total,50);
response=await call('/catalog?q='+encodeURIComponent('с полуслова'));
assert.equal((await response.json()).total,1);
assert.equal((await call('/teacher/results')).status,401);
assert.equal((await call('/catalog',{Origin:'https://denied.invalid'})).status,403);
assert.equal((await call('/catalog',{Origin:env.SITE_ORIGIN})).headers.get('Access-Control-Allow-Origin'),env.SITE_ORIGIN);
console.log('Seed counts, diagnostic maxima, catalog, authentication and CORS passed.');
