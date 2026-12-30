(()=>{
const te=new TextEncoder(),td=new TextDecoder();
const b64=u=>{let t='';for(let i=0;i<u.length;i+=8192)t+=String.fromCharCode.apply(null,u.subarray(i,i+8192));return btoa(t)},ub=t=>Uint8Array.from(atob(t),c=>c.charCodeAt(0));
const hex=u=>[...u].map(x=>x.toString(16).padStart(2,'0')).join('');
const kv=(m,v)=>new Promise((ok,no)=>{const r=indexedDB.open('pr_sync',1);r.onupgradeneeded=()=>r.result.createObjectStore('k');r.onerror=()=>no(r.error);r.onsuccess=()=>{const q=r.result.transaction('k',m).objectStore('k')[v===undefined?'get':'put'](...(v===undefined?['c']:[v,'c']));q.onsuccess=()=>ok(q.result);q.onerror=()=>no(q.error)}});
let cred,busy=false,sent=new Set();
const btn=document.createElement('button');btn.id='sbtn';
btn.style.cssText='position:fixed;left:8px;bottom:calc(8px + env(safe-area-inset-bottom,0px));z-index:40;font-size:12px;padding:6px 10px;border-radius:20px;opacity:.9';
const say=t=>btn.textContent='☁️ '+t;
async function setup(quiet){
  const old=cred;
  const p=prompt('Sandi sinkron (min. 12 karakter, SAMA di semua device). Jangan sampai lupa.');
  if(!p)return;if(p.length<12)return alert('Minimal 12 karakter');
  const base=await crypto.subtle.importKey('raw',te.encode(p),'PBKDF2',false,['deriveBits']);
  const b=new Uint8Array(await crypto.subtle.deriveBits({name:'PBKDF2',hash:'SHA-256',iterations:600000,salt:te.encode('journalpr|'+location.host)},base,512));
  cred={key:await crypto.subtle.importKey('raw',b.slice(0,32),'AES-GCM',false,['encrypt','decrypt']),tok:hex(b.slice(32))};
  const next=cred;
  if(quiet==='ganti'){cred=old;await api('',{method:'POST',headers:{'x-new':next.tok}});cred=next;sent=new Set()}
  await kv('readwrite',cred);if(quiet!==true)run();return true;
}
const seal=async t=>{const i=crypto.getRandomValues(new Uint8Array(12)),c=new Uint8Array(await crypto.subtle.encrypt({name:'AES-GCM',iv:i},cred.key,te.encode(t)));return JSON.stringify({i:b64(i),c:b64(c)})};
const unseal=async s=>{const o=JSON.parse(s);return td.decode(await crypto.subtle.decrypt({name:'AES-GCM',iv:ub(o.i)},cred.key,ub(o.c)))};
const api=async(q,o={})=>{const r=await fetch('/api/sync'+q,{...o,headers:{'x-token':cred.tok,...o.headers}});if(r.status===401)throw Error('Sandi sinkron salah');if(!r.ok&&r.status!==409)throw Error('Server '+r.status);return r};
const snap=()=>JSON.parse(JSON.stringify({d:st.d,L:st.L,tb:st.tb||{},nt:st.notes||[],ntb:st.ntb||{},lg:st.lg||[],rs:st.rs||0,set:{targets:st.set.targets,tgtHadir:st.set.tgtHadir}}));
// bentuk baku supaya urutan data tidak dianggap perubahan
const canon=v=>Array.isArray(v)?'['+v.map(canon).sort().join()+']':v&&typeof v==='object'?'{'+Object.keys(v).sort().map(k=>JSON.stringify(k)+':'+canon(v[k])).join()+'}':JSON.stringify(v)||'null';
async function files(){
  const keys=[];(st.d.ri||[]).forEach(r=>['resumeF','billF'].forEach(f=>{try{JSON.parse(r[f]||'[]').forEach(x=>x.k&&keys.push(x.k))}catch(e){}}));
  let skip=0;
  for(const k of keys){if(sent.has(k))continue;
    const local=await idbp('get',k),r=await api('?f='+k);
    if(r.status===204){if(!local)continue;if(local.size>3e6){skip++;continue}
      await api('?f='+k,{method:'PUT',body:await seal(await b2d(local))})}
    else if(!local)await idbp('put',k,await d2b(await unseal(await r.text())));
    sent.add(k)}
  return skip;
}
async function run(){
  const lk=document.querySelector('#lk'),sh=document.querySelector('#sheet');
  const ready=typeof mergeS==='function'&&!(lk&&lk.classList.contains('on'));
  btn.hidden=!ready;
  if(ready){guard();extend()}
  if(!ready||busy||(sh&&sh.classList.contains('on')))return;
  if(!cred)return say('Aktifkan sinkron');
  busy=true;
  try{
    const r=await api(''),etag=r.headers.get('x-etag');let remote=null;
    if(r.status!==204){
      remote=JSON.parse(await unseal(await r.text()));
      if(sh.classList.contains('on'))return;
      const before=canon(snap()),r2=JSON.parse(JSON.stringify(remote)),rr=r2.rs||0,lr=st.rs||0;
      if(rr>lr){for(const k in st.d)st.d[k].splice(0,st.d[k].length,...(r2.d[k]||[]));
        Object.assign(st,{rs:rr,notes:r2.nt||[],lg:r2.lg||[],tb:r2.tb||{},ntb:r2.ntb||{}});st.set.done={};Object.assign(st.set,r2.set)}
      else if(rr===lr){mergeS(r2);mergeLg(r2.lg)}
      if(canon(snap())!==before){window._dev=1;save();window._dev=0;render()}
    }
    await publishUsers();
    const me=window.vMe&&vMe(),view=me&&me.role!=='admin'&&!me.input,mine=snap();
    if(!view&&(!remote||canon(mine)!==canon(remote))){
      const p=await api('',{method:'PUT',headers:etag?{'x-match':etag}:{},body:await seal(JSON.stringify(mine))});
      if(p.status===409)return say('Diulang sebentar lagi');
    }
    const skip=await files();
    say(skip?skip+' lampiran >3MB belum tersinkron':'Tersinkron '+new Date().toLocaleTimeString('id-ID',{hour:'2-digit',minute:'2-digit'}));
  }catch(e){
    if(e.name==='OperationError'||/Sandi/.test(e.message)){cred=null;say('Sandi salah, ketuk')}
    else say(navigator.onLine?'Gagal sinkron':'Offline')
  }finally{busy=false}
}
// daftar user: dikelola di perangkat utama, perangkat lain hanya mengambil
const LS=localStorage,U='?f=Fusers01';
const getUsers=async()=>{const r=await api(U);return r.status===204?null:JSON.parse(await unseal(await r.text()))};
async function publishUsers(){
  if(!LS.getItem('pr_master'))return;
  const A=JSON.parse(LS.getItem('pr_auth'));if(!A||!A.users)return;
  let id=LS.getItem('pr_uid');if(!id){id=hex(crypto.getRandomValues(new Uint8Array(8)));LS.setItem('pr_uid',id)}
  const c=await getUsers();if(c&&c.id!==id)return;
  if(c&&canon([c.users,c.devs])===canon([A.users,A.devs]))return;
  await api(U,{method:'PUT',body:await seal(JSON.stringify({id,users:A.users,devs:A.devs}))});
}
async function pullUsers(){
  if(!LS.getItem('pr_cloud')||!cred)return;
  try{const c=await getUsers(),A=JSON.parse(LS.getItem('pr_auth'));if(!c)return;
    const users=c.users.map(x=>{const o=A.users.find(y=>y.u===x.u);return !x.r&&o&&o.r&&o.p.s===x.p.s?{...x,r:o.r}:x});
    if(canon(users)!==canon(A.users)){LS.setItem('pr_auth',JSON.stringify({...A,users}));location.reload()}
  }catch(e){}
}
// perangkat baru: tidak ada "Buat akun", hanya aktivasi
if(!LS.getItem('pr_auth')&&!LS.getItem('pr_first')){
  const L=document.querySelector('#lk');
  L.innerHTML='<div style="font-size:44px">🔒</div><h3>Aktivasi perangkat</h3><p style="max-width:280px;text-align:center">Hanya untuk user terdaftar. Minta admin memasukkan sandi sinkron.</p><small id=aerr style="color:#d33;text-align:center;max-width:280px"></small><button class=pri id=ago>Masukkan sandi</button>';
  L.classList.add('on');
  document.querySelector('#ago').onclick=async()=>{const er=document.querySelector('#aerr');er.textContent='';
    try{cred=null;if(!await setup(true))return;
      const c=await getUsers();if(!c){
        // aplikasi yang benar-benar baru: boleh membuat admin pertama
        if((await api('')).status===204&&confirm('Aplikasi ini masih kosong. Jadikan perangkat ini perangkat utama dan buat akun admin pertama?')){LS.setItem('pr_first','1');LS.setItem('pr_master','1');location.reload();return}
        er.textContent='Daftar user belum ada. Buka dulu aplikasi di perangkat utama.';return}
      LS.setItem('pr_auth',JSON.stringify({users:c.users,devs:c.devs}));LS.setItem('pr_cloud','1');location.reload();
    }catch(e){er.textContent='Sandi salah atau tidak ada internet'}};
}
// ===== hak akses =====
const PERM={add:'Tambah data',edit:'Ubah data',del:'Hapus data',exp:'Export / backup / salin',imp:'Import / upload',rst:'Reset data'};
const ROLE={'Hanya lihat':[],'Input':['add'],'Editor':['add','edit'],'Supervisor':['add','edit','del','exp'],'Penuh':Object.keys(PERM)};
const permOf=u=>u.perm||(u.input?['add','edit','del']:[]);
const who=()=>window.vMe&&vMe();
const can=p=>{const m=who();return !m||m.role==='admin'||permOf(m).includes(p)};
const baseput=window.vput;
window.vput=v=>{const m=who();
  if(m&&m.role!=='admin'&&!window._dev&&window._plain){
    const o=JSON.parse(window._plain),n=JSON.parse(v);let no='';
    for(const k in n.d){const a=new Map((o.d[k]||[]).map(r=>[r.id,canon(r)])),ids=new Set(n.d[k].map(r=>r.id));
      for(const r of n.d[k]){if(!a.has(r.id)){if(!can('add'))no='add'}else if(a.get(r.id)!==canon(r)&&!can('edit'))no='edit'}
      for(const id of a.keys())if(!ids.has(id)&&!can('del'))no='del'}
    if(no){for(const k in st.d)st.d[k].splice(0,st.d[k].length,...(o.d[k]||[]));st.tb=o.tb||{};st.notes=o.notes||[];st.L=o.L;
      setTimeout(()=>{render();alert('Akunmu tidak punya izin: '+PERM[no])});return}
  }
  baseput(v)};
function mergeLg(l){
  const key=e=>e.t+'|'+e.id+'|'+e.a,all=new Map((st.lg||[]).map(e=>[key(e),e]));
  (l||[]).forEach(e=>all.has(key(e))||all.set(key(e),e));
  st.lg=[...all.values()].sort((a,b)=>b.t-a.t).slice(0,300);
}
const wrap=(f,make)=>{const fn=window[f];if(typeof fn!=='function'||(fn.w&&fn.w[f]))return;const w=make(fn);w.w={...fn.w,[f]:1};w.g=fn.g;window[f]=w};
function extend(){
  // catat siapa dan perangkat apa di Riwayat bawaan
  wrap('logA',fn=>function(...a){const top=(st.lg||[])[0];fn.apply(this,a);const e=(st.lg||[])[0];
    if(e&&e!==top){const m=who(),A=JSON.parse(LS.getItem('pr_auth')||'{}'),c=st.dv||(st.set&&st.set.dv)||'?';
      e.ch=[...(e.ch||[]),'Oleh '+(m?m.u:'?')+' · '+((A.devs||[]).find(d=>d[1]===c)||[c])[0]]}});
  wrap('vExp',fn=>function(){const m=who();return fn()+(m&&m.role==='admin'&&!LS.getItem('pr_cloud')?'<div class=it style="display:block"><b>👥 Hak akses user</b><p><button class=pri onclick="openAkses()">Atur akses</button></p></div>':'')});
  wrap('rstGo',fn=>function(){const ok=document.querySelector('#rk').value.trim().toUpperCase()==='HAPUS'&&can('rst');fn.apply(this,arguments);
    if(ok){st.rs=Date.now();window._dev=1;save();window._dev=0;run()}});
}
function guard(){
  const G={exp:['expData','expH','expJ','expX','cpAll','cpS'],imp:['impJ','impM','impPdf','impX','impXL'],rst:['rstAll','rstGo','jpReset','jpUndo','jpFromLog']};
  for(const p in G)for(const f of G[p]){const fn=window[f];if(typeof fn!=='function'||fn.g)continue;
    const w=function(...a){if(!can(p))return alert('Akunmu tidak punya izin: '+PERM[p]);return fn.apply(this,a)};w.g=1;window[f]=w}
}
const esc2=t=>String(t).replace(/[&<>"]/g,c=>'&#'+c.charCodeAt(0)+';');
const ab={};
window.openAkses=()=>{
  if(!cred)return alert('Aktifkan sinkron dulu');
  if(!LS.getItem('pr_master')){if(!confirm('Jadikan perangkat INI perangkat utama? Daftar user di sini akan dipakai semua perangkat.'))return;
    LS.setItem('pr_master','1');LS.setItem('pr_uid',LS.getItem('pr_uid')||hex(crypto.getRandomValues(new Uint8Array(8))))}
  const devs=JSON.parse(LS.getItem('pr_auth')).devs||[],users=vUsers().filter(u=>u.role!=='admin');
  const box=document.createElement('div');box.style.cssText='position:fixed;inset:0;z-index:60;overflow:auto;background:#fff;color:#333;padding:16px';
  const ck=(cls,val,text,on)=>`<label style="display:flex;flex-direction:row;gap:8px"><input type=checkbox class=${cls} value="${val}" style="width:auto"${on?' checked':''}>${text}</label>`;
  box.innerHTML='<h3>Hak akses user</h3>'+(users.length?'':'<p>Belum ada user. Buat dulu lewat “Tambah user”.</p>')+users.map(u=>`<details data-u="${esc2(u.u)}"><summary style="padding:8px 0"><b>${esc2(u.u)}</b></summary>
  <label>Peran<select class=role><option value="">– atur sendiri –</option>${Object.keys(ROLE).map(r=>`<option>${r}</option>`).join('')}</select></label>
  ${Object.entries(PERM).map(([k,t])=>ck('p',k,t,permOf(u).includes(k))).join('')}
  <label>Perangkat<select class=dev>${devs.map(d=>`<option value="${esc2(d[1])}"${d[1]===u.dev?' selected':''}>${esc2(d[0])}</option>`).join('')}</select></label>
  <p>Menu yang boleh dibuka:</p>${MI.filter(x=>x[0]!=='home').map(x=>ck('m',x[0],x[1]+' '+x[2],!u.menus||u.menus.includes(x[0]))).join('')}</details>`).join('')+'<p id=ast></p><button class=pri id=asv>Simpan &amp; kirim</button> <button id=acl>Tutup</button><p><button id=apw>🔑 Ganti sandi sinkron</button></p>';
  document.body.appendChild(box);
  box.onchange=e=>{if(e.target.className==='role'&&e.target.value)e.target.closest('details').querySelectorAll('.p').forEach(c=>c.checked=ROLE[e.target.value].includes(c.value))};
  box.querySelector('#apw').onclick=async()=>{const m=box.querySelector('#ast'),o=cred;
    try{if(await setup('ganti'))m.textContent='✅ Sandi sinkron diganti'}catch(e){cred=o;m.textContent='❌ Gagal mengganti sandi'}};
  box.querySelector('#acl').onclick=()=>box.remove();
  box.querySelector('#asv').onclick=async()=>{const st_=box.querySelector('#ast');st_.textContent='Mengirim…';
    try{box.querySelectorAll('details').forEach(d=>{const u=vUsers().find(x=>x.u===d.dataset.u),get=c=>[...d.querySelectorAll(c+':checked')].map(i=>i.value);
        u.perm=get('.p');u.dev=d.querySelector('.dev').value;vSet(u.u,u.perm.some(p=>['add','edit','del'].includes(p)),get('.m'))});
      const A=JSON.parse(LS.getItem('pr_auth'));
      await api(U,{method:'PUT',body:await seal(JSON.stringify({id:LS.getItem('pr_uid'),users:A.users,devs:A.devs}))});
      st_.textContent='✅ Tersimpan dan terkirim';
    }catch(e){st_.textContent='❌ Gagal terkirim, cek internet lalu coba lagi'}};
};
// perangkat ditentukan user utama, bukan dipilih saat login
function fixDev(){
  const g=document.querySelector('#gd'),i=document.querySelector('#gu');if(!g||!i)return;
  const A=JSON.parse(LS.getItem('pr_auth')||'null'),u=A&&A.users.find(x=>x.u===i.value.trim().toLowerCase());
  const adm=u&&u.role==='admin';g.closest('label').style.display=adm?'':'none';
  if(u&&!adm){const d=u.dev||((A.devs||[])[0]||[])[1];if(d){if(![...g.options].some(o=>o.value===d))g.add(new Option(d,d));g.value=d}}
}
['input','click','keydown','focusout'].forEach(t=>document.addEventListener(t,fixDev,true));setInterval(fixDev,500);
btn.onclick=()=>cred?run():setup();btn.hidden=true;document.body.appendChild(btn);
if(LS.getItem('pr_auth')||LS.getItem('pr_first'))kv('readonly').then(async c=>{cred=c;await pullUsers();run()});
setInterval(run,20000);setInterval(()=>{const lk=document.querySelector('#lk');if(typeof mergeS==='function'&&!lk.classList.contains('on')){guard();extend()}},1000);setInterval(()=>{const sh=document.querySelector('#sheet');if(!(sh&&sh.classList.contains('on')))pullUsers()},30000);addEventListener('online',run);document.addEventListener('visibilitychange',run);
if('serviceWorker'in navigator)navigator.serviceWorker.register('sw.js');
})();
// pindahkan lencana Netlify ke kanan atas, paling atas
document.head.insertAdjacentHTML('beforeend','<style>#nl-badge-frame{top:calc(0px + env(safe-area-inset-top,0px))!important;bottom:auto!important;left:auto!important;right:4px!important;transform:scale(.65)!important;transform-origin:top right!important}</style>');
// tombol sinkron: kecil, transparan, bisa digeser
(()=>{const b=document.getElementById('sbtn');if(!b)return;
Object.assign(b.style,{bottom:'auto',left:'4px',top:'44px',fontSize:'9px',padding:'3px 6px',minHeight:'0',opacity:'.45',touchAction:'none',boxShadow:'none',background:'transparent',border:'1px solid #999',color:'inherit'});
const put=(x,y)=>{b.style.left=Math.max(0,Math.min(x,innerWidth-40))+'px';b.style.top=Math.max(0,Math.min(y,innerHeight-24))+'px'};
try{const p=JSON.parse(localStorage.getItem('pr_btn'));if(p)put(p[0],p[1])}catch(e){}
let s,moved=false;
b.addEventListener('pointerdown',e=>{s=[e.clientX,e.clientY,b.offsetLeft,b.offsetTop];moved=false;b.setPointerCapture(e.pointerId)});
b.addEventListener('pointermove',e=>{if(!s)return;const x=e.clientX-s[0],y=e.clientY-s[1];if(Math.abs(x)+Math.abs(y)>6)moved=true;if(moved)put(s[2]+x,s[3]+y)});
const end=()=>{if(s&&moved)try{localStorage.setItem('pr_btn',JSON.stringify([b.offsetLeft,b.offsetTop]))}catch(e){}s=null};
b.addEventListener('pointerup',end);b.addEventListener('pointercancel',end);
const tap=b.onclick;b.onclick=()=>{if(!moved)tap();moved=false};
})();
