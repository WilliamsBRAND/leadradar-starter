import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {DatabaseSync} from 'node:sqlite';
import app from './dist/server/index.js';

const port = Number(process.env.LEADRADAR_PORT ?? 4689);
const origin = 'http://127.0.0.1:' + port;
const db = new DatabaseSync(process.env.LEADRADAR_TEST==='1'?':memory:':'leadradar.sqlite');
const schema = await readFile(new URL('./drizzle/0000_leadradar.sql',import.meta.url),'utf8');
db.exec(schema.replaceAll('CREATE TABLE ','CREATE TABLE IF NOT EXISTS '));
const attribution = await readFile(new URL('./drizzle/0001_portfolio_attribution.sql',import.meta.url),'utf8');
db.exec(attribution.replaceAll('CREATE TABLE ','CREATE TABLE IF NOT EXISTS '));
const sends = await readFile(new URL('./drizzle/0002_confirmed_sends.sql',import.meta.url),'utf8');
db.exec(sends.replaceAll('CREATE TABLE ','CREATE TABLE IF NOT EXISTS '));
db.exec(await readFile(new URL('./drizzle/0004_sequence_copy.sql',import.meta.url),'utf8'));
const delivery = await readFile(new URL('./drizzle/0003_delivery_notices.sql',import.meta.url),'utf8');
db.exec(delivery.replaceAll('CREATE TABLE ','CREATE TABLE IF NOT EXISTS '));
for(const table of ['confirmed_sends','delivery_notices']){
  if(!db.prepare('PRAGMA table_info('+table+')').all().some(column=>column.name==='workspace')){
    db.exec("ALTER TABLE "+table+" ADD COLUMN workspace TEXT NOT NULL DEFAULT 'gtm-agencies'");
  }
}
db.exec(await readFile(new URL('./drizzle/0006_gmail_replies.sql',import.meta.url),'utf8'));
const DB = {async batch(items){return Promise.all(items.map(async item=>({meta:await item.run()})))},prepare(sql) {
  const statement = db.prepare(sql);
  let bindings = [];
  return {bind(...values) { bindings = values; return this; },
    async first() { return statement.get(...bindings); },
    async all() { return {results:statement.all(...bindings)}; },
    async run() { return statement.run(...bindings); }};
}};
createServer(async (incoming,outgoing) => {
  if (incoming.headers.host !== '127.0.0.1:' + port) {
    outgoing.writeHead(403).end();
    return;
  }
  if(incoming.method!=='GET'&&incoming.headers.origin!==origin&&incoming.url.split('?')[0]!=='/api/send-events'){outgoing.writeHead(403).end();return}
  const headers = new Headers(incoming.headers);
  headers.set('oai-authenticated-user-id','local-owner');
  const method = incoming.method;
  const init = {headers,method};
  if (method !== 'GET' && method !== 'HEAD') {
    init.body = incoming;
    init.duplex = 'half';
  }
  try {
    const response = await app.fetch(new Request(origin + incoming.url,init),{DB,SEND_SYNC_KEY:process.env.SEND_SYNC_KEY});
    outgoing.writeHead(response.status,Object.fromEntries(response.headers));
    outgoing.end(Buffer.from(await response.arrayBuffer()));
  } catch {
    outgoing.writeHead(500).end('LeadRadar preview failed.');
  }
}).listen(port,'127.0.0.1',()=>console.log(origin));


