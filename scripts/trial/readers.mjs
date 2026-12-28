// node scripts/trial/readers.mjs [dist] [seconds] [first seed] [features]: after each turn every subscriber, element and computed value must show the newest state
import { resolve } from 'node:path';
const [, , dist='dist', seconds='30', first='1', feat='writes,stops,throws,elements,computed,arrays,getters'] = process.argv;
const dir=resolve(dist), has=f=>feat.split(',').includes(f);
globalThis.HTMLElement=class{ getAttribute(){return null} get firstElementChild(){return null} hasAttribute(){return false} setAttribute(){} };
globalThis.customElements={define(){},get(){}};
const {store,computed,onUpdate,json}=await import(dir+'/index.js');
const {JodsElement}=await import(dir+'/element.js');
const tick=()=>new Promise(r=>setImmediate(r));
let loops=0; console.error=(...a)=>{ if(String(a[0]).includes('again and again')) loops++; }; console.warn=()=>{};
const res=fn=>{try{return JSON.stringify(fn())??'u'}catch(e){return 'E '+e.message}};
async function program(seed){
  let x=((seed*7919)%2147483646)+1; const rnd=n=>(x=(x*48271)%2147483647)%n; const log=[];
  const S=[0,1,2].map(i=>{const o={flag:!!rnd(2),n:rnd(4),d:0,list:[{v:1},{v:2}],o:{a:1}}; if(has('getters')) Object.defineProperties(o,{g:{get(){return this.n+this.list.length},enumerable:true},sw:{get(){return this.flag?this.o.a:this.n},enumerable:true}}); return store(o)});
  const any=()=>rnd(3);
  const C=[];
  if(has('computed')) for(let i=0;i<5;i++){ const a=any(),b=any(),c=any(),kind=rnd(7), p=C.length?C[rnd(C.length)]:null, q=C.length?C[rnd(C.length)]:null;
    const fn=[()=>S[a].flag?S[b].n:S[c].n, ()=>p&&S[a].flag?p():S[b].list.length, ()=>S[a].list.map(r=>r.v).join(), ()=>p?String(p())+(q&&S[c].flag?String(q()):''):S[a].o.a, ()=>{if(S[a].n%3===1) throw new Error('t'+S[b].n); return S[c].d}, ()=>Object.keys(S[a].o).join()+('k1' in S[b].o), ()=>json(S[a]).n+String(S[b].g??S[c].flag)][kind];
    const v=computed(fn); v.now=fn; v.desc=`c${i} kind ${kind} S${a},S${b},S${c}`; C.push(v); }
  const probes=[i=>S[i].n, i=>S[i].d, i=>S[i].list.map(r=>r.v), i=>S[i].list[1]?.v, i=>S[i].list.length, i=>S[i].o.a, i=>Object.keys(S[i].o), i=>'k1' in S[i].o, i=>S[i].o.k1, i=>S[i].flag?S[(i+1)%3].n:S[(i+2)%3].o.a,
    i=>[...S[i].list].map(r=>r.v), i=>S[i].list.find(r=>r.v>2)?.v, ()=>0];
  if(has('getters')) probes.push(i=>S[i].g, i=>S[i].sw);
  const probe=()=>{ const k=rnd(probes.length+(C.length?C.length*2:0)), i=any(); if(k<probes.length) return Object.assign(()=>probes[k](i),{desc:`p${k}(S${i})`}); const c=C[(k-probes.length)%C.length]; return Object.assign(()=>c(),{desc:c.desc.slice(0,2)}) };
  const R=new Map(); let id=0;
  const mk=(isEl)=>{ const me=++id, a=probe(), b=probe(), own=any(), whole=!rnd(5);
    const gate=probe(), flips=!rnd(4);
    const act = has('writes')&&!rnd(3) ? rnd(4) : -1, t=any(), thr=has('throws')&&!rnd(4)?1+rnd(3):0, stops=has('stops')&&!rnd(8);
    const see=()=>res(()=>{ const g=flips? res(gate) : ''; const sel = flips&&g.length%2; const v=[res(a), sel?'':res(b)]; if(whole) v.push(res(()=>({...json(S[own]), flag:S[own].flag, list:S[own].list.map(r=>r.v), o:{...S[own].o}, n:S[own].n, d:S[own].d}))); return v; });
    const r={me,saw:'',runs:0,see,isEl,desc:`${me} ${isEl?'element':'sub on S'+own} reads ${a.desc},${b.desc}${flips?' flips by '+gate.desc:''}${whole?' whole':''}${act>=0?' act'+act+' S'+t:''}${thr?' throws'+thr:''}${stops?' stops':''}`};
    const body=()=>{ r.runs++; r.saw=see();
      if(act===0 && S[t].n>2) S[t].n=0; if(act===1) S[t].d=S[own].n*10; if(act===2 && S[t].list.length>4) S[t].list.splice(0,2); if(act===3 && S[t].o.a>3) { S[t].o={a:0}; }
      if(stops&&r.runs===2) drop([...R.keys()][rnd(R.size)]);
      if(thr && r.runs%(thr+1)===0) throw new Error('boom'); };
    if(isEl){ class E extends JodsElement{ render(){ body() } } const el=new E(); el.localName='x-e'; r.el=el; r.stop=()=>el.disconnectedCallback(); R.set(me,r); el.connectedCallback(); }
    else { R.set(me,r); try{ r.stop=onUpdate(S[own],body) }catch(e){ R.delete(me) } }
    log.push('come '+r.desc); };
  const drop=k=>{ const r=R.get(k); if(!r)return; r.stop?.(); R.delete(k); log.push('go '+k) };
  const W=[()=>S[any()].n=rnd(5), ()=>S[any()].flag=!S[any()].flag, ()=>{const i=any();S[i].flag=!S[i].flag}, ()=>S[any()].o.a=rnd(6), ()=>S[any()].o={a:rnd(3)}, ()=>{const i=any(); if(rnd(2)) S[i].o.k1=rnd(3); else delete S[i].o.k1},
    ()=>S[any()].list.push({v:rnd(6)}), ()=>S[any()].list.splice(rnd(3),rnd(2)), ()=>S[any()].list.sort((p,q)=>p.v-q.v), ()=>S[any()].list.reverse(), ()=>{const l=S[any()].list; if(l.length) l[rnd(l.length)]={v:rnd(6)}}, ()=>{const l=S[any()].list; if(l.length){const r=l[rnd(l.length)]; if(r) r.v++}}, ()=>{const l=S[any()].list; l.length=rnd(l.length+1)}, ()=>S[any()].list=[{v:rnd(5)}], ()=>{const i=any(),j=any(); S[i].list=S[j].list.map(r=>({v:r?.v??0}))}, ()=>{const i=any(); if(S[i].list[0]) S[i].o=S[i].list[0]}];
  for(let turn=0;turn<60;turn++){
    for(let j=1+rnd(3);j--;){ const k=rnd(W.length+7); if(k<3&&R.size<10) mk(has('elements')&&!rnd(4)); else if(k<4) drop([...R.keys()][rnd(R.size||1)]); else if(k<7&&C.length){ const c=C[rnd(C.length)]; res(c) } else if(k>=7){ W[k-7](); log.push('write '+(k-7)) } else {const w=rnd(W.length); W[w](); log.push('write '+w)} }
    const before=loops; await tick(); log.push('-- tick');
    if(loops>before) return null;
    for(const c of C){ const s=res(c), n=res(c.now); if(s!==n) return `computed ${c.desc}: ${s} but fn gives ${n}\n`+log.join('\n'); }
    await tick(); if(loops>before) return null;
    for(const r of R.values()){ const n=r.see(); if(r.saw!==n) return `STALE ${r.desc}\n saw ${r.saw}\n now ${n}\n`+log.join('\n'); }
    await tick();
  }
  for(const r of R.values()) r.stop(); await tick();
}
const end=Date.now()+seconds*1000; let n=0,bad=0,best;
for(let s=+first;Date.now()<end;s++){ n++; let p; try{p=await program(s)}catch(e){p='CRASH '+e.stack.slice(0,600)} if(p){ bad++; if(!best||p.length<best.p.length) best={s,p}; } }
process.stdout.write(`${n} programs, ${bad} wrong, ${loops} loop reports\n`); if(best) process.stdout.write('seed '+best.s+' '+best.p.split('\n').slice(0,4).join('\n')+'\n...\n'+best.p.split('\n').slice(-40).join('\n')+'\n');
process.exit(0);
