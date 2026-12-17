'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const {randomUUID} = require('node:crypto');
const {environment} = require('./Uji-Lokal.cjs');
const {makeHandler, callScript} = require('../functions/rpc.cjs');

function fixture() {
  const env=environment(), db=env.initialize(), gas=env.context;
  gas.ContentService={MimeType:{JSON:'json'},createTextOutput:text=>({text,setMimeType(){return this;}})};
  const key='ab'.repeat(32), url='https://script.google.com/macros/s/test/exec';
  env.props.setProperty('RK_GATEWAY_KEY',key);
  const accounts={
    staff:env.email('staf.marketing'), finance:env.email('finance.demo'), master:env.email('owner.demo'),
    outsider:'unknown@gmail.com'
  };
  let upstream=0;
  async function proxy(endpoint,opts) {
    assert.equal(endpoint,url+'/rpc');assert.equal(opts.redirect,'manual');
    const reply=gas.doPost({pathInfo:'rpc',postData:{contents:opts.body}});
    return Response.json(JSON.parse(reply.text));
  }
  const claims=who=>({email:accounts[who],email_verified:true,exp:Math.floor(Date.now()/1000)+1800,firebase:{sign_in_provider:'google.com'}});
  const handler=makeHandler({verify:async token=>{
    if(token==='anon')return {...claims('staff'),firebase:{sign_in_provider:'anonymous'}};
    if(token==='unverified')return {...claims('staff'),email_verified:false};
    if(!accounts[token])throw Error('Token ditolak');
    return claims(token);
  },config:()=>({key,url}),forward:(...args)=>{upstream++;return callScript(...args,proxy);}});
  async function http(token,action,payload={},room='',extra={}) {
    const req={method:'POST',body:{action,payload,room},get:()=>token?'Bearer '+token:'',is:v=>v==='application/json',...extra};
    const res={code:200,headers:{},set(k,v){this.headers[k]=v;return this;},status(n){this.code=n;return this;},json(body){this.body=body;return this;}};
    await handler(req,res);assert.equal(res.headers['Cache-Control'],'private, no-store');return res;
  }
  async function enter(who) {
    const entry=await http(who,'workspaceEntry');assert.equal(entry.code,200);
    const unit=entry.body.data.gate.units[0];
    if(entry.body.data.gate.required)assert.equal((await http(who,'clockIn',{outlet:unit.id,requestId:randomUUID()})).code,200);
    return entry.body.data;
  }
  return {env,db,gas,http,enter,upstream:()=>upstream,claims,key,url};
}

test('HTTPS ke Sheet memakai identitas Google terverifikasi dan hak ruang dari database', async()=>{
  const f=fixture();
  for(const token of ['', 'revoked','anon','unverified'])assert.ok([401,403].includes((await f.http(token,'workspaceEntry')).code));
  assert.equal(f.upstream(),0);
  assert.equal((await f.http('outsider','workspaceEntry')).code,403);
  const entry=await f.enter('staff');assert.equal(entry.email,f.env.email('staf.marketing'));
  assert.ok(entry.rooms.every(r=>r.id!=='Owner'));
  const denied=await f.http('staff','settings',{email: f.env.email('owner.demo'),role:'Owner'},'Owner');
  assert.notEqual(denied.code,200);assert.match(denied.body.error,/ruang/i);
  assert.equal((await f.http('staff','workspaceEntry',{},'',{body:{action:'workspaceEntry',room:'',payload:{},email:'master@gmail.com'}})).code,400);
  await f.enter('master');assert.equal((await f.http('master','settings',{},'Owner')).code,200);
  const deactivation={kind:'profile',user:'U5',name:'Staf uji',division:'MKT',active:false,requestId:randomUUID()};
  assert.equal((await f.http('master','configure',deactivation,'Owner')).code,200);
  assert.equal((await f.http('staff','workspaceEntry')).code,403);
});
test('dua kali kirim tugas memberi satu ID dan satu tugas, dashboard tetap membaca Sheet yang sama',async()=>{
  const f=fixture();await f.enter('staff');
  const day=f.gas.financeToday_(f.gas.load_(f.db));
  const task={personal:true,outlet:'OUT-01',name:'Konfirmasi check-in',priority:'Normal',start:day,end:day,requestId:randomUUID()};
  const first=await f.http('staff','taskSave',task,'Karyawan');
  assert.equal(first.code,200,first.body.error);
  const retry=await f.http('staff','taskSave',task,'Karyawan');
  assert.equal(retry.body.data.id,first.body.data.id);
  assert.equal(f.gas.load_(f.db).Tasks.filter(t=>t.id===first.body.data.id).length,1);
  const boot=await f.http('staff','bootstrap',{},'Karyawan');assert.equal(boot.body.data.profile.id,'U5');
});
test('permintaan langsung, tanda tangan diubah, kedaluwarsa, dan rute lain ditolak',async()=>{
  const f=fixture();let signed;
  await callScript({url:f.url,key:f.key},f.claims('staff'),{action:'workspaceEntry',payload:{},room:''},async(_,opts)=>{
    signed=JSON.parse(opts.body);return Response.json({ok:true,data:{}});
  });
  function send(packet,path='rpc'){return JSON.parse(f.gas.doPost({pathInfo:path,postData:{contents:JSON.stringify(packet)}}).text);}
  assert.equal(send(signed).ok,true);
  assert.equal(send({body:signed.body,sig:'00'.repeat(32)}).denied,true);
  assert.equal(send({...signed,body:signed.body.replace('staf.marketing','owner.demo')}).denied,true);
  assert.equal(send(signed,'admin').denied,true);
  const stale=JSON.stringify({...JSON.parse(signed.body),issued:Date.now()-120000});
  const sig=require('node:crypto').createHmac('sha256',f.key).update(stale).digest('hex');
  assert.equal(send({body:stale,sig}).denied,true);
  assert.equal(send({email:'master@example.test'}).denied,true);
});
test('pengalihan Google menukar POST menjadi GET tanpa body atau kredensial',async()=>{
  const f=fixture(), req={action:'workspaceEntry',payload:{},room:''};
  let n=0;
  const result=await callScript({url:f.url,key:f.key},f.claims('staff'),req,async(url,opts)=>{
    if(++n===1)return new Response(null,{status:302,headers:{location:'https://script.googleusercontent.com/macros/echo?ticket=local'}});
    assert.equal(opts.method,'GET');assert.equal(opts.body,undefined);assert.equal(opts.headers,undefined);
    return Response.json({ok:true,data:{name:'staf'}});
  });
  assert.equal(result.data.name,'staf');
  await assert.rejects(callScript({url:f.url,key:f.key},f.claims('staff'),req,async()=>new Response(null,{status:302,
    headers:{location:'https://accounts.google.com/'}})),/pengalihan/);
});
