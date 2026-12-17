// Node.js 22+. Dari akar repo, jalankan npm test.
// Semua layanan Google disimulasikan. Tidak memakai kredensial dan tidak menyentuh Google Drive.
'use strict';
const {spawnSync}=require('node:child_process');
const nativeRequire=require;
function loadEmulator(){
  const module={exports:{}};
// Adapter uji lokal. Kode akuntansi, otorisasi, RPC, dan pembentukan batch berasal dari apps/.
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const crypto = require('node:crypto');
const assert = require('node:assert/strict');
const apps = path.join(__dirname,'../apps-script');
function environment() {
  const books = new Map(), files = new Map(), folders = new Map(), properties = {};
  let activeBook = null;
  const owner = 'pemilik@contoh.test';
  let locked = false, actor = 'pemilik@contoh.test', injectedFailure = false;
  const id = () => crypto.randomUUID();
  function newBook(key=id()){
    books.set(key,[{sheetId:0,title:'Sheet1',rows:[]}]); return key;
  }
  function metadata(b){return b.map(({sheetId,title})=>({properties:{sheetId,title}}));}
  const spreadsheets = {
    get(key) { return {sheets:metadata(books.get(key))}; },
    Values:{batchGet(key,{ranges}) {
      return {valueRanges:ranges.map(n=>{
        const tab=books.get(key).find(t=>t.title===n.replaceAll("'",""));
        assert.ok(tab,'Tab '+n);return {values:structuredClone(tab.rows)};
      })};
    }},
    batchUpdate({requests},key){
      const copy=structuredClone(books.get(key));
      for(const request of requests){
        if(request.repeatCell)continue;
        if(request.addSheet){copy.push({...request.addSheet.properties,rows:[]});continue;}
        const op=request.appendCells||request.updateCells,sheetId=op.sheetId??op.start.sheetId;
        assert.equal(op.fields,'userEnteredValue');
        const tab=copy.find(t=>t.sheetId===sheetId);
        const rows=op.rows.map(row=>row.values.map(cell=>{
          const [type,v]=Object.entries(cell.userEnteredValue)[0];
          assert.ok(['numberValue','stringValue','boolValue'].includes(type),'Literal typed cell');
          return v;
        }));
        if(request.appendCells)tab.rows.push(...rows);
        else rows.forEach((r,i)=>tab.rows[op.start.rowIndex+i]=r);
        if(injectedFailure){injectedFailure=false;throw new Error('Simulasi batch ditolak');}
      }
      books.set(key,copy);
    }
  };
  const priv={getOwner:()=>({getEmail:()=>owner}),getSharingAccess:()=>'PRIVATE',getEditors:()=>[],getViewers:()=>[]};
  const drive={
    Access:{PRIVATE:'PRIVATE'},createFolder(){
      const key=id(),items=new Map(),f={...priv,getId:()=>key,getFilesByName(n){
        const match=Array.from(items.values()).find(file=>file.name===n);return {hasNext:()=>!!match,next:()=>match};
      },createFile(blob){
        const k=id();files.set(k,blob);const file={name:blob.name,getId:()=>k,setTrashed:()=>{items.delete(k);files.delete(k);}};items.set(k,file);return file;
      }};
      folders.set(key,f);return f;
    },
    getFolderById:k=>folders.get(k),getFileById:k=>books.has(k)?{...priv,getMimeType:()=>'sheet',getOwner:()=>({getEmail:()=>owner})}:{getBlob:()=>({getBytes:()=>files.get(k).bytes})}
  };
  const props={getProperties:()=>({...properties}),getProperty:k=>properties[k]||null,setProperty:(k,v)=>{properties[k]=v;},deleteProperty:k=>{delete properties[k];},setProperties:o=>Object.assign(properties,o)};
  const globals={
    console,Sheets:{Spreadsheets:spreadsheets},DriveApp:drive,MimeType:{GOOGLE_SHEETS:'sheet'},
    PropertiesService:{getScriptProperties:()=>props},
    SpreadsheetApp:{getActiveSpreadsheet:()=>activeBook?{getId:()=>activeBook,getName:()=>'Perusahaan Uji'}:null,create:()=>{const k=newBook();return {getId:()=>k,getUrl:()=>'local:'+k};}},
    Session:{getActiveUser:()=>({getEmail:()=>actor})},
    LockService:{getScriptLock:()=>({tryLock:()=>{if(locked)return false;locked=true;return true;},releaseLock:()=>{locked=false;}})},
    Utilities:{getUuid:id,formatDate:(d,tz,pat)=>pat.includes('HH')?new Intl.DateTimeFormat('sv-SE',{timeZone:tz,dateStyle:'short',timeStyle:'short'}).format(d).replace(' ','T'):new Intl.DateTimeFormat('sv-SE',{timeZone:tz}).format(d),
      DigestAlgorithm:{SHA_256:'sha256'},Charset:{UTF_8:'utf8'},
      computeHmacSha256Signature:(raw,key)=>Array.from(crypto.createHmac('sha256',key).update(raw).digest()),
      computeDigest:(alg,data)=>Array.from(crypto.createHash(alg).update(data).digest()),
      base64EncodeWebSafe:b=>Buffer.from(b).toString('base64url'),base64Encode:b=>Buffer.from(b).toString('base64'),
      base64Decode:s=>Array.from(Buffer.from(s,'base64')),newBlob:(bytes,mime,name)=>({bytes,mime,name,getBytes:()=>Buffer.from(bytes)})}
  };
  globals.HtmlService={createHtmlOutputFromFile:n=>({content:fs.readFileSync(path.join(apps,n+'.html'),'utf8'),setTitle(){return this;},addMetaTag(){return this;}})};
  const context=vm.createContext(globals);
  for(const file of ['Database.gs','Backend.gs'])vm.runInContext(fs.readFileSync(path.join(apps,file),'utf8'),context,{filename:file});
  const names=['owner.demo','finance.demo','hr.demo','kepala.marketing','staf.marketing','staf.operasional'];
  const email=name=>name==='owner.demo'?owner:name+'@contoh.test';
  const tokens=new Map();
  function loginAs(name){actor=email(name);const t=context.mulaiLogin().token;tokens.set(t,actor);return t;}
  props.setProperty('RK_REIMBURSE_FOLDER','folder-uji-nota');
  const notesFolder=vm.runInContext('INSTALL.reimburseFolder',context);
  folders.set(notesFolder,drive.createFolder());
  function testCall(token,action,p={},room){
    const entry=context.api('workspaceEntry',{},token);
    if(entry.gate.required)context.api('clockIn',{outlet:entry.gate.units[0].id,requestId:id()},token);
    const preferred=entry.rooms.find(r=>r.role!=='Karyawan')||entry.rooms[0];
    return context.api(action,p,token,room||preferred.id);
  }
  function callAs(token,action,p={},room){actor=tokens.get(token);return testCall(token,action,p,room);}
  return {context,books,props,apps,newBook,names,email,loginAs,callAs,testCall,notesFolder,folders,files,setBook:key=>{activeBook=key;},fault:()=>{injectedFailure=true;},setActor:v=>{actor=v;},initialize(){
    const key=newBook();activeBook=key;
    context.installTables_(key,owner,'Perusahaan Uji','Asia/Jakarta',true);
    props.setProperty('RK_AUTH',JSON.stringify({owner,mode:'google',accounts:Object.fromEntries(names.map(n=>[n,email(n)]))}));
    context.pasangRuangKerja();return key;
  }};
}
module.exports={environment};

  return module.exports;
}
const emulator=loadEmulator();
const suites={
'gmail-pribadi':function(require){
  const A=require('node:assert/strict'), crypto=require('node:crypto');
  const e=require('./emulator.cjs').environment(), g=e.context, book=e.initialize();
  const owner='master.uji@gmail.com', staff='staf.uji@gmail.com';
  e.props.setProperty('RK_WORKSPACE_OWNER',owner);
  const db=g.load_(book);
  const loginRows = e.books.get(book).find(t=>t.title==='WorkspaceLogins').rows;
  loginRows.find(row => row[0] === e.email('owner.demo'))[0] = owner;
  // Emulasikan profil lama dengan tugas historis dan belum terhubung ke alamat Google.
  const old=db.Users.find(u=>u.username==='staf.marketing');
  const link=db.WorkspaceLogins.find(l=>l.user===old.id);
  loginRows.splice(link._row,1);
  e.setActor(owner);
  const master=g.mulaiLogin().token;
  const set=p=>e.testCall(master,'configure',{requestId:crypto.randomUUID(),...p},'Owner');
  A.equal(set({kind:'linkEmail',user:old.id,email:staff.toUpperCase()}).id,old.id);
  A.throws(()=>set({kind:'linkEmail',user:'U3',email:staff}),/terdaftar/);
  const second=set({kind:'employee',email:'rekan.uji@gmail.com',name:'Rekan',division:'OPS',outlet:'OUT-01',role:'Karyawan'});
  A.notEqual(second.id,old.id);
  e.setActor('');
  A.throws(()=>g.mulaiLogin(),/Login Gmail belum disiapkan/);
  const cache=new Map();let binding='tab-staf', calls=0;
  g.Session.getTemporaryActiveUserKey=()=>binding;
  g.CacheService={getScriptCache:()=>({get:k=>cache.get(k)||null,put:(k,v)=>cache.set(k,v),remove:k=>cache.delete(k)})};
  g.HtmlService.createHtmlOutput=content=>({content,setTitle(){return this;}});
  const redirect='https://script.google.com/macros/s/test-only/exec', client='local.apps.googleusercontent.com';
  e.props.setProperty('GOOGLE_LOGIN_JSON',JSON.stringify({web:{client_id:client,client_secret:'test-only',redirect_uris:[redirect]}}));
  let grant,who,verified=true;
  const response=obj=>({getResponseCode:()=>200,getContentText:()=>JSON.stringify(obj)});
  g.UrlFetchApp={fetch:(url,args)=>{
    calls++;
    if(url==='https://oauth2.googleapis.com/token'){
      const q=new URL(grant.url).searchParams;
      A.equal(q.get('scope'),'openid email');A.equal(q.get('redirect_uri'),redirect);
      A.equal(args.payload.redirect_uri,redirect);A.equal(args.payload.client_id,client);A.equal(args.payload.code,'test-code');
      A.equal(crypto.createHash('sha256').update(args.payload.code_verifier).digest('base64url'),q.get('code_challenge'));
      return response({access_token:'test-access'});
    }
    A.equal(url,'https://openidconnect.googleapis.com/v1/userinfo');A.equal(args.headers.Authorization,'Bearer test-access');
    return response({sub:'123',email:who,email_verified:verified});
  }};
  const start=()=>{grant=g.mulaiLogin();A.equal(grant.mode,'choose');A.ok(!grant.url.includes(grant.ticket));};
  const callback=()=>g.legacyGooglePage_({parameter:{code:'test-code',state:grant.state}}).content;
  const finish=()=>g.lanjutLoginGoogle(grant.state,grant.ticket);
  who=staff;start();
  A.equal(finish().mode,'pending');A.throws(()=>g.lanjutLoginGoogle(grant.state,'x'.repeat(72)),/tidak valid/);
  binding='browser-lain';A.match(callback(),/belum selesai/);A.throws(finish,/profil Google berbeda/);A.equal(calls,0);
  binding='tab-staf';A.match(callback(),/sudah diverifikasi/);A.equal(calls,2);
  A.match(callback(),/belum selesai/);A.equal(calls,2);
  const token=finish().token;A.throws(finish,/berakhir/);
  const entry=g.api('workspaceEntry',{},token);
  A.equal(entry.email,staff);A.deepEqual(Array.from(entry.rooms,r=>r.id).sort(),['Karyawan','div/MKT'].sort());
  A.throws(()=>g.api('settings',{},token,'Owner'));
  e.setActor(owner);A.throws(()=>g.api('workspaceEntry',{},token),/SESI/);e.setActor('');
  binding='browser-lain';A.throws(()=>g.api('workspaceEntry',{},token),/SESI/);
  binding='tab-staf';g.keluarAkun(token);A.throws(()=>g.api('workspaceEntry',{},token),/SESI/);
  who='asing.uji@gmail.com';start();callback();A.throws(finish,/Akses ditolak/);
  who=staff;verified=false;start();A.match(callback(),/belum selesai/);A.throws(finish,/Verifikasi/);
  verified=true;start();const key='rk-google-'+grant.state;
  cache.set(key,JSON.stringify({...JSON.parse(cache.get(key)),expires:Date.now()-1}));A.throws(finish,/berakhir/);
  start();A.match(g.legacyGooglePage_({parameter:{state:grant.state,error:'access_denied'}}).content,/belum selesai/);A.throws(finish,/Verifikasi/);
  e.setActor(owner);set({kind:'profile',user:old.id,division:'MKT',name:'Staf',active:false});
  e.setActor('');start();callback();A.throws(finish,/nonaktif/);
  console.log('PASS · Gmail Master, profil lama & baru, OAuth ketika Session kosong, scope, akun asing/nonaktif, masa berlaku, pembatalan, logout dan isolasi sesi.');
},
'wiki-dan-jadwal':function(require){
  const A=require('node:assert/strict'),{randomUUID}=require('node:crypto');
  const e=require('./emulator.cjs').environment(),book=e.initialize(),g=e.context;
  const staff=e.loginAs('staf.marketing'),other=e.loginAs('staf.operasional'),hr=e.loginAs('hr.demo'),master=e.loginAs('owner.demo'),fin=e.loginAs('finance.demo');
  const call=(t,room,a,p={})=>e.callAs(t,a,p,room);
  const write=(t,room,a,p)=>call(t,room,a,{requestId:randomUUID(),...p});
  const list=(t,room,p={})=>call(t,room,'wikiList',p);
  const k='Karyawan',r='Owner',url='https://docs.google.com/spreadsheets/d/1AbC_2/edit?resourcekey=0-test#gid=12';
  const vals={title:'Budget mitra',url,audience:'selected',readers:['U3','U2']};
  for(const value of ['https://drive.google.com/drive/u/0/folders/abc','https://drive.google.com/open?id=f_2','https://docs.google.com/forms/d/e/abc/viewform','https://docs.google.com/document/d/abc/edit','https://drive.google.com/file/d/abc/view',url])A.equal(g.wikiUrl_(value),value);
  for(const value of ['https://contoh.test/file','https://drive.google.com.evil.test/a','https://docs.google.com/document/d/a/../../../url?q=x','http://drive.google.com/open?id=A','https://drive.google.com/settings'])A.throws(()=>g.wikiUrl_(value));
  A.ok(call(staff,k,'wikiPeople').some(person=>person.id==='U3'));
  A.throws(()=>write(staff,k,'wikiSave',{...vals,readers:[]}),/minimal/);
  A.throws(()=>write(staff,k,'wikiSave',{...vals,readers:['tidak-ada']}),/terdaftar/);
  const req={...vals,requestId:randomUUID()},first=call(staff,k,'wikiSave',req);
  A.equal(call(staff,k,'wikiSave',req).id,first.id);
  A.equal(list(fin,'Finance',{search:'BUDGET'}).count,1);
  A.equal(call(hr,'HR','wikiDetail',{id:first.id}).url,url);
  A.equal(list(master,r).count,0);A.equal(list(other,k).count,0);
  A.throws(()=>call(master,r,'wikiDetail',first),/tidak tersedia/);
  A.throws(()=>write(hr,'HR','wikiDelete',first),/penambah/);
  A.throws(()=>write(fin,'Finance','wikiSave',{...vals,...first,author:'U2'}),/penambah/);
  const edited=write(staff,k,'wikiSave',{...vals,...first,readers:['U2']});
  A.equal(list(hr,'HR',{search:'mitra'}).count,0);A.throws(()=>call(hr,'HR','wikiDetail',first),/tidak tersedia/);
  A.throws(()=>write(staff,k,'wikiDelete',first),/Versi/);
  const shared=write(staff,k,'wikiSave',{...vals,...edited,audience:'all',url:'https://drive.google.com/file/d/abc/view'});
  A.equal(list(other,k).count,1);A.equal(list(master,r).rows[0].editable,false);
  const reader=write(master,r,'configure',{kind:'employee',role:'Viewer',name:'Pembaca',outlet:'OUT-01',division:'OPS',email:'pembaca@contoh.test'});
  e.setActor('pembaca@contoh.test');const viewer=g.mulaiLogin().token;
  A.equal(e.testCall(viewer,'wikiDetail',shared,'Viewer').editable,false);
  A.throws(()=>e.testCall(viewer,'wikiSave',{...vals,requestId:randomUUID()},'Viewer'),/membaca/);
  A.ok(reader.id);
  const rm={...shared,requestId:randomUUID()};
  A.equal(call(staff,k,'wikiDelete',rm).id,call(staff,k,'wikiDelete',rm).id);
  A.equal(list(staff,k).count,0);A.throws(()=>call(other,k,'wikiDetail',shared),/tersedia/);
  const row=g.load_(book).WikiDocuments[0];A.ok(row.deletedAt);A.equal(row.url,'');A.equal(g.load_(book).WikiDocuments.length,1);
  const schedule={kind:'schedule',workStart:'09:00',workEnd:'17:00',previous:{workStart:'',workEnd:''}};
  A.throws(()=>write(hr,'HR','configure',schedule),/ditolak/);
  write(master,r,'configure',schedule);
  let settings=call(master,r,'settings');A.equal(settings.workEnd,'17:00');
  A.throws(()=>write(master,r,'configure',{...schedule,workEnd:'18:00'}),/berubah/);
  A.throws(()=>write(master,r,'configure',{...schedule,workEnd:'09:00'}),/berbeda/);
  A.throws(()=>write(master,r,'configure',{...schedule,workEnd:'27:08'}),/format/);
  write(master,r,'configure',{kind:'company',name:'Vilacation uji',timezone:'Asia/Jakarta'});
  settings=call(master,r,'settings');A.equal(settings.workStart,'09:00');A.equal(settings.workEnd,'17:00');
  e.setActor(e.email('owner.demo'));g.pasangRuangKerja();
  A.equal(list(other,k).count,0);A.equal(call(master,r,'settings').workEnd,'17:00');
  console.log('PASS · Wiki publik/terpilih, ganti penerima, hak pengirim dan Viewer, ulang klik, penghapusan, serta pengaturan jadwal khusus Master.');
},
'notifikasi': function(require){
  const A=require('node:assert/strict'),{randomUUID}=require('node:crypto');
  const e=require('./emulator.cjs').environment(),id=e.initialize(),g=e.context;
  const hr=e.loginAs('hr.demo'),staf=e.loginAs('staf.marketing'),rekan=e.loginAs('staf.operasional'),fin=e.loginAs('finance.demo');
  const call=(token,room,action,p={})=>e.callAs(token,action,p,room);
  const write=(token,room,action,p)=>call(token,room,action,{...p,requestId:randomUUID()});
  const inbox=(t,room)=>call(t,room,'notifications').rows;
  const ack=(t,room,key)=>call(t,room,'readNotification',{key});
  const find=(t,room,prefix)=>inbox(t,room).find(n=>n.key.startsWith(prefix));
  const today=g.financeToday_(g.load_(id));
  g.serve_(id,'U1','configure',{requestId:randomUUID(),kind:'company',name:'Uji',timezone:'Asia/Jakarta',workStart:'',workEnd:'00:00'},'');
  const k='Karyawan',shift=call(staf,k,'workOptions').open.id;
  const remind=find(staf,k,'shift-end/');
  A.equal(remind.target,shift);A.equal(remind.unread,true);
  A.equal(ack(staf,k,remind.key).rows.find(n=>n.key===remind.key).unread,false);
  ack(staf,k,remind.key);
  A.equal(g.load_(id).NoticeReads.filter(r=>r.event===remind.key).length,1);
  A.throws(()=>ack(rekan,k,remind.key),/ditangani|akses/);
  write(staf,k,'startOvertime',{id:shift});A.ok(!find(staf,k,'shift-end/'));
  write(staf,k,'clockOut',{id:shift,withOvertime:true});
  const pending=find(hr,'HR','ot-review/');A.equal(pending.target,shift);
  A.ok(!find(hr,k,'ot-review/'));A.throws(()=>ack(staf,k,pending.key),/ditangani|akses/);
  write(hr,'HR','reviewOvertime',{id:shift,decision:'Disetujui'});
  A.ok(!find(hr,'HR','ot-review/'));const result=find(staf,k,'ot-result/');
  A.match(result.title,/disetujui/);ack(staf,k,result.key);
  A.equal(find(e.loginAs('staf.marketing'),k,'ot-result/').unread,false);
  const task=write(staf,k,'taskSave',{personal:true,outlet:'OUT-01',name:'Periksa nota',priority:'Normal',start:today,end:today}).id;
  const request=(reviewer,version)=>write(staf,k,'taskUpdate',{id:task,version,reviewer,work:'Mohon periksa',status:'Perlu Review'});
  request('U2',1);const review=find(fin,'Finance','task-review/');A.equal(review.target,task);
  A.ok(!find(fin,k,'task-review/'));A.ok(!find(hr,'HR','task-review/'));
  request('U3',2);A.throws(()=>ack(fin,'Finance',review.key),/ditangani|akses/);
  A.equal(find(hr,'HR','task-review/').target,task);
  write(hr,'HR','taskDecision',{id:task,version:3,decision:'Perlu Revisi',feedback:'Perjelas nota'});
  A.match(find(staf,k,'task-result/').title,/revisi/);
  const claim=write(staf,k,'claimSave',{outlet:'OUT-01',purpose:'Kunjungan',description:'Kunjungan vila',eventDate:today,file:g.testFile_(),lines:[{date:today,note:'Parkir',amount:5000,category:'TRANSPORT'}]});
  A.ok(!find(hr,'HR','claim-action/'));
  const submitted=write(staf,k,'claimSubmit',claim);
  A.equal(find(hr,'HR','claim-action/').target,claim.id);
  A.ok(!find(fin,'Finance','claim-action/'));A.ok(!find(rekan,k,'claim-result/'));
  const approved=write(hr,'HR','claimReview',{...submitted,decision:'Disetujui HR'});
  A.match(find(staf,k,'claim-result/').title,/disetujui/);
  A.match(find(fin,'Finance','claim-action/').title,/dibukukan/);
  const accrued=write(fin,'Finance','claimAccrue',{...approved,date:today});
  A.match(find(fin,'Finance','claim-action/').title,/dibayar/);
  write(fin,'Finance','claimPay',{...accrued,date:today,reference:'NOTIF-UJI',wallet:'BANK'});
  A.ok(inbox(staf,k).some(n=>n.title==='Reimburse dibayar'));A.ok(!find(fin,'Finance','claim-action/'));
  const start=g.otaDue_(today,-3);
  const booking=write(fin,'Finance','otaReceive',{number:'NOTIF-OTA',customer:'Uji',date:start,expected:start,outlet:'OUT-01',gross:1000000,wallet:'MONETA',reference:'UJI-N-IN',
    shares:[{name:'Vila Uji',kind:'Vila',amount:750000,delay:3},{name:'Add-on Uji',kind:'Merchant',amount:100000,delay:5}]}).id;
  A.ok(!find(fin,'Finance','payout/'));
  const detail=()=>call(fin,'Finance','otaDetail',{booking});
  write(fin,'Finance','otaCheckout',{booking,version:detail().booking.version,date:start});
  const due=find(fin,'Finance','payout/');A.equal(due.target,booking);A.match(due.title,/Vila Uji.*hari ini/);
  A.ok(!find(fin,k,'payout/'));A.ok(!find(hr,'HR','payout/'));
  const share=detail().shares.find(s=>s.kind==='Vila');
  const pay=(amount,reference)=>write(fin,'Finance','otaPayout',{share:share.id,version:detail().booking.version,wallet:'MONETA',reference,date:today,amount});
  pay(250000,'NOTIF-P1');A.match(find(fin,'Finance','payout/').detail,/500.000/);
  pay(500000,'NOTIF-P2');A.ok(!find(fin,'Finance','payout/'));
  const page=g.noticesPage_(Array.from({length:14},(_,i)=>({unread:i%2===0})),2);
  A.equal(page.rows.length,2);A.equal(page.unread,7);
  console.log('PASS · Lonceng per ruang, jam pulang, keputusan lembur, pengalihan pemeriksa, alur reimburse, paginasi dan tanda baca per akun.');
},
'lembur': function(require){
  const A=require('node:assert/strict'),vm=require('node:vm'),{randomUUID}=require('node:crypto');
  const e=require('./emulator.cjs').environment(),book=e.initialize(),g=e.context;
  const clock=t=>{g.testNow=Date.parse(t);};
  vm.runInContext('const NativeClock=Date; Date=class extends NativeClock {constructor(...args){super(...(args.length?args:[testNow]));}static now(){return testNow;}}',g);
  clock('2026-12-16T01:00:00Z');
  const send=(who,act,p={})=>g.serve_(book,who,act,{requestId:randomUUID(),...p},e.props.getProperty('EVIDENCE'));
  const schedule=(start,end)=>send('U1','configure',{kind:'company',name:'Uji',timezone:'Asia/Jakarta',workStart:start,workEnd:end});
  const shift=()=>send('U5','clockIn',{outlet:'OUT-01'}).id;
  const lookup=id=>send('U5','workDetail',{kind:'attendance',id}).row;
  const monthly=()=>send('U3','workList',{kind:'attendance',monthly:true,user:'U5'}).rows[0];
  const legacy=shift();
  A.throws(()=>send('U5','startOvertime',{id:legacy}),/jam pulang standar/);
  schedule('09:00','17:00');
  A.throws(()=>send('U5','startOvertime',{id:legacy,start:'2026-01-01'}),/setelah jam pulang/);
  clock('2026-12-16T10:12:00Z');
  send('U5','clockOut',{id:legacy});A.equal(lookup(legacy).overtimeMinutes,0);
  clock('2026-12-17T01:00:00Z');const id=shift();
  schedule('09:00','15:00'); // Shift yang sudah dimulai menyimpan jadwal awal.
  clock('2026-12-17T09:59:59Z');A.throws(()=>send('U5','startOvertime',{id}),/setelah jam pulang/);
  clock('2026-12-17T10:05:00Z');
  A.throws(()=>send('U6','startOvertime',{id}),/ditolak/i);
  const request={id,requestId:randomUUID(),start:'2020-01-01T00:00:00Z'};
  send('U5','startOvertime',request);clock('2026-12-17T10:06:00Z');send('U5','startOvertime',request);send('U5','startOvertime',{id});
  A.equal(lookup(id).overtimeStart,'2026-12-17T10:05:00.000Z');
  A.throws(()=>send('U5','clockOut',{id,withOvertime:false}),/berubah/);
  A.throws(()=>send('U3','reviewOvertime',{id,decision:'Disetujui'}),/belum selesai/);
  clock('2026-12-17T11:35:00Z');send('U5','clockOut',{id,withOvertime:true,end:'2027-01-01'});send('U5','clockOut',{id});
  A.equal(lookup(id).overtimeMinutes,90);A.equal(lookup(id).originalOut,'2026-12-17T11:35:00.000Z');
  A.equal(monthly().approvedOvertimeMinutes,0);A.equal(monthly().overtimeMinutes,90);
  A.throws(()=>send('U5','reviewOvertime',{id,decision:'Disetujui'}),/ditolak/i);
  send('U3','reviewOvertime',{id,decision:'Disetujui'});A.equal(monthly().approvedOvertimeMinutes,90);
  A.equal(send('U3','workList',{kind:'overtime',status:'Disetujui'}).count,1);
  A.throws(()=>send('U3','reviewOvertime',{id,decision:'Ditolak',reason:'duplikat'}),/diproses/);
  A.throws(()=>send('U5','correct',{id}),/ditutup/);A.throws(()=>send('U3','reviewTime',{id}),/ditutup/);
  A.throws(()=>send('U5','startOvertime',{id}),/ditutup/);
  schedule('20:00','05:00');
  clock('2026-12-18T12:45:00Z');const night=shift();
  A.equal(lookup(night).plannedEnd,'2026-12-18T22:00:00.000Z');
  clock('2026-12-18T22:00:00Z');send('U5','startOvertime',{id:night});
  clock('2026-12-18T23:15:00Z');send('U5','clockOut',{id:night});
  A.equal(lookup(night).overtimeMinutes,75);A.throws(()=>send('U3','reviewOvertime',{id:night,decision:'Ditolak'}));
  send('U3','reviewOvertime',{id:night,decision:'Ditolak',reason:'Lembur tidak ditugaskan'});
  A.equal(monthly().approvedOvertimeMinutes,90);A.equal(monthly().overtimeMinutes,165);
  A.match(send('U3','workList',{kind:'attendance',monthly:true,export:true}).data,/approvedOvertimeMinutes/);
  console.log('PASS · Lembur waktu server, pulang biasa, batas jadwal, klik ganda, lintas hari, penolakan ubah jam, izin HR dan rekap');
},

"struktur-organisasi": function(require){
  const assert=require('node:assert/strict'),{randomUUID}=require('node:crypto');
  const e=require('./emulator.cjs').environment(),dbId=e.initialize(),g=e.context;
  // Simulasikan pembaruan dari instalasi lama yang memiliki akun dan penugasan.
  const previous=e.books.get(dbId).filter(t=>!['OrgPositions','StaffPositions'].includes(t.title));
  const usersBefore=structuredClone(previous.find(t=>t.title==='Users').rows);
  e.books.set(dbId,previous);
  g.pasangRuangKerja();
  assert.deepEqual(e.books.get(dbId).filter(t=>!previous.some(old=>old.title===t.title)).map(t=>t.title).sort(),['OrgPositions','StaffPositions']);
  assert.deepEqual(e.books.get(dbId).find(t=>t.title==='Users').rows,usersBefore);
  const master=e.loginAs('owner.demo'),finance=e.loginAs('finance.demo'),hr=e.loginAs('hr.demo');
  const call=(token,room,action,p={})=>e.callAs(token,action,p,room);
  const write=(token,room,action,p)=>call(token,room,action,{requestId:randomUUID(),...p});
  const register=(name,position)=>write(master,'Owner','configure',{kind:'employee',name,position,email:name+'@contoh.test',outlet:'OUT-01',companyWide:true}).id;
  const director2=register('direktur2','DIR'),director3=register('direktur3','DIR');
  const headId=register('kepala-akuisisi','MGR-ACQ'),agent=register('akuisisi1','ACQ-STAFF');
  register('akuisisi2','ACQ-STAFF');
  const user=e.loginAs('akuisisi1'),dir3=e.loginAs('direktur3');
  const config=call(master,'Owner','settings');
  assert.equal(config.positions.length,11);
  assert.equal(config.staffPositions.filter(x=>x.position==='DIR').length,3);
  assert.equal(config.staffPositions.filter(x=>x.position==='ACQ-STAFF').length,2);
  assert.equal(config.positions.find(x=>x.id==='FIN').parent,'MGR-OPS');
  assert.equal(config.positions.find(x=>x.id==='MKT-STAFF-DESIGN').parent,'MGR-MKT');
  assert.throws(()=>write(master,'Owner','configure',{kind:'profile',user:agent,name:'Karyawan',division:'ACQ',active:true,position:'DIR'}),/Penugasan/);
  const newRole=register('desainer','MKT-DESIGN');
  write(master,'Owner','configure',{kind:'profile',user:newRole,name:'Desainer',division:'MKT',active:true,position:'MKT-STAFF-DESIGN'});
  const day=call(user,'Karyawan','bootstrap').today;
  const task=name=>write(user,'Karyawan','taskSave',{personal:true,outlet:'OUT-01',name,priority:'Normal',start:day,end:day,file:g.testFile_()}).id;
  const id=task('Draft perjanjian'),hidden=task('Tugas tetangga');
  const details=(token,room,id)=>call(token,room,'workDetail',{kind:'task',id});
  const info=details(user,'Karyawan',id),file=info.files[0].id,otherFile=details(user,'Karyawan',hidden).files[0].id;
  assert.equal(info.reviewers.find(x=>x.id===headId).group,'Atasan langsung');
  assert.equal(info.reviewers.find(x=>x.id==='U2').group,'Lintas divisi');
  assert.equal(info.reviewers.filter(x=>x.group==='Master / Direktur').length,3);
  const request=(reviewer,version)=>write(user,'Karyawan','taskUpdate',{id,version,reviewer,work:'Cek nilai komisi',status:'Perlu Review'});
  const decide=(who,room,version,decision,feedback)=>write(who,room,'taskDecision',{id,version,decision,feedback});
  const queue=(who,room)=>call(who,room,'reviewQueue');
  assert.throws(()=>details(finance,'Finance',id),/ditolak/);
  request('U2',1);
  assert.equal(queue(finance,'Finance').rows[0].id,id);
  const forFinance=details(finance,'Finance',id);
  assert.ok(forFinance.reviewOnly && forFinance.canDecide);
  assert.ok(!forFinance.children && !forFinance.project && !forFinance.history && !('budget' in forFinance.row));
  assert.ok(call(finance,'Finance','workFile',{id:file}).data);
  assert.throws(()=>call(finance,'Finance','workFile',{id:otherFile}),/ditolak/);
  assert.throws(()=>details(finance,'Finance',hidden),/ditolak/);
  assert.throws(()=>details(hr,'HR',id),/ditolak/);
  assert.throws(()=>write(finance,'Finance','taskUpdate',{id,version:2,status:'Selesai',work:'x'}),/ditolak|PIC/);
  request('U3',2);
  assert.equal(queue(finance,'Finance').count,0);assert.throws(()=>call(finance,'Finance','workFile',{id:file}),/ditolak/);
  assert.throws(()=>decide(finance,'Finance',3,'Disetujui',''),/tidak menunggu/);
  assert.ok(details(hr,'HR',id).canDecide);
  decide(hr,'HR',3,'Perlu Revisi','Perbaiki nominal');assert.throws(()=>details(hr,'HR',id),/ditolak/);
  assert.equal(details(user,'Karyawan',id).reviews[0].feedback,'Perbaiki nominal');
  request(director3,4);assert.equal(queue(dir3,'Owner').count,1);assert.equal(queue(master,'Owner').count,0);
  assert.throws(()=>decide(master,'Owner',5,'Disetujui',''),/tidak menunggu/);
  decide(dir3,'Owner',5,'Disetujui','Oke');
  assert.equal(details(user,'Karyawan',id).row.status,'Selesai');
  assert.equal(g.load_(dbId).TaskReviews.filter(r=>r.task===id).length,3);
  e.setActor(e.email('owner.demo'));g.pasangRuangKerja();
  const after=call(master,'Owner','settings');assert.equal(after.positions.length,11);
  assert.equal(after.staffPositions.find(x=>x.user===newRole).position,'MKT-STAFF-DESIGN');
  console.log('PASS · Tiga Master, posisi per cabang, delegasi lintas divisi, satu lampiran, pencabutan akses dan penerapan ulang');
},

"review-atasan": function(require){
  const assert=require('node:assert/strict'), {randomUUID}=require('node:crypto');
  const e=require('./emulator.cjs').environment(),dbId=e.initialize(),g=e.context;
  const staff=e.loginAs('staf.marketing'),kepala=e.loginAs('kepala.marketing'),master=e.loginAs('owner.demo'),ops=e.loginAs('staf.operasional');
  const room='Karyawan',division='div/MKT';
  const call=(token,r,a,p)=>e.callAs(token,a,p,r);
  const write=(token,r,a,p)=>call(token,r,a,{requestId:randomUUID(),...p});
  const date=call(staff,room,'bootstrap',{}).today;
  function create(token,unit){return write(token,room,'taskSave',{personal:true,outlet:unit,name:'Periksa materi vila',priority:'Normal',start:date,end:date}).id;}
  const id=create(staff,'OUT-01'), other=create(ops,'OUT-02');
  const detail=(token,r,t=id)=>call(token,r,'workDetail',{kind:'task',id:t});
  const inbox=(token,r)=>call(token,r,'taskPage',{kind:'tasks',mode:'Daftar',reviewInbox:true}).list;
  const request=(version,reviewer,more={})=>({id,version,reviewer,status:'Perlu Review',work:'Mohon periksa hasil',...more});
  assert.deepEqual(Array.from(detail(staff,room).reviewers,x=>x.id).sort(),['U1','U2','U3','U4','U6']);
  assert.deepEqual(Array.from(detail(ops,room,other).reviewers,x=>x.id).sort(),['U1','U4','U5']);
  for(const name of ['U5','tidak-terdaftar'])assert.throws(()=>write(staff,room,'taskUpdate',request(1,name)),/atasan/);
  const initial=request(1,'U4',{requestId:randomUUID()});
  call(staff,room,'taskUpdate',initial);call(staff,room,'taskUpdate',initial);
  assert.equal(detail(staff,room).reviews.length,1);
  assert.equal(inbox(kepala,division).rows[0].id,id);assert.equal(inbox(master,'Owner').count,0);
  assert.equal(inbox(staff,room).count,0);
  const revision={id,version:2,decision:'Perlu Revisi',feedback:'Sertakan tanggal check-in.'};
  assert.throws(()=>write(master,'Owner','taskDecision',revision),/tidak menunggu/);
  assert.throws(()=>write(kepala,room,'taskDecision',revision),/ditolak/);
  assert.throws(()=>write(kepala,division,'taskDecision',{...revision,feedback:''}),/wajib/);
  assert.throws(()=>write(staff,room,'taskUpdate',{id,version:2,status:'Selesai',work:'Selesai'}),/keputusan atasan/);
  assert.equal(detail(kepala,division).canDecide,true);
  write(kepala,division,'taskDecision',revision);
  assert.equal(detail(staff,room).row.status,'Dikerjakan');assert.equal(detail(staff,room).reviews[0].feedback,revision.feedback);
  assert.equal(inbox(kepala,division).count,0);
  assert.throws(()=>write(staff,room,'taskUpdate',{id,version:3,status:'Selesai',work:'Sudah direvisi'}),/kembali/);
  write(staff,room,'taskUpdate',request(3,'U4'));write(staff,room,'taskUpdate',request(4,'U1'));
  assert.equal(inbox(kepala,division).count,0);assert.equal(inbox(master,'Owner').count,1);
  assert.throws(()=>write(kepala,division,'taskDecision',{id,version:5,decision:'Disetujui'}),/tidak menunggu/);
  const done={id,version:5,decision:'Disetujui',requestId:randomUUID()};
  assert.equal(call(master,'Owner','taskDecision',done).review,call(master,'Owner','taskDecision',done).review);
  const result=detail(staff,room);
  assert.equal(result.row.status,'Selesai');assert.equal(result.row.pic,'U5');assert.equal(inbox(master,'Owner').count,0);
  assert.deepEqual(Array.from(result.reviews,x=>x.status),['Disetujui','Dialihkan','Perlu Revisi']);
  assert.throws(()=>write(ops,room,'taskDecision',{id,version:6,decision:'Disetujui'}),/tidak menunggu/);
  const db=g.load_(dbId);g.put_(db,'Users',{id:'U4',active:false});g.commit_(db);
  assert.ok(!detail(staff,room).reviewers.some(x=>x.id==='U4'));
  console.log('PASS · Review ke atasan terdaftar, cakupan divisi, antrean pribadi, catatan revisi, pengalihan, persetujuan dan klik ganda');
},

"online": function(require){
  const assert=require('node:assert/strict'), c=require('node:crypto'), vm=require('node:vm');
  const e=require('./emulator.cjs').environment(), id=e.initialize(), g=e.context;
  const staff=e.loginAs('staf.marketing'), connection=c.randomUUID(), tab=c.randomUUID();
  e.props.setProperty('SUPABASE_URL','https://contoh.supabase.co');
  e.props.setProperty('SUPABASE_PUBLISHABLE_KEY','sb_publishable_contoh');
  assert.equal(e.callAs(staff,'bootstrap',{},'Karyawan').online,null);
  const key=c.randomBytes(32).toString('hex');
  e.props.setProperty('RK_ONLINE_SIGNING',key);
  const cfg=e.callAs(staff,'bootstrap',{},'Karyawan').online;
  assert.deepEqual(Object.keys(cfg).sort(),['key','url']);
  const issue=(r,p)=>g.api('onlineTicket',p,staff,r);
  const grant=issue('Karyawan',{tab,connection,person:'U1',name:'Owner',topic:'Finance'});
  const ticket=JSON.parse(grant.ticket);
  assert.equal(ticket.person,'U5'); assert.equal(ticket.uid,connection);
  assert.equal(ticket.tab,tab); assert.ok(ticket.topic.endsWith('/Karyawan'));assert.notEqual(ticket.name,'Owner');
  assert.equal(c.createHmac('sha256',key).update(grant.ticket).digest('hex'),grant.signature);
  assert.ok(ticket.exp*1000-Date.now()<=180000);
  assert.throws(()=>issue('Finance',{tab,connection}),/diizinkan/);
  assert.throws(()=>issue('Karyawan',{tab:'?',connection}),/tidak valid/);
  g.keluarAkun(staff);assert.throws(()=>issue('Karyawan',{tab,connection}),/SESI/);
  const html=g.legacyGooglePage_().content;
  const online=html.split('// Status koneksi ruang, terpisah dari absensi harian.')[1].split('async function startGate()')[0];
  (async()=>{
    let timer=0, now=Date.now(), documentState='visible', current='Finance';
    const events={}, records=[], sockets=[], cache=new Map(), boxes={};
    const el=id=>boxes[id]||=( {dataset:{},open:false,hidden:false,textContent:'',children:[],
      append(...kids){this.children.push(...kids)},replaceChildren(){this.children=[]},
      setAttribute(){},showModal(){this.open=true},close(){this.open=false}} );
    class Socket{
      static OPEN=1;
      constructor(url){this.url=url;this.frames=[];this.readyState=0;sockets.push(this);}
      send(v){this.frames.push(JSON.parse(v))} close(){this.readyState=3;this.onclose?.()}
    }
    const ui=vm.createContext({console,$:el,crypto:c,URL,AbortController,WebSocket:Socket,
      document:{get visibilityState(){return documentState},createElement:()=>({append(){},setAttribute(){}}),createTextNode:v=>v,addEventListener:(n,f)=>events[n]=f},
      window:{addEventListener:(n,f)=>events[n]=f},sessionStorage:{getItem:k=>cache.get(k),setItem:(k,v)=>cache.set(k,v)},
      setInterval:()=>++timer,clearInterval(){},setTimeout,clearTimeout,
      rpc:async(action,p)=>{assert.equal(action,'onlineTicket');return {topic:'rk/'+current,expires:now/1000+180,ticket:'test',signature:'test'}},
      fetch:async(url,opt)=>{const payload=JSON.parse(opt.body);records.push([url,payload,opt.headers]);
        assert.equal(opt.headers.apikey,'sb_publishable_contoh');
        let value=null;
        if(url.endsWith('/signup'))value={user:{id:connection},access_token:'ACCESS',refresh_token:'REFRESH',expires_in:3600};
        if(url.endsWith('roster'))value=payload.p_action==='leave'?[]:[{id:'U2',name:'Ayu Finance'}];
        return {ok:true,text:async()=>JSON.stringify(value)};
      }});
    const run=src=>vm.runInContext(src,ui);
    run(online);ui.config=cfg;
    run("startOnline(config,'U2','Finance')");
    await new Promise(ok=>setImmediate(ok));
    assert.equal(el('onlineLabel').textContent,'1 online');assert.equal(sockets.length,1);
    sockets[0].readyState=1;sockets[0].onopen();assert.equal(sockets[0].frames[0].payload.config.private,true);
    assert.equal(sockets[0].frames[0].payload.access_token,'ACCESS');
    assert.ok(!JSON.stringify(sockets[0].frames).includes('Ayu'));
    el('onlineButton').onclick();await new Promise(ok=>setImmediate(ok));assert.equal(el('onlineDialog').open,true);
    current='Karyawan';run("startOnline(config,'U2','Karyawan')");await new Promise(ok=>setImmediate(ok));
    assert.equal(sockets[0].readyState,3);assert.equal(el('onlineDialog').open,false);
    assert.ok(records.some(r=>r[1].p_action==='leave'));
    ui.fetch=async()=>{throw Error('Koneksi hilang')};await run('onlineTick(onlineRoom)');
    assert.equal(el('onlineButton').dataset.live,'no');assert.equal(el('onlinePeople').children.length,0);
    events.pagehide();assert.equal(el('onlineButton').hidden,true);
    console.log('PASS · Tiket Google/Ruang, tanda tangan, penolakan akses, UI online, koneksi privat, pindah ruang dan jaringan terputus');
  })().catch(e=>{console.error(e);process.exitCode=1});
},
"bacaan-papan": function(require){
  const assert=require('node:assert/strict'),{randomUUID}=require('node:crypto');
  const e=require('./emulator.cjs').environment();e.initialize();
  const g=e.context, token=e.loginAs('staf.operasional'), room='Karyawan';
  const other=e.loginAs('staf.marketing');
  function task(t,title,unit){
    const today=e.callAs(t,'bootstrap',{},room).today;
    return e.callAs(t,'taskSave',{personal:true,outlet:unit,name:title,description:'Detail tugas',priority:'Normal',start:today,end:today,requestId:randomUUID()},room).id;
  }
  const myTask=task(token,'Konfirmasi vila','OUT-02');
  const privateTask=task(other,'Materi marketing','OUT-01');
  e.setActor(e.email('staf.operasional'));
  const api=g.Sheets.Spreadsheets, meta=api.get, batch=api.Values.batchGet;
  let metadata=0;const reads=[];
  api.get=(...args)=>{metadata++;return meta(...args);};
  api.Values.batchGet=(id,q)=>{reads.push(q.ranges);return batch(id,q);};
  const q={kind:'tasks',mode:'Kanban',page:1,personal:false};
  g.api('workOptions',{},token,room);const before=g.api('workList',q,token,room);
  const oldRangeCount=reads[0].length;
  assert.equal(metadata,2);assert.equal(reads.length,2);
  reads.length=0;metadata=0;
  const after=g.api('taskPage',q,token,room);
  assert.equal(metadata,0);assert.equal(reads.length,1);
  assert.ok(reads[0].length<oldRangeCount);assert.ok(!reads[0].some(n=>/Journals|Claims|BankStatements|Files|OtaBookings/.test(n)));
  assert.equal(after.list.count,before.count);
  assert.deepEqual(Array.from(after.list.rows,r=>r.id),Array.from(before.rows,r=>r.id));
  assert.ok(after.list.rows.some(r=>r.id===myTask));assert.ok(!after.list.rows.some(r=>r.id===privateTask));
  assert.ok(!('description' in after.list.rows[0]));
  assert.throws(()=>g.api('taskPage',{kind:'claims'},token,room),/tidak valid/);
  assert.throws(()=>g.api('taskPage',q,token,'HR'),/diizinkan/);
  console.log('PASS · Kanban: 2 RPC dan 2 pembacaan × '+oldRangeCount+' tab menjadi 1 RPC dan 1 pembacaan × '+reads[0].length+' tab; izin, urutan dan isi kartu terjaga');
},
"contoh-pribadi": function(require){
  const A=require('node:assert/strict'), {randomUUID}=require('node:crypto');
  const e=require('./emulator.cjs').environment(), id=e.initialize(), g=e.context;
  const staff=e.loginAs('staf.operasional'), finance=e.loginAs('finance.demo');
  const examples=(token,room)=>e.callAs(token,'bootstrap',{},room).examples.map(x=>x.id);
  const test=examples(staff,'Karyawan');
  A.ok(test.includes('tasks'));A.ok(test.includes('claims'));A.ok(!test.includes('bookings'));
  const request={room:'Karyawan',example:'tasks',requestId:randomUUID()};
  const remove=()=>e.callAs(staff,'hideExample',request,'Karyawan');
  A.equal(remove().id,remove().id);
  A.equal(g.load_(id).HiddenExamples.length,1);
  A.ok(!examples(e.loginAs('staf.operasional'),'Karyawan').includes('tasks'));
  A.ok(examples(finance,'Karyawan').includes('tasks'));
  A.ok(examples(finance,'Finance').includes('agenda.task'));
  A.throws(()=>e.callAs(staff,'hideExample',{room:'Karyawan',example:'bookings',requestId:randomUUID()},'Karyawan'),/ditolak/);
  A.throws(()=>e.callAs(finance,'hideExample',{room:'Karyawan',example:'agenda',requestId:randomUUID()},'Finance'),/ditolak/);
  const rows=g.load_(id).MenuExamples;
  A.equal(new Set(rows.map(r=>r.id)).size,rows.length);
  for(const r of rows)A.ok(JSON.parse(r.fields).every(pair=>pair.length===2&&pair.every(Boolean)));
  e.setActor(e.email('owner.demo'));g.pasangRuangKerja();
  const db=g.load_(id);A.equal(db.MenuExamples.length,rows.length);A.equal(db.HiddenExamples.length,1);
  A.ok(!examples(staff,'Karyawan').includes('tasks'));
  for(const key of ['Tasks','OtaBookings','Documents','Journals','JournalLines','Claims'])A.equal(db[key].length,0,key);
  console.log('PASS · Contoh per akun dan ruang, penghapusan tersimpan, setup ulang dan saldo awal kosong');
},
"ruang-dan-nota": function(require){
  const A=require('node:assert/strict'),vm=require('node:vm'),{randomUUID}=require('node:crypto');
  const {environment}=require('./emulator.cjs'), e=environment(), id=e.initialize(), g=e.context;
  g.testNow=Date.parse('2026-12-16T16:56:00Z');
  vm.runInContext('const NormalDate=Date; Date=class extends NormalDate {constructor(...a){super(...(a.length?a:[testNow]));} static now(){return testNow;}}',g);
  let token=e.loginAs('finance.demo');const entry=t=>g.api('workspaceEntry',{},t);
  const api=(t,room,action,p={})=>g.api(action,p,t,room);
  const write=(t,room,action,p={})=>api(t,room,action,{requestId:randomUUID(),...p});
  A.deepEqual([...entry(token).rooms.map(r=>r.id)].sort(),['Finance','Karyawan']);
  A.throws(()=>api(token,'Finance','bootstrap'),/ABSEN_HARI_INI/);
  const presence=write(token,'','clockIn',{outlet:'OUT-01',mode:'Remote'});
  A.equal(write(token,'','clockIn',{outlet:'OUT-01'}).id,presence.id);
  const second=e.loginAs('finance.demo');A.equal(entry(second).gate.required,false);
  A.equal(api(second,'Karyawan','bootstrap').accounts.length,0);
  A.throws(()=>api(second,'Karyawan','dashboard'),/ditolak/);
  A.throws(()=>api(second,'HR','bootstrap'),/diizinkan/);
  A.ok(api(second,'Finance','bootstrap').accounts.length);
  write(second,'Karyawan','clockOut',{id:presence.id});
  A.equal(entry(token).gate.required,false);
  g.testNow=Date.parse('2026-12-16T17:01:00Z');
  A.equal(entry(second).gate.today,'2026-12-17');A.equal(entry(second).gate.required,true);
  const night=write(token,'','clockIn',{outlet:'OUT-01'});
  g.testNow=Date.parse('2026-12-17T17:01:00Z');token=e.loginAs('finance.demo');
  A.equal(entry(token).gate.open,night.id);A.throws(()=>write(token,'','clockIn',{outlet:'OUT-01'}),/shift/);
  write(token,'','clockOut',{id:night.id});A.equal(entry(token).gate.required,true);
  write(token,'','clockIn',{outlet:'OUT-01'});
  const today=entry(token).gate.today, receipt=g.testFile_();
  const form={purpose:'Kunjungan mitra',description:'Transportasi dan parkir',eventDate:'2026-12-15',date:'2001-01-01',outlet:'OUT-01',
    lines:[{date:'2026-12-15',category:'TRANSPORT',amount:70000,note:'Taksi'},{date:'2026-12-15',category:'TRANSPORT',amount:5000,note:'Parkir'}],
    files:[{...receipt,name:'taksi.png'},{...receipt,name:'parkir.png'}],requestId:randomUUID()};
  A.throws(()=>api(token,'Finance','claimSave',form),/ditolak/);
  const folder=e.folders.get(e.notesFolder), add=folder.createFile;let writes=0;
  folder.createFile=blob=>{writes++;return add(blob);};
  A.throws(()=>api(token,'Karyawan','claimSave',{...form,files:[receipt,{...receipt,data:'YmFk'}]}),/valid/);
  A.equal(writes,0);e.fault();A.throws(()=>api(token,'Karyawan','claimSave',form),/batch ditolak/);
  A.equal(e.files.size,0);A.equal(g.load_(id).Claims.length,0);
  const c=api(token,'Karyawan','claimSave',form);A.equal(api(token,'Karyawan','claimSave',form).id,c.id);
  const detail=api(token,'Karyawan','workDetail',{kind:'claim',id:c.id});
  A.equal(detail.row.date,today);A.equal(detail.row.total,75000);A.equal(detail.row.eventDate,form.eventDate);
  A.equal(detail.row.description,form.description);A.equal(detail.files.length,2);A.equal(e.files.size,2);
  A.equal(writes,4);A.equal(detail.files[0].file,undefined);
  const edit=write(token,'Karyawan','claimSave',{...form,requestId:randomUUID(),files:[],id:c.id,version:c.version,description:'Kunjungan revisi'});
  A.equal(api(token,'Karyawan','workDetail',{kind:'claim',id:c.id}).files.length,2);
  write(token,'Karyawan','claimSubmit',edit);
  const hr=e.loginAs('hr.demo');write(hr,'','clockIn',{outlet:'OUT-01'});
  A.throws(()=>api(hr,'Karyawan','workFile',{id:detail.files[0].id}),/ditolak/);
  A.equal(api(hr,'HR','workFile',{id:detail.files[0].id}).name,'taksi.png');
  const staff=e.loginAs('staf.marketing');write(staff,'','clockIn',{outlet:'OUT-01'});
  A.deepEqual([...entry(staff).rooms.map(r=>r.label)],['Karyawan','Marketing']);
  A.throws(()=>api(staff,'div/MKT','workFile',{id:detail.files[0].id}),/ditolak/);
  const shared=folder.getSharingAccess;folder.getSharingAccess=()=>'ANYONE_WITH_LINK';
  A.throws(()=>write(staff,'Karyawan','claimSave',{...form,requestId:randomUUID()}),/privat/);
  folder.getSharingAccess=shared;
  console.log('PASS · Pilihan sesuai penugasan, absen server lintas tab/hari/shift, total dan tanggal otomatis, validasi semua nota, retry batch, akses bukti sesuai ruang.');
},

"run": function(require){
const assert=require('node:assert/strict');
const {randomUUID}=require('node:crypto');
const {environment}=require('./emulator.cjs');
const env=environment(),api=env.context;
const id=env.initialize();
const token=env.loginAs('finance.demo');
const c=(action,p={})=>env.callAs(token,action,p);
const send=(a,p)=>c(a,{...p,requestId:randomUUID()});
const keep=env.books.get(id)[0];
keep.rows=[['Catatan pengguna'],['Jangan ubah']];
env.setActor(env.email('owner.demo'));api.setupDatabase_();
assert.equal(env.books.get(id)[0].rows[1][0],'Jangan ubah');
const sheet=env.books.get(id).find(t=>t.title==='Accounts'),snapshot=structuredClone(env.books.get(id));
sheet.rows[0][1]='konflik';
assert.throws(()=>api.setupDatabase_(),/Konflik setup/);
assert.equal(sheet.rows[0][1],'konflik');
env.books.set(id,snapshot);
console.log('PASS · Setup editor dua kali, tab asing dipertahankan dan konflik header menghentikan penulisan');
const s={id:env.newBook(),owner:'pemilik@contoh.test',folder:api.DriveApp.createFolder().getId()};
for(let stage=0;stage<13;stage++)console.log('PASS · '+api.testStage_(s,stage));
const payload={type:'OUT',outlet:'OUT-01',date:'2024-01-15',wallet:'BANK',lines:[{amount:750000,category:'POWER'}],requestId:randomUUID()};
let draft=c('save',payload),submission=send('submit',{id:draft.id,version:draft.version});
const post={id:draft.id,version:submission.version,requestId:randomUUID()};
env.fault();assert.throws(()=>c('post',post),/batch ditolak/);
assert.equal(c('detail',{id:draft.id}).doc.status,'Diajukan');assert.equal(api.load_(id).Journals.length,0);
const journal=c('post',post);assert.equal(c('post',post).journal,journal.journal);
assert.equal(api.load_(id).JournalLines.length,2);
console.log('PASS · Kegagalan batch tanpa efek parsial dan retry satu jurnal');
const conflict=structuredClone(payload);conflict.memo='lain';assert.throws(()=>c('save',conflict),/isi berbeda/);
env.books.get(id).forEach(t=>t.rows=[t.rows[0],...t.rows.slice(1).reverse()]);
assert.equal(c('detail',{id:draft.id}).doc.journal,journal.journal);
console.log('PASS · Kunci idempotensi terikat payload dan ID bertahan setelah pengurutan');
const scope={from:'2024-01-01',to:'2024-01-31',outlet:'OUT-01'};
const risky=send('save',{...payload,requestId:undefined,memo:'=SUM(1,2)'});
assert.ok(c('csv',{...scope,search:'=SUM'}).data.includes("'=SUM(1,2)"));
assert.equal(c('table',{...scope,search:'=SUM'}).count,1);
assert.throws(()=>c('invoice',{id:risky.id}),/faktur penjualan/);
assert.throws(()=>api.api('bootstrap',{},''),/SESI/);
console.log('PASS · Ekspor sesuai filter, formula CSV dinetralkan, RPC menolak identitas kosong');

},
"clock": function(require){
const vm=require('node:vm'),assert=require('node:assert/strict'),{randomUUID}=require('node:crypto');
const {environment}=require('./emulator.cjs'),env=environment(),id=env.initialize(),g=env.context;
function clock(time){g.testNow=Date.parse(time);vm.runInContext('if(!globalThis.RealDate)globalThis.RealDate=Date; Date=class extends RealDate {constructor(...args){super(...(args.length?args:[testNow]));}static now(){return testNow;}}',g);}
const run=(who,a,p)=>g.serve_(id,who,a,{...p,requestId:randomUUID()},env.props.getProperty('EVIDENCE'));
clock('2024-04-10T16:00:00Z');const shift=run('U5','clockIn',{outlet:'OUT-01'});clock('2024-04-10T18:30:00Z');run('U5','clockOut',{id:shift.id});
const row=g.load_(id).Attendance[0];assert.equal(row.day,'2024-04-10');assert.equal(row.originalOut,'2024-04-10T18:30:00.000Z');
const pr=run('U4','projectSave',{name:'Kampanye',division:'MKT',outlet:'OUT-01',start:'2024-04-01',end:'2024-04-30',manager:'U4',members:['U5'],status:'Aktif'}).id;
const data={project:pr,name:'Konten Bali',pic:'U5',priority:'Normal',start:'2024-04-10',end:'2024-04-12'};
const t=run('U4','taskSave',data).id;
run('U5','taskUpdate',{id:t,version:1,work:'Draft selesai',status:'Terkendala'});run('U4','comment',{id:t,body:'Foto menyusul'});
clock('2024-04-12T02:00:00Z');run('U5','taskUpdate',{id:t,version:2,work:'Final',status:'Selesai'});
const detail=run('U5','workDetail',{kind:'task',id:t});
assert.equal(detail.history.length,3);assert.notEqual(detail.history[0].stamp.slice(0,10),detail.history[2].stamp.slice(0,10));
run('U4','taskSave',{...data,id:t,version:3,start:'2024-04-16',end:'2024-04-20'});
assert.equal(run('U5','workList',{kind:'tasks',from:'2024-04-10',to:'2024-04-12'}).count,0);
assert.equal(run('U5','workList',{kind:'tasks',from:'2024-04-16',to:'2024-04-19'}).count,1);
console.log('PASS · Shift pulang setelah tengah malam WIB, dua update pada hari berbeda, kalender mencerminkan perpindahan tanggal');

},
"mandiri": function(require){
const A=require('node:assert/strict'),{randomUUID}=require('node:crypto'),{environment}=require('./emulator.cjs');
const e=environment(),db=e.initialize(),g=e.context;
const api=(user,a,p={})=>g.serve_(db,user,a,{requestId:randomUUID(),...p},e.props.getProperty('EVIDENCE'));
const u='U5', fin='U2',unit='OUT-01';
const assign={personal:true,outlet:unit,name:'Cek kontrak',description:'Pastikan ada tanda tangan',start:'2026-12-03',end:'2026-12-05',priority:'Normal'};
let send={...assign,requestId:randomUUID()};
A.equal(api(u,'workOptions').open,null);
const clock=api(u,'clockIn',{outlet:unit});
A.equal(api(u,'workOptions').open.id,clock.id);
A.equal(api(u,'clockIn',{outlet:unit}).id,clock.id);
A.equal(api(fin,'workOptions').open,null);
A.throws(()=>api(fin,'clockOut',{id:clock.id}));
api(u,'clockOut',{id:clock.id});A.equal(api(u,'workOptions').open,null);
A.notEqual(api(u,'clockIn',{outlet:unit}).id,clock.id);
A.equal(g.load_(db).Attendance.length,2);
const t=api(u,'taskSave',send).id;
A.equal(api(u,'taskSave',send).id,t);
const f=api(fin,'taskSave',assign).id;
const info=(user,id)=>api(user,'workDetail',{kind:'task',id});
A.equal(info(u,t).row.description,assign.description);
A.equal(info(fin,f).row.pic,fin);
A.throws(()=>info(u,f));A.throws(()=>api(u,'taskSave',{...assign,id:f,version:1}));
A.throws(()=>api(u,'taskSave',{...assign,pic:fin}));A.throws(()=>api(u,'taskSave',{...assign,outlet:'OUT-02'}));
A.throws(()=>api('U4','taskSave',{...assign,personal:false,project:info(u,t).row.project,pic:u}));
A.throws(()=>api('U4','projectSave',{...info(u,t).project,members:['U4',u]}));
api(u,'taskSave',{...assign,id:t,version:1,description:'Sudah dicek',end:'2026-12-07'});
A.throws(()=>api(u,'taskSave',{...assign,id:t,version:1}));
A.equal(info(u,t).row.description,'Sudah dicek');
api(u,'taskUpdate',{id:t,version:2,status:'Selesai',work:'Sudah dikirim.'});
A.equal(api(u,'workList',{kind:'tasks',personal:true}).rows[0].status,'Selesai');
A.equal(g.load_(db).Projects.length,2);
api('U1','configure',{kind:'permission',id:'Karyawan|task.update',scope:'own',enabled:false});
A.throws(()=>api(u,'taskSave',send));A.throws(()=>api(u,'taskSave',assign));
const when=g.financeToday_(g.load_(db)),d=n=>g.otaDue_(when,n);
const b={number:'B1',customer:'Test',date:d(-12),expected:d(-4),outlet:unit,gross:250000,wallet:'MONETA',reference:'R1',shares:[{name:'A',kind:'Vila',amount:160000,delay:3},{name:'B',kind:'Merchant',amount:30000,delay:2}],requestId:randomUUID()};
const booking=api(fin,'otaReceive',b).id;A.equal(api(fin,'otaReceive',b).id,booking);
const plan=api(fin,'agenda',{bucket:'planned'});A.equal(plan.count,2);A.equal(plan.counts.late,0);
const v=plan.rows.find(s=>s.name==='A');A.equal(v.due,d(-1));A.equal(v.posted,false);
A.throws(()=>api(fin,'otaPayout',{share:v.id,version:1,wallet:'MONETA',reference:'P1',date:when,amount:v.amount}));
A.throws(()=>api(u,'agenda',{bucket:'planned'}));
const close=api(fin,'otaCheckout',{booking,version:1,date:d(-2)});
const revised=api(fin,'agenda');A.equal(revised.count,2);A.equal(revised.counts.planned,0);
A.equal(revised.rows.find(s=>s.id===v.id).due,d(1));A.equal(revised.rows.find(s=>s.id===v.id).posted,true);
api(fin,'reverse',{id:close.doc,version:1,date:when,reason:'Koreksi tanggal'});
A.equal(api(fin,'agenda',{bucket:'planned'}).rows.find(s=>s.id===v.id).due,d(-1));
api(fin,'reverse',{id:api(fin,'otaDetail',{booking}).booking.receipt,version:1,date:when,reason:'Batal'});
A.equal(api(fin,'agenda').count,0);
console.log('PASS · siklus absensi, isolasi pengguna, tugas mandiri lintas peran, versi, pencabutan izin & retry, estimasi payout dan penjadwalan ulang pada ID yang sama.');

},
"timeline": function(require){
const assert=require('node:assert/strict');
const {randomUUID}=require('node:crypto');
const {environment}=require('./emulator.cjs');
const env=environment(),g=env.context,key=env.initialize(),outlet='OUT-01';
const token=name=>env.loginAs(name),fin=token('finance.demo'),own=token('owner.demo'),staff=token('staf.marketing');
const call=(act,p={},t=fin)=>env.callAs(t,act,p),send=(act,p={},t=fin)=>call(act,{requestId:randomUUID(),...p},t);
const today=g.financeToday_(g.load_(key)),date=n=>g.otaDue_(today,n);
const b={number:'VLC-77',customer:'Customer Uji',date:date(-5),expected:date(-3),outlet,gross:2500000,wallet:'MONETA',reference:'MON-IN-77',shares:[
 {kind:'Vila',name:'Villa A',amount:1800000,delay:3},{kind:'Merchant',name:'Antar Jemput',amount:400000,delay:4}]};
assert.throws(()=>send('otaReceive',b,own),/ditolak/);assert.throws(()=>call('agenda',{},staff),/ditolak/);
const once={...b,requestId:randomUUID()},book=call('otaReceive',once).id;
assert.equal(call('otaReceive',once).id,book);assert.throws(()=>send('otaReceive',{...b,number:'another'}),/Referensi/);
assert.equal(call('agenda').counts.today,0);let d=call('otaDetail',{booking:book});assert.equal(d.commission,300000);assert.equal(d.shares.length,2);
const from=date(-20),to=today,report=r=>call('table',{report:r,from,to,outlet});
assert.equal(report('profit').summary[0][1],0);
const c=send('otaCheckout',{booking:book,version:d.booking.version,date:date(-3)});
assert.equal(call('agenda').counts.today,1);assert.equal(call('agenda').counts.next,1);assert.equal(report('profit').summary[0][1],300000);
d=call('otaDetail',{booking:book});const share=d.shares[0].id;
let pay={share,version:d.booking.version,date:today,amount:600000,reference:'MON-OUT-1',wallet:'MONETA',requestId:randomUUID()};
env.fault();assert.throws(()=>call('otaPayout',pay),/batch ditolak/);
assert.equal(call('agendaItem',{share}).balance,1800000);
const partial=call('otaPayout',pay);assert.equal(call('otaPayout',pay).doc,partial.doc);
assert.equal(call('agendaItem',{share}).balance,1200000);
assert.throws(()=>send('otaPayout',{...pay,reference:'ANOTHER',requestId:randomUUID()}),/Versi/);
let remaining=call('agendaItem',{share});
assert.throws(()=>send('otaPayout',{...pay,version:remaining.version,requestId:randomUUID(),amount:1200001}),/melampaui/);
assert.throws(()=>send('otaPayout',{...pay,version:remaining.version,requestId:randomUUID()}),/Referensi/);
const final=send('otaPayout',{...pay,version:remaining.version,amount:1200000,reference:'MON-OUT-2',requestId:randomUUID()});
assert.equal(call('agenda').counts.done,1);assert.equal(call('agenda').counts.today,0);
assert.equal(report('bookingCash').footer.debit,2500000);assert.equal(report('bookingCash').footer.credit,1800000);assert.equal(report('operatingCash').footer.credit,0);
const supplier=send('party',{kind:'Supplier',outlet,name:'Internet'}).id;
const bill=send('save',{type:'BILL',outlet,date:date(-5),due:date(-1),party:supplier,lines:[{category:'RENT',amount:100000}]});
assert.equal(call('agenda',{bucket:'late'}).rows[0].posted,false);
assert.throws(()=>call('agendaItem',{bill:bill.id}),/tidak tersedia/);
const sub=send('submit',bill);send('post',sub);
const bi=call('agendaItem',{bill:bill.id});const billPay=send('agendaPayBill',{bill:bill.id,balance:bi.balance,amount:50000,version:bi.version,wallet:'BANK',date:today,reference:'BANK-001'});
assert.equal(report('operatingCash').footer.credit,50000);assert.equal(call('agendaItem',{bill:bill.id}).balance,50000);
assert.equal(report('profit').summary[3][1],200000);
assert.equal(report('balance').summary.at(-1)[1],0);
send('reverse',{id:billPay.doc,version:1,date:today,reason:'Koreksi'});
assert.equal(call('agendaItem',{bill:bill.id}).balance,100000);
assert.throws(()=>send('reverse',{id:c.doc,version:1,date:today,reason:'Koreksi'}),/Balik transaksi/);
send('reverse',{id:final.doc,version:1,date:today,reason:'Transfer dikembalikan'});
assert.equal(call('agendaItem',{share}).balance,1200000);
send('reverse',{id:partial.doc,version:1,date:today,reason:'Transfer dikembalikan'});
send('reverse',{id:c.doc,version:1,date:today,reason:'Koreksi tanggal'});
assert.equal(call('agenda').counts.today,0);
assert.equal(call('otaDetail',{booking:book}).booking.closing,'');
assert.equal(report('profit').summary[0][1],0);
send('reverse',{id:d.booking.receipt,version:1,date:today,reason:'Koreksi penerimaan'});
assert.equal(call('otaDetail',{booking:book}).cancelled,true);
console.log('PASS · pembayaran customer, check-out H+3, merchant H+4, sebagian/lunas, tagihan lewat tempo, laporan rekening terpisah, pembalikan, otorisasi, lock dan retry.');

},
"permissions": function(require){
const assert=require('node:assert/strict'),{randomUUID}=require('node:crypto'),{environment}=require('./emulator.cjs');
const env=environment(),g=env.context,id=env.initialize(),unusedFixture=null;
const login=n=>env.loginAs(n);
const staff=login('staf.marketing'),owner=login('owner.demo'),hr=login('hr.demo'),finance=login('finance.demo');
const call=(t,a,p={})=>env.callAs(t,a,p,['claimSave','claimSubmit'].includes(a)?'Karyawan':a==='claimAccrue'?'Finance':undefined),set=(t,a,p)=>call(t,a,{...p,requestId:randomUUID()});
const change=p=>set(owner,'configure',p);
assert.equal(call(staff,'bootstrap').profile.id,'U5');
for(const t of [staff,owner,hr])assert.throws(()=>set(t,'save',{type:'MANUAL',role:'Finance',email:'finance.demo'}),/ditolak/);
assert.throws(()=>change({kind:'assignment',user:'U1',role:'Finance',division:'*',outlet:'*',active:true}),/sendiri/);
change({kind:'permission',id:'Finance|fin.post',scope:'all',enabled:false});
env.setActor(env.email('owner.demo'));g.setupDatabase_();assert.throws(()=>set(finance,'post',{}),/ditolak/);
change({kind:'permission',id:'Finance|fin.post',scope:'all',enabled:true});
change({kind:'profile',user:'U5',name:'Staf Test',division:'MKT',active:false});
assert.throws(()=>call(staff,'workList',{kind:'tasks'}),/nonaktif/);
env.setActor(env.email('owner.demo'));g.setupDatabase_();assert.throws(()=>call(staff,'bootstrap'),/nonaktif/);
change({kind:'profile',user:'U5',name:'Staf Test',division:'MKT',active:true});
console.log('PASS · Sesi Google pada emulator, pembatas peran, larangan memberi diri peran Finance, pencabutan izin langsung dan setup mempertahankan CMS');
const makeClaim=(t)=>set(t,'claimSave',{date:'2024-04-01',outlet:'OUT-01',purpose:'Uji pribadi',description:'Deskripsi uji',eventDate:'2024-04-01',file:g.testFile_(),lines:[{date:'2024-04-01',note:'Uji',amount:100,category:'TRANSPORT'}]});
const h=makeClaim(hr),h2=set(hr,'claimSubmit',{id:h.id,version:h.version});
assert.throws(()=>set(hr,'claimReview',{id:h.id,version:h2.version,decision:'Disetujui HR'}),/sendiri/);
const f=makeClaim(finance),f2=set(finance,'claimSubmit',{id:f.id,version:f.version}),f3=set(hr,'claimReview',{id:f.id,version:f2.version,decision:'Disetujui HR'});
assert.throws(()=>set(finance,'claimAccrue',{id:f.id,version:f3.version,date:g.financeToday_(g.load_(id))}),/sendiri/);
change({kind:'assignment',user:'U4',role:'Finance',outlet:'OUT-01',division:'*',active:true});
const alt=login('kepala.marketing'),f4=set(alt,'claimAccrue',{id:f.id,version:f3.version,date:g.financeToday_(g.load_(id))});
assert.throws(()=>set(finance,'claimPay',{id:f.id,version:f4.version,date:'2024-04-01'}),/sendiri/);
console.log('PASS · HR ditolak menyetujui reimburse sendiri, Finance ditolak membukukan dan membayar reimburse sendiri');
env.setActor(env.email('staf.marketing'));g.keluarAkun(staff);assert.throws(()=>call(staff,'bootstrap'),/SESI/);
const key='RK_LOGIN_'+g.digest_(finance),expired=JSON.parse(env.props.getProperty(key));expired.expires=0;env.props.setProperty(key,JSON.stringify(expired));
assert.throws(()=>call(finance,'bootstrap'),/SESI/);assert.ok(!JSON.stringify(g.load_(id).Audit).includes(owner));
console.log('PASS · Logout, sesi kedaluwarsa, audit tanpa token');

},
"recovery": function(require){
const assert=require('node:assert/strict'),{randomUUID}=require('node:crypto'),{environment}=require('./emulator.cjs');
const e=environment(),g=e.context,id=e.initialize(),folder=e.props.getProperty('EVIDENCE');
const run=(user,a,p)=>g.serve_(id,user,a,{...p,requestId:p.requestId||randomUUID()},folder);
const date='2024-04-01',outlet='OUT-01';
const req={requestId:randomUUID(),date,outlet,type:'OUT',wallet:'BANK',lines:[{category:'POWER',amount:750000}]};
const sheet=g.Sheets.Spreadsheets,commit=sheet.batchUpdate;
sheet.batchUpdate=(...args)=>{commit(...args);throw Error('Jawaban hilang sesudah commit');};
assert.throws(()=>run('U2','save',req),/Jawaban hilang/);
sheet.batchUpdate=commit;const draft=run('U2','save',req);assert.equal(g.load_(id).Documents.length,1);
run('U2','voidDraft',{...draft,reason:'Duplikat input kasir'});run('U2','close',{outlet,month:'2024-04'});
assert.equal(g.load_(id).Journals.length,0);
const account=run('U2','master',{kind:'account',code:'1110',name:'Bank tambahan',group:'ASET'});
run('U2','master',{kind:'wallet',account:account.id,name:'Rekening rupiah',walletKind:'BANK'});
assert.equal(g.load_(id).CashAccounts.length,5);
const today=g.financeToday_(g.load_(id));
const claim=run('U5','claimSave',{date:'2024-05-01',outlet,purpose:'Kunjungan',file:g.testFile_(),lines:[{date:'2024-05-01',category:'TRANSPORT',amount:150000,note:'Ongkos'}]});
const submit=run('U5','claimSubmit',claim),review=run('U3','claimReview',{...submit,decision:'Disetujui HR'});
const accrued=run('U2','claimAccrue',{...review,date:today});
const pay=run('U2','claimPay',{...accrued,date:today,reference:'TRF',wallet:'BANK'});
assert.throws(()=>run('U2','reverse',{id:accrued.doc,version:1,date:today,reason:'Koreksi'}),/Balik pembayaran/);
run('U2','reverse',{id:pay.doc,version:1,date:today,reason:'Pembayaran gagal'});
assert.equal(g.load_(id).Claims[0].status,'Menunggu Pembayaran');
run('U2','reverse',{id:accrued.doc,version:1,date:today,reason:'Koreksi pengakuan'});
assert.equal(g.load_(id).Claims[0].status,'Menunggu Pembukuan');
console.log('PASS · Respons hilang sesudah commit, pembatalan draft, tutup periode, rekening tambahan dan pembalikan pembayaran/kewajiban');

},
"concurrency": function(require){
// Jalankan dua proses Node independen dengan snapshot disk bersama dan mutex eksklusif.
// Adapter ini menguji urutan lock → baca ulang → commit pada serve_ milik produksi.
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {fork}=require('node:child_process'),{randomUUID}=require('node:crypto');
const assert=require('node:assert/strict'),{environment}=require('./emulator.cjs');
const pause=ms=>Atomics.wait(new Int32Array(new SharedArrayBuffer(4)),0,0,ms);
const email='U2';
if(process.argv[2]==='worker'){
  const dir=process.argv[3],data=path.join(dir,'db.json'),lock=path.join(dir,'lock');
  const env=environment(),g=env.context,update=g.Sheets.Spreadsheets.batchUpdate;
  g.LockService.getScriptLock=()=>({
    tryLock(timeout){
      const end=Date.now()+timeout;
      while(Date.now()<end){try{fs.mkdirSync(lock);const {id,tabs}=JSON.parse(fs.readFileSync(data));env.books.set(id,tabs);pause(45);return true;}
        catch(e){if(e.code!=='EEXIST')throw e;pause(5);}}return false;
    },releaseLock(){fs.rmdirSync(lock);}
  });
  g.Sheets.Spreadsheets.batchUpdate=(req,id)=>{update(req,id);const tmp=data+'.'+process.pid;fs.writeFileSync(tmp,JSON.stringify({id,tabs:env.books.get(id)}));fs.renameSync(tmp,data);};
  process.on('message',m=>{try{process.send({ok:true,result:g.serve_(m.id,email,'post',m.p,'')},()=>process.disconnect());}
    catch(e){process.send({ok:false,error:e.message},()=>process.disconnect());}});
  process.send('ready');
}else{
  (async()=>{
    const dir=fs.mkdtempSync(path.join(os.tmpdir(),'buku-race-')),data=path.join(dir,'db.json');
    try{
      const env=environment(),g=env.context,id=env.initialize(),a='OUT-01';
      const send=(act,p)=>g.serve_(id,'U2',act,{...p,requestId:randomUUID()},'');
      const submit=p=>{const d=send('save',{outlet:a,date:'2024-01-10',wallet:'BANK',...p});return send('submit',{id:d.id,version:d.version});};
      const party=send('party',{outlet:a,kind:'Customer',name:'Uji bersamaan'}).id;
      const inv=submit({type:'INVOICE',party,due:'2024-02-01',lines:[{amount:1000000}]});
      async function race(payloads){
        fs.writeFileSync(data,JSON.stringify({id,tabs:env.books.get(id)}));
        const children=payloads.map(()=>fork(__filename,['worker',dir],{stdio:['ignore','ignore','inherit','ipc']}));
        await Promise.all(children.map(c=>new Promise((resolve,reject)=>{c.once('message',resolve);c.once('error',reject);})));
        const results=await Promise.all(children.map((c,i)=>new Promise((resolve,reject)=>{c.once('message',resolve);c.once('error',reject);c.send({id,p:payloads[i]});})));
        env.books.set(id,JSON.parse(fs.readFileSync(data)).tabs);return results;
      }
      const same={id:inv.id,version:inv.version,requestId:randomUUID()};
      const double=await race([same,same]);assert.ok(double.every(x=>x.ok));assert.equal(double[0].result.journal,double[1].result.journal);
      assert.equal(g.load_(id).Journals.length,1);
      const preps=[1,2].map(()=>submit({type:'RECEIVE',party,lines:[{bill:inv.id,amount:750000}]}));
      const payments=await race(preps.map(d=>({id:d.id,version:d.version,requestId:randomUUID()})));
      assert.equal(payments.filter(x=>x.ok).length,1);assert.match(payments.find(x=>!x.ok).error,/melampaui sisa/);
      const db=g.load_(id);assert.equal(db.Journals.length,2);assert.equal(db.Allocations.length,1);
      console.log('PASS · Dua proses posting bersamaan menerima satu ID jurnal');
      console.log('PASS · Dua pembayaran bersamaan Rp750.000 atas faktur Rp1.000.000: satu terposting, satu ditolak, sisa Rp250.000');
    }finally{fs.rmSync(dir,{recursive:true,force:true});}
  })().catch(e=>{console.error(e);process.exitCode=1;});
}

},
"views": function(require){
// Uji rendering dan RPC dengan DOM minimal. Tata letak piksel dan event browser diuji terpisah.
const vm=require('node:vm'),fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {environment}=require('./emulator.cjs');
(async()=>{
 const env=environment();env.initialize();const g=env.context;
 for(const name of env.names){
   const token=env.loginAs(name),els={};
   function el(k){return els[k]||=( {value:'',dataset:{},textContent:'',innerHTML:'',setAttribute(){},classList:{remove(){},toggle(){}},hidden:false,open:false,showModal(){this.open=true;},close(){this.open=false;}} );}
   function chain(ok,err){return new Proxy({},{get:(_,key)=>key==='withSuccessHandler'?v=>chain(v,err):key==='withFailureHandler'?v=>chain(ok,v):(...args)=>{try{ok(g[key](...args));}catch(e){err(e);}}});}
   const ui=vm.createContext({console,Intl,document:{getElementById:el,addEventListener(){}},window:{matchMedia(){return {matches:false,addEventListener(){}}},addEventListener(){}},sessionStorage:{getItem:()=>token,setItem(){},removeItem(){}},google:{script:{get run(){return chain();}}}});
   for(const [,js] of g.legacyGooglePage_().content.matchAll(/<script>([\s\S]*?)<\/script>/g))vm.runInContext(js,ui,{filename:'Index.html'});
   await new Promise(done=>setImmediate(done));
   ui.testToken=token;await vm.runInContext('sessionToken=testToken;login()',ui);
   assert.equal(el('dailyGate').open,true);assert.equal(el('shell').hidden,true);
   const entry=g.api('workspaceEntry',{},token);
   g.api('clockIn',{requestId:require('node:crypto').randomUUID(),outlet:entry.gate.units[0].id},token);
   await vm.runInContext('login()',ui);
   assert.equal(el('dailyGate').open,false);
   const selected=entry.rooms.find(r=>r.id!=='Karyawan')||entry.rooms[0];
   await vm.runInContext('enterRoom('+JSON.stringify(selected.id)+')',ui);
   assert.equal(el('title').textContent,'Ringkasan');assert.equal(el('profileJob').textContent,selected.label);
   if(selected.id==='Finance'){
     for(const id of ['agenda','bookings','claims','accounting'])assert.ok(el('navigation').innerHTML.includes('data-id="'+id+'"'));
     assert.doesNotMatch(el('navigation').innerHTML,/data-id="attendance"|data-id="tasks"/);
   }
   assert.equal(el('message').textContent,'');assert.ok(el('body').innerHTML.length>50);
   const sections=Array.from(el('navigation').innerHTML.matchAll(/data-id="([^"]+)"/g),m=>m[1]);
   for(const s of sections){
     await vm.runInContext('navigate('+JSON.stringify(s)+')',ui);assert.equal(el('message').textContent,'',name+' '+s);
     assert.equal((el('body').innerHTML.match(/aria-label="Contoh terisi"/g)||[]).length,1,name+' contoh '+s);
     if(s==='attendance' && selected.id==='Karyawan')assert.match(el('body').innerHTML,/data-act="clockOut"/);
     if(s==='tasks')assert.doesNotMatch(el('body').innerHTML,/data-act="clockIn"|data-act="clockOut"/);
   }
   if(['finance.demo','owner.demo'].includes(name)){
     for(const r of ['accounts','journal','ledger','trial','profit','balance','ar','ap','cash','periods']){
       await vm.runInContext('navigate('+JSON.stringify(['ar','ap','cash','periods'].includes(r)?'reports':'accounting')+','+JSON.stringify(r)+')',ui);assert.equal(el('message').textContent,'',r);
     }
   }
   if(name==='staf.marketing')assert.ok(!sections.includes('accounting'));
   console.log('PASS · Renderer + RPC semua menu · '+name);
 }
})().catch(e=>{console.error(e);process.exitCode=1;});

},
"workflow-ui": function(require){
const {environment}=require('./emulator.cjs'),vm=require('node:vm'),assert=require('node:assert/strict'),crypto=require('node:crypto');
(async()=>{
 const env=environment(),g=env.context,db=env.initialize();
 async function browser(user){
  const token=env.loginAs(user),dom={},events={};
  const get=id=>dom[id]||=( {id,innerHTML:'',textContent:'',value:'',open:false,dataset:{},setAttribute(){},classList:{remove(){},toggle(){}},close(){this.open=false},showModal(){this.open=true}} );
  function chain(ok,fail){return new Proxy({}, {get:(_,k)=>k==='withSuccessHandler'?v=>chain(v,fail):k==='withFailureHandler'?v=>chain(ok,v):(...args)=>{try{ok(g[k](...args))}catch(e){fail(e)}}});}
  const ui=vm.createContext({console,Intl,crypto,testToken:token,document:{getElementById:get,addEventListener:(name,f)=>(events[name]||=[]).push(f)},window:{matchMedia(){return {matches:false,addEventListener(){}}},addEventListener(){}},sessionStorage:{getItem:()=>token,setItem(){},removeItem(){}},google:{script:{get run(){return chain()}}}});
  const run=s=>vm.runInContext(s,ui),act=(name,id='')=>run('handle('+JSON.stringify(name)+','+JSON.stringify(id)+',{})');
  for(const [,s] of g.legacyGooglePage_().content.matchAll(/<script>([\s\S]*?)<\/script>/g))run(s);
  await new Promise(done=>setImmediate(done));await run('sessionToken=testToken;login()');
  const entry=g.api('workspaceEntry',{},token);g.api('clockIn',{requestId:crypto.randomUUID(),outlet:entry.gate.units[0].id},token);await run('login()');await run('enterRoom('+JSON.stringify(user==='finance.demo'?'Finance':'Karyawan')+')');
  const form=async fields=>{
   const inputs=Object.entries(fields).map(([name,value])=>({name,value,type:'text'}));
   let target={id:'opsForm',dataset:{},elements:{},querySelectorAll:()=>inputs,closest:()=>null};
   for(const handler of events.submit)handler({target,preventDefault(){},submitter:{}});
   for(let n=0;n<25&&target.dataset.busy;n++)await new Promise(done=>setImmediate(done));
   assert.equal(get('dialogError').textContent,'');
  };
  return {get,run,act,form,ui};
 }
 const s=await browser('staf.marketing'),body=()=>s.get('body').innerHTML,dialog=()=>s.get('dialogBody').innerHTML;
 assert.doesNotMatch(body(),/data-act="clockIn"/);await s.run("navigate('attendance')");await s.act('clockOut',s.run('workOpts.open.id'));assert.match(dialog(),/Absen pulang sekarang/);await s.act('finishShift',s.run('workOpts.open.id'));assert.match(body(),/data-act="clockIn"/);await s.act('clockIn');assert.match(body(),/shift-out/);assert.doesNotMatch(body(),/data-act="clockIn"/);
 await s.run("navigate('attendance')");assert.match(body(),/Sedang bekerja/);
 const id=s.run('workOpts.open.id');
 g.serve_(db,'U1','configure',{requestId:crypto.randomUUID(),kind:'company',name:'UI',timezone:'Asia/Jakarta',workStart:'',workEnd:'00:00'},env.props.getProperty('EVIDENCE'));
 await s.act('clockOut',id);assert.match(dialog(),/Ya, mulai lembur/);assert.match(dialog(),/Tidak, absen pulang/);
 await s.act('startOvertime',id);assert.match(body(),/Sedang lembur/);
 await s.act('clockOut',id);assert.match(body(),/shift-in/);
 await s.run("navigate('attendance','overtime')");assert.match(body(),/Menunggu HR/);
 const h=await browser('hr.demo');await h.run("enterRoom('HR')");await h.run("navigate('attendance','overtime')");
 await h.run('refreshNotices()');const hrKey=h.run('noticeData.rows.find(n=>n.kind==="attendance").key');
 await h.run('openNotice('+JSON.stringify(hrKey)+')');assert.match(h.get('dialogBody').innerHTML,/lembur/i);
 assert.ok(g.load_(db).NoticeReads.some(r=>r.user==='U3'&&r.event===hrKey));await h.act('reviewOvertime');await h.form({decision:'Disetujui',reason:''});
 assert.equal(g.load_(db).Overtime.find(x=>x.id===id).status,'Disetujui');
 env.setActor(env.email('staf.marketing'));
 await s.run("navigate('tasks')");assert.match(body(),/\+ Tugas saya/);await s.act('ownTask');
 assert.match(dialog(),/Detail pekerjaan/);
 const template={outlet:'OUT-01',name:'Hubungi host',description:'Cek detail booking',priority:'Normal',start:s.run('ctx.today'),end:s.run('ctx.today')};
 await s.form(template);const t=s.run('currentWork.row.id');assert.match(dialog(),/Cek detail booking/);
 await s.act('newOwnChild');await s.form({...template,name:'Cek check-out'});
 await s.act('taskDetail',t);assert.match(dialog(),/Cek check-out/);
 await s.act('editOwnTask');await s.form({...template,description:'Detail diperbarui'});assert.match(dialog(),/Detail diperbarui/);
 await s.run("closeModal()");await s.act('workMode','Kanban');assert.match(body(),/draggable="true"/);assert.doesNotMatch(body(),/name="boardStatus"|Detail diperbarui/);
 assert.match(body(),/class="board-avatar"/);await s.act('taskDetail',t);
 assert.match(dialog(),/name="boardStatus"/);assert.match(dialog(),/Detail diperbarui/);await s.run("closeModal()");
 s.ui.mockCard={dataset:{task:t,version:2},closest:()=>({dataset:{lane:'Belum Mulai'}})};
 await s.run("pindahKartu(mockCard,'Dikerjakan')");assert.equal(g.load_(db).Tasks.find(r=>r.id===t).status,'Dikerjakan');
 await s.act('workMode','Kalender');assert.match(body(),/Hubungi host/);
 s.ui.mockCard.dataset.status='Dikerjakan';
 await s.run("pindahKartu(mockCard,'Perlu Review')");assert.match(dialog(),/Pemeriksa/);
 assert.match(dialog(),/Kepala Marketing/);assert.match(dialog(),/Lintas divisi/);
 await s.form({reviewer:'U4',work:'Mohon cek jam check-in'});
 assert.match(dialog(),/Menunggu/);assert.match(dialog(),/Mohon cek jam check-in/);
 const lead=await browser('kepala.marketing');await lead.run("enterRoom('div/MKT')");await lead.run("navigate('tasks')");
 assert.match(lead.get('body').innerHTML,/Review untuk saya/);
 await lead.act('personal','review');assert.match(lead.get('body').innerHTML,/Hubungi host/);
 await lead.act('taskDetail',t);assert.match(lead.get('dialogBody').innerHTML,/Setujui &amp; selesaikan|Setujui & selesaikan/);
 await lead.act('decideTaskReview','Perlu Revisi');await lead.form({feedback:'Lengkapi jam kedatangan'});
 assert.match(lead.get('dialogBody').innerHTML,/Lengkapi jam kedatangan/);
 assert.doesNotMatch(lead.get('body').innerHTML,/Hubungi host/);
 env.setActor(env.email('staf.marketing'));
 await s.act('taskDetail',t);await s.act('requestTaskReview');
 const filtered=s.run('reviewerOptions(currentWork,"finance")');
 assert.match(filtered,/Finance Demo/);assert.doesNotMatch(filtered,/Kepala Marketing/);
 await s.form({reviewer:'U2',work:'Sudah direvisi. Mohon validasi Finance.'});
 const f=await browser('finance.demo');await f.run("navigate('reviewQueue')");
 assert.match(f.get('body').innerHTML,/Hubungi host/);await f.act('taskDetail',t);
 assert.match(f.get('dialogBody').innerHTML,/Mohon validasi Finance/);
 assert.doesNotMatch(f.get('dialogBody').innerHTML,/Edit tugas|Ajukan reimburse|Waktu tercatat/);
 await f.act('decideTaskReview','Disetujui');await f.form({feedback:'Sesuai'});
 assert.equal(f.get('dialog').open,false);assert.doesNotMatch(f.get('body').innerHTML,/Hubungi host/);
 await f.run("navigate('agenda')");await f.act('ownTask');
 await f.form({...template,name:'Rekonsiliasi Moneta'});await f.run("closeModal()");await f.act('ota-open','mine');
 assert.match(f.get('body').innerHTML,/Rekonsiliasi Moneta/);assert.doesNotMatch(f.get('body').innerHTML,/Hubungi host/);
 const date=g.financeToday_(g.load_(db));
 const booking=g.serve_(db,'U2','otaReceive',{requestId:crypto.randomUUID(),number:'V11',customer:'Uji',date,expected:g.otaDue_(date,2),outlet:'OUT-01',gross:150000,wallet:'MONETA',reference:'T',shares:[{name:'Vila Satu',kind:'Vila',amount:125000,delay:3}]},'').id;
 await f.act('ota-open','planned');assert.match(f.get('body').innerHTML,/Vila Satu/);assert.match(f.get('body').innerHTML,/Tanggal perkiraan/);assert.doesNotMatch(f.get('body').innerHTML,/data-act="ota-pay"/);
 await f.act('ota-detail',booking);assert.match(f.get('dialogBody').innerHTML,/Perkiraan payout/);
 console.log('PASS · HTML asli + event submit dan RPC simulasi: tombol dua arah, tugas & subtugas, edit, Kanban, kalender, timeline Finance manual dan payout terjadwal.');
})().catch(e=>{console.error(e);process.exitCode=1});

},
"workspace": function(require){
const assert=require('node:assert/strict'),{randomUUID}=require('node:crypto'),{environment}=require('./emulator.cjs');
const e=environment(),g=e.context,db=e.newBook(),owner='pemilik@contoh.test';
e.setBook(db);g.pasangRuangKerja();assert.equal(g.load_(db).Users.length,1);assert.equal(g.load_(db).Documents.length,0);
const session=g.mulaiLogin().token,profile=e.testCall(session,'bootstrap').profile;
const call=(a,p={},token=session)=>e.testCall(token,a,p);
const set=(a,p,token=session)=>call(a,{requestId:randomUUID(),...p},token);
const member=(name,role)=>set('configure',{kind:'employee',name,email:name+'@contoh.test',outlet:'OUT-01',division:'PUSAT',role});
const finance=member('ana','Finance'),staff=member('kiki','Karyawan'),viewer=member('reader','Viewer');
assert.throws(()=>member('ana','HR'),/terdaftar/);assert.throws(()=>set('configure',{kind:'employee',email:'ana@lain.test'}),/domain/);
assert.equal(g.load_(db).Users.length,4);assert.throws(()=>set('configure',{kind:'profile',user:profile.id,name:'Pemilik',division:'PUSAT',active:false}),/sendiri/);
for(const v of ['', 'asing@contoh.test','orang@luar.test']){e.setActor(v);assert.throws(()=>g.mulaiLogin());}
e.setActor('ana@contoh.test');assert.throws(()=>call('bootstrap'),/SESI/);
const fin=g.mulaiLogin().token;
const otherTab=g.mulaiLogin().token;assert.equal(call('bootstrap',{},fin).profile.id,finance.id);
g.keluarAkun(otherTab);assert.throws(()=>call('bootstrap',{},otherTab),/SESI/);
e.setActor('kiki@contoh.test');const st=g.mulaiLogin().token,act=(a,p)=>set(a,p,st);
const goal=act('profileGoal',{goal:'Selesaikan kontrak'});assert.equal(goal.id,staff.id);
act('profileFile',{file:g.testFile_()});const own=call('overview',{view:'Karyawan'},st);
assert.equal(own.goal,'Selesaikan kontrak');assert.ok(call('workFile',{id:own.files[0].id},st).data);
e.setActor('ana@contoh.test');assert.throws(()=>call('workFile',{id:own.files[0].id},fin),/ditolak/);
e.setActor('reader@contoh.test');const view=g.mulaiLogin().token;assert.ok(call('overview',{view:'Viewer'},view));
assert.throws(()=>set('save',{type:'IN'},view),/ditolak/);assert.throws(()=>call('settings',{},view),/ditolak/);
e.setActor(owner);set('configure',{kind:'profile',user:staff.id,division:'PUSAT',name:'Kiki',active:false});
e.setActor('kiki@contoh.test');assert.throws(()=>call('bootstrap',{},st),/nonaktif/);
e.setActor(owner);g.pasangRuangKerja();assert.equal(g.load_(db).WorkspaceLogins.length,4);
assert.equal(g.load_(db).Users.find(u=>u.id===staff.id).active,false);
console.log('PASS · Instalasi bersih tanpa demo, email dinamis, scope, dua tab, dokumen pribadi, pencabutan akses, Viewer, setup ulang');

e.setActor(owner);
const newStaff=[];
for(const [name,division] of [['Mira','MKT'],['Indah','MKT'],['Ayu','OPS']]){
  const email=name.toLowerCase()+'@contoh.test';
  const {id}=set('configure',{kind:'employee',name,email,division,role:'Karyawan',outlet:'OUT-01'});
  newStaff.push({id,email,division});
}
const personal=[];
for(const person of newStaff){
  e.setActor(person.email);const token=g.mulaiLogin().token;
  const profile=call('bootstrap',{},token).profile;
  assert.equal(profile.id,person.id);assert.equal(profile.division,person.division);assert.deepEqual([...profile.roles],['Karyawan']);
  const date=g.financeToday_(g.load_(db));
  const t=set('taskSave',{personal:true,outlet:'OUT-01',name:'Laporan pribadi',start:date,end:date,priority:'Normal'},token);
  for(const other of personal)assert.throws(()=>call('workDetail',{kind:'task',id:other},token));
  personal.push(t.id);
}
assert.equal(new Set(personal).size,3);
console.log('PASS · Tiga staf di dua divisi, email dan tugas pribadi masing-masing');

},
"ota-next": function(require){
const A=require('node:assert/strict'),{randomUUID}=require('node:crypto'),{environment}=require('./emulator.cjs');
const e=environment(),id=e.initialize(),g=e.context,fin=e.loginAs('finance.demo'),st=e.loginAs('staf.marketing');
const read=(a,p={},token=fin)=>e.callAs(token,a,p),send=(a,p,token=fin)=>read(a,{requestId:randomUUID(),...p},token);
const today=g.financeToday_(g.load_(id)),unit='OUT-01',period={from:today.slice(0,7)+'-01',to:today,outlet:unit};
const b=send('otaPlan',{outlet:unit,number:'TEST-ONLY',customer:'Tamu uji',date:today,expected:today,gross:1000000,shares:[
  {kind:'Vila',name:'Vila',amount:800000,delay:3},{kind:'Merchant',name:'Merchant',amount:50000,delay:2}]}).id;
const detail=()=>read('otaDetail',{booking:b});
A.equal(g.load_(id).Journals.length,0);A.equal(read('agenda',{}).count,0);
const receipt=(amount,reference,wallet='MONETA')=>send('otaInstallment',{booking:b,version:detail().booking.version,date:today,amount,reference,wallet});
A.throws(()=>receipt(400000,'X','BANK'));const first=receipt(400000,'DP');A.equal(detail().received,400000);
A.equal(read('agenda',{}).count,2);A.throws(()=>send('otaCheckout',{booking:b,version:detail().booking.version,date:today}),/Lunasi/);
A.throws(()=>receipt(610000,'L1'),/sisa/);A.throws(()=>receipt(600000,'DP'),/Referensi/);
const second=receipt(600000,'LUNAS');
const version=detail().booking.version;const closed=send('otaCheckout',{booking:b,version,date:today});
A.equal(read('agenda',{}).rows.find(r=>r.name==='Vila').due,g.otaDue_(today,3));
A.equal(detail().commission,150000);A.throws(()=>receipt(1,'POST'));
const receiptReport=read('table',{...period,report:'bookingCash'});A.equal(receiptReport.rows.length,2);A.equal(read('table',{...period,report:'operatingCash'}).count,0);
const line=send('bankRecord',{outlet:unit,wallet:'MONETA',date:today,direction:'Masuk',reference:'dp',amount:400000});
A.throws(()=>send('bankRecord',{outlet:unit,wallet:'MONETA',date:today,direction:'Masuk',reference:'DP',amount:400000}),/sudah/);
const candidates=read('bankReview',{statement:line.id}).candidates;A.equal(candidates.length,1);
const match={statement:line.id,line:candidates[0].id,requestId:randomUUID()};A.deepEqual(read('bankMatch',match),read('bankMatch',match));
A.throws(()=>send('bankMatch',{statement:line.id,line:candidates[0].id}),/berubah/);
A.throws(()=>read('bankReview',{statement:line.id},st),/ditolak/);
const count=g.load_(id).Journals.length;
send('bankUnmatch',{statement:line.id,line:candidates[0].id,reason:'Periksa lagi'});A.equal(g.load_(id).Journals.length,count);
send('budgetSave',{outlet:unit,month:today.slice(0,7),amount:750000,version:0});
A.throws(()=>send('budgetSave',{outlet:unit,month:today.slice(0,7),amount:1,version:0}),/berubah/);
A.equal(read('financePulse',period).months[+today.slice(5,7)-1].budget,750000);
console.log('PASS · Reservasi tanpa jurnal, DP/lunas, buku dan rekening terpisah, H+3/merchant, rekonsiliasi, pembatalan pencocokan, konflik anggaran');

},
"maintenance": function(require){
const A=require('node:assert/strict'),{randomUUID}=require('node:crypto'),{environment}=require('./emulator.cjs');
const e=environment(),id=e.initialize(),g=e.context,token=e.loginAs('finance.demo');
const read=(a,p={})=>e.callAs(token,a,p),send=(a,p)=>read(a,{requestId:randomUUID(),...p});
const unit='OUT-01',date=g.financeToday_(g.load_(id)),before=read('bootstrap');
const category=before.categories.find(c=>c.id==='POWER');
send('master',{editKey:'POWER',previous:category.name,previousAccount:'A6101',name:'Tagihan listrik',account:'A6101',kind:'category'});
A.throws(()=>send('master',{editKey:'POWER',previous:category.name,previousAccount:'A6101',name:'Salah',account:'A6101',kind:'category'}),/berubah/);
const plan=send('otaPlan',{outlet:unit,date,expected:date,number:'EDIT',customer:'Customer',gross:200000,shares:[{kind:'Vila',name:'Vila A',amount:100000,delay:3}]});
const info=()=>read('otaDetail',{booking:plan.id}),s=info().shares[0];
send('bookingEdit',{booking:plan.id,version:1,gross:250000,expected:date,customer:'Koreksi',shares:[{id:s.id,name:'Vila A',amount:175000,delay:4}]});
A.equal(info().commission,75000);const j=g.load_(id).Journals.length;
send('bookingCancel',{booking:plan.id,version:2,reason:'Pesanan batal'});A.equal(info().cancelled,true);A.equal(g.load_(id).Journals.length,j);
const post=(type,lines,extra={})=>{
  const d=send('save',{type,outlet:unit,date,lines,wallet:'BANK',...extra}),q=send('submit',{id:d.id,version:d.version});
  send('post',{id:d.id,version:q.version});return read('detail',{id:d.id});
};
for(const [type,category] of [['IN','SALES'],['CASH_SALE',''],['OUT','POWER'],['CASH_BUY','STOCK']]){
  const detail=post(type,[{category,amount:12500}]);
  A.equal(detail.entries.reduce((n,x)=>n+x.debit,0),12500);A.equal(detail.entries.reduce((n,x)=>n+x.credit,0),12500);
}
const initial=post('OPEN',[{account:'A1101',debit:13000,credit:0},{account:'A3101',debit:0,credit:13000}]);A.equal(initial.entries.length,2);
console.log('PASS · Ubah pemetaan, konflik editor, koreksi dan batal booking, penerimaan/pengeluaran, penjualan/pembelian tunai, saldo awal umum');
// Master Accurate: pertahankan referensi jurnal saat piutang pindah ke kode detail ekspor.
{
  const sample={opening:2,list:[
    {code:'1104',name:'Persediaan',type:'INTR',parent:'',currency:'IDR'},
    {code:'110401',name:'Persediaan',type:'INTR',parent:'1104',currency:'IDR'},
    {code:'1103',name:'Piutang Usaha',type:'AREC',parent:'',currency:'IDR'},
    {code:'110301',name:'Piutang Usaha IDR',type:'AREC',parent:'1103',currency:'IDR'}
  ]};
  const db=g.load_(id),plan=g.accuratePlan_(db,sample);
  A.equal(plan.summary.added,2); A.equal(plan.summary.reused,2);
  A.equal(plan.summary.moves[0].code,'RK-1103');
  A.ok(plan.writes.some(r=>r.id==='A1104'&&r.code==='110301'));
  const prior=db.JournalLines.length;
  for(const a of plan.writes)g.put_(db,'Accounts',a);
  for(const m of plan.meta)g.put_(db,'Settings',m);
  g.commit_(db);
  const after=g.load_(id);
  A.equal(after.JournalLines.length,prior);A.equal(g.accuratePlan_(after,sample).summary.same,4);
  A.throws(()=>g.accuratePlan_(after,{list:[sample.list[0],sample.list[0]],opening:0}),/ganda/);
  console.log('PASS · Impor master Accurate, kode bertabrakan, ID kontrol dan impor ulang');
}

},
};
if(require.main!==module){
  module.exports=emulator;
}else if(process.env.RK_LOCAL_SUITE){
  const name=process.env.RK_LOCAL_SUITE;
  if(!Object.hasOwn(suites,name))throw Error('Kelompok uji tidak dikenal.');
  suites[name](id=>id==='./emulator.cjs'?emulator:nativeRequire(id));
}else{
  for(const name of Object.keys(suites)){
    const r=spawnSync(process.execPath,[__filename],{stdio:'inherit',env:{...process.env,RK_LOCAL_SUITE:name}});
    if(r.status!==0)process.exit(r.status||1);
  }
  console.log('LULUS · '+Object.keys(suites).length+' kelompok uji lokal.');
}
