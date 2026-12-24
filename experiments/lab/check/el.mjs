import { createRequire } from "node:module"; import {readFileSync} from "node:fs"; const { chromium } = createRequire("/tmp/jods-bench/package.json")("playwright-core");
const b=await chromium.launch({executablePath:"/opt/pw-browsers/chromium"});
for(const lib of ["v45","five"])for(const env of ["production","development"]){
 const p=await b.newPage(); const pe=[];p.on("pageerror",e=>pe.push(e.message.slice(0,80)));
 await p.route("http://localhost:9/**",r=>r.request().url().endsWith("lib.mjs")?r.fulfill({contentType:"text/javascript",body:readFileSync(`./${lib}.${env}.mjs`,"utf8").replace(/^globalThis.HTMLElement.*/m,"")}):r.fulfill({contentType:"text/html",body:"<!doctype html><body></body>"}));
 await p.goto("http://localhost:9/");
 const r=await p.evaluate(async()=>{const L=await import("/lib.mjs");const {store,computed,html,JodsElement,define,batch}=L;const tick=()=>new Promise(r=>setTimeout(r,5));let n=0;console.error=()=>{};
  const show=(render,init={})=>{const t="x-"+n++;define(t,class extends JodsElement{render(){return render(this)}});const e=document.createElement(t);Object.assign(e,init);document.body.append(e);return e};
  // want: a fresh element. got: the one that lived
  const cmp=async(name,s,render,act,noUpdate)=>{const el=show(render);await tick();const err=[];try{await act(s,el)}catch(e){err.push(e.message.slice(0,50))}await tick();const f=show(render);await tick();const clean=x=>x.textContent.replace(/\s+/g," ");out[name]=(clean(el)===clean(f)?"ok":"STALE got "+clean(el)+" want "+clean(f))+(err.length?" threw "+err:"");el.remove();f.remove()};
  const out={};const R=()=>store({rows:[{id:1,day:"Mon",t:"a",done:false,n:1},{id:2,day:"Tue",t:"b",done:false,n:2},{id:3,day:"Tue",t:"c",done:false,n:3}],q:"",sel:0,o:{x:1}});let s;
  s=R();await cmp("group headers (let last)",s,()=>{let last;return html`${s.rows.map(r=>{const h=r.day!==last;last=r.day;return html`<p key=${r.id}>${h?"["+r.day+"]":""}${r.t}</p>`})}`},s=>{s.rows[1].day="Mon"});
  s=R();await cmp("number only open rows (let n)",s,()=>{let n=0;return html`${s.rows.map(r=>html`<p key=${r.id}>${r.done?"-":++n}${r.t}</p>`)}`},s=>{s.rows[0].done=true});
  s=R();await cmp("running total",s,()=>{let n=0;return html`${s.rows.map(r=>{n+=r.n;return html`<p key=${r.id}>${n}</p>`})}`},s=>{s.rows[0].n=9});
  s=R();await cmp("total after list, collected in map",s,()=>{let n=0;const l=s.rows.map(r=>{n+=r.n;return html`<p key=${r.id}>${r.t}</p>`});return html`${l}<b>${n}</b>`},s=>{s.rows[0].n=9});
  s=R();await cmp("max after list, collected in map",s,()=>{let m=0;const l=s.rows.map(r=>{m=Math.max(m,r.n);return html`<p key=${r.id}>${r.t}</p>`});return html`${l}<b>${m}</b>`},s=>{s.rows[0].n=9});
  s=R();await cmp("collect errors into array in map",s,()=>{const bad=[];const l=s.rows.map(r=>{if(r.n>5)bad.push(r.t);return html`<p key=${r.id}>${r.t}${r.n}</p>`});return html`${l}<b>${bad.join()}</b>`},s=>{s.rows[0].n=9});
  s=R();await cmp("any flag: some row done",s,()=>{let any=false;const l=s.rows.map(r=>{if(r.done)any=true;return html`<p key=${r.id}>${r.t}</p>`});return html`${l}<b>${any?"clear":""}</b>`},s=>{s.rows[0].done=true});
  s=R();await cmp("seen set (dupes)",s,()=>{const seen=new Set();return html`${s.rows.map(r=>{const d=seen.has(r.day);seen.add(r.day);return html`<p key=${r.id}>${d?"dup":""}${r.t}</p>`})}`},s=>{s.rows[0].day="Tue"});
  s=R();await cmp("parent state",s,()=>{const {sel,q}=s;return html`${s.rows.map((r,i)=>html`<p>${i}${r.id===sel?"*":""}${q}${r.t}</p>`)}`},s=>{s.sel=2;s.q="z";s.rows.unshift({id:9,t:"n"})});
  s=R();let lang="en";await cmp("module variable, then a row edit (no update())",s,()=>html`${s.rows.map(r=>html`<p>${lang}${r.t}</p>`)}`,s=>{lang="fr";s.rows[0].t="zz"});
  s=R();const m=new Map([[1,"x"]]);await cmp("Map outside store, then other key write",s,()=>html`${s.q}${s.rows.map(r=>html`<p>${m.get(r.id)}${r.t}</p>`)}`,s=>{m.set(2,"y");s.rows[0].t="k"});
  s=R();await cmp("helper reads field on this without update",s,el=>html`${s.rows.map(r=>html`<p>${el.mode}${r.t}</p>`)}`,(s,el)=>{s.rows[0].t="q"});
  s=R();await cmp("filter+sort+map",s,()=>html`${s.rows.filter(r=>!r.done).sort((a,b)=>b.n-a.n).map((r,i)=>html`<p>${i}${r.t}${r.n}</p>`)}`,s=>{s.rows[0].n=10;s.rows[1].done=true});
  s=R();await cmp("nested map with outer index",s,()=>html`${s.rows.map((r,i)=>html`<p>${s.rows.map((q,j)=>html`<i>${i*j}${q.t}${r.t}</i>`)}</p>`)}`,s=>{s.rows[1].t="W"});
  s=store({user:{name:"Ann"},x:1});s.hi=computed(()=>"Hi "+s.user.name);const t=store({k:0});const e2=show(()=>html`${t.k}`);
  {const el=show(()=>html`${s.user?s.hi:"login"} ${s.x}`);await tick();const er=[];try{s.user=null}catch(e){er.push(e.message)}await tick();try{s.x=2}catch(e){er.push(e.message)}t.k=5;await tick();out["logout: computed throws while user is null"]=el.textContent+" | other store: "+e2.textContent+(er.length?" | the write threw: "+er:"");}
  {const s2=store({user:{name:"Ann"}});s2.hi=computed(()=>"Hi "+s2.user.name);let c=[];s2.subscribe(()=>{c.push(s2.user?s2.hi:"login")});const er=[];try{s2.user=null}catch(e){er.push(e.message)}t.k=6;let c2=[];const s3=store({z:1});s3.subscribe(()=>c2.push(s3.z));s3.z=2;out["same with subscribe"]=c.join()+" | later new store hears: "+c2+(er.length?" | threw "+er:"");}
  return out});
 console.log("\n##",lib,env,pe.length?pe:"");for(const k in r)console.log("  ",k+":",r[k]);
}
await b.close();
