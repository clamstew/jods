// random programs vs a plain-object mirror and vs fresh reads
const [,,lib,N=3000,flags=""]=process.argv; const L=await import(`./${lib}.production.mjs`); const {store,computed,batch,json}=L;
const F=new Set(flags.split(",")); let bad={},ran=0,errs=0;
const S=(v)=>JSON.stringify(v,(k,x)=>x instanceof Map?{}:x instanceof Set?["S",...x]:x===undefined?"__u":typeof x==="number"&&x!==x?"NaN":x&&typeof x==="object"&&!Array.isArray(x)?Object.fromEntries(Object.entries(x).sort((a,b)=>a[0]<b[0]?-1:1)):x);
for(let seed=1;seed<=N;seed++){
 let x=(seed*2654435761)>>>0; const rnd=n=>{x^=x<<13;x>>>=0;x^=x>>>17;x^=x<<5;x>>>=0;return x%n};
 let id=0; const item=()=>({id:++id,n:rnd(5),tags:[rnd(3),rnd(3)],sub:{v:rnd(4),list:[{q:rnd(3)}]}});
 const init=()=>{const o={a:rnd(4),b:"b"+rnd(3),u:{name:"n",deep:{v:rnd(3),arr:[[1],[2,3]]}},rows:[item(),item(),item()],m:new Map([["k",1]]),dict:{p:item()}};
   if(F.has("getter"))Object.defineProperty(o,"g",{get(){return this.a*10+(this.rows.length)},enumerable:true,configurable:true});return o};
 const save=x; const s0=init(),t0=init(); x=save;id=0; const p0=init(),q0=init();
 const st=[store(s0),store(t0)], pl=[p0,q0];
 // expressions run on both
 const E=[(s)=>s.a,s=>s.b,s=>s.g,s=>s.u?.name,s=>s.u?.deep?.v,s=>s.u?.deep?.arr.map(z=>z.join("")).join("|"),s=>s.rows.map(r=>r.id+":"+r.n+":"+r.sub?.v).join(),s=>s.rows.filter(r=>r.n>1).map(r=>r.tags.join("")).join(),
  s=>s.rows.reduce((z,r)=>z+r.n,0),s=>s.rows.some(r=>r.n===4),s=>s.rows.findIndex(r=>r.id===s.a+1),s=>s.rows.at(-1)?.sub?.list?.[0]?.q,s=>Object.keys(s).sort().join(),s=>Object.entries(s.dict).map(([k,v])=>k+(v?.n)).sort().join(),s=>"p" in s.dict,s=>s.extra,
  s=>JSON.stringify(s.rows),s=>{let o="";for(const r of s.rows)o+=r.id;return o},s=>[...s.rows].sort((a,b)=>a.n-b.n||a.id-b.id).map(r=>r.id).join(),s=>s.rows.toSorted((a,b)=>b.id-a.id).map(r=>r.n).join(),s=>{const {a,...rest}=s;return S(Object.keys(rest).sort())},
  s=>s.rows.flatMap(r=>r.tags).join(""),s=>s.m.get("k"),s=>s.rows.length?s.rows[0].tags.includes(1):0,s=>s.rows.indexOf(s.rows[1]),s=>s.rows.lastIndexOf(s.rows.at(-1)),s=>S(s.dict),s=>s.rows.slice(1,3).map(r=>r.sub?.list?.length).join(),s=>Object.hasOwn(s,"extra"),s=>s.rows.every(r=>r.tags.length),s=>s.u&&Object.values(s.u).length,s=>{let c="";for(const k in s.dict)c+=k;return c},s=>S(json({...s,g:0,getter:0}))];
 const comps=[]; const expr=()=>{const f=E[rnd(E.length)],g=E[rnd(E.length)],i=rnd(2),j=rnd(2),c=comps.length&&rnd(2)?comps[rnd(comps.length)]:0,cond=rnd(3)===0;
   return {live:()=>(c?c.live():"")+"/"+(cond?(st[i].a>1?f(st[i]):g(st[j])):f(st[i])+"/"+g(st[j])),plain:()=>(c?c.plain():"")+"/"+(cond?(pl[i].a>1?f(pl[i]):g(pl[j])):f(pl[i])+"/"+g(pl[j]))}};
 for(let k=rnd(4);k--;){const e=expr();const c=computed(e.live);comps.push({live:()=>c(),plain:e.plain})}
 const subs=[]; const add=()=>{const e=expr(),w={e,i:rnd(2)};w.off=st[w.i].subscribe(()=>{w.seen=e.live()});subs.push(w)}; for(let k=1+rnd(4);k--;)add();
 const M=[ (s,r)=>{s.a=r(4)},(s,r)=>{s.b="b"+r(3)},(s,r)=>{if(s.u)s.u.name="n"+r(3)},(s,r)=>{if(s.u?.deep)s.u.deep.v=r(3)},(s,r)=>{s.u=r(3)?{name:"z",deep:{v:r(3),arr:[[r(3)],[]]}}:null},(s,r)=>{const z=s.u?.deep?.arr;if(z?.[1])z[1].push(r(4))},(s,r)=>{const z=s.u?.deep?.arr;if(z)z.reverse()},
  (s,r)=>{s.rows.push(item())},(s,r)=>{s.rows.unshift(item(),item())},(s,r)=>s.rows.pop()?.id,(s,r)=>s.rows.shift()?.id,(s,r)=>s.rows.splice(r(4),r(3),...(r(2)?[item()]:[])).map(q=>q.id).join(),(s,r)=>{s.rows.sort((a,b)=>a.n-b.n)},(s,r)=>{s.rows.reverse()},(s,r)=>{s.rows.length=Math.min(s.rows.length,r(5))},
  (s,r)=>{const i=r(4);if(s.rows[i])s.rows[i].n=r(5)},(s,r)=>{const i=r(4);if(s.rows[i])s.rows[i].tags.push(r(3))},(s,r)=>{const i=r(4);if(s.rows[i]?.sub)s.rows[i].sub.v++},(s,r)=>{const i=r(4);if(s.rows[i])s.rows[i].sub={v:9,list:[]}},(s,r)=>{const i=r(4);if(s.rows[i])delete s.rows[i].sub},
  (s,r)=>{const k=r(4);s.rows=s.rows.filter(q=>q.n!==k)},(s,r)=>{const k=r(5);s.rows=s.rows.map(q=>q.n===k?{...q,n:0}:q)},(s,r)=>{const a=s.rows[0],b=s.rows[1];if(a&&b){s.rows[0]=b;s.rows[1]=a}},(s,r)=>{if(s.rows.length>1)[s.rows[0],s.rows[1]]=[s.rows[1],s.rows[0]]},(s,r)=>{s.extra=r(3)},(s,r)=>{delete s.extra},(s,r)=>{s.dict["k"+r(3)]=item()},(s,r)=>{delete s.dict["k"+r(3)]},(s,r)=>{if(s.dict.k1)s.dict.k1.n=r(5)},
  (s,r)=>{s.m=new Map([["k",r(5)]])},(s,r)=>{if(s.rows.length>1)s.rows.copyWithin(0,1,2)},(s,r)=>{const o=s.rows.pop();if(o){s.rows.unshift(o);o&&(s.rows[0].n=r(5))}},(s,r)=>{if(s.rows[0])s.dict.p=s.rows[0]},(s,r)=>{if(s.dict.p)s.dict.p.n=r(5)},(s,r)=>{Object.assign(s,{a:r(4),b:"q"})},(s,r)=>{s.rows.forEach(q=>{q.n=(q.n+1)%5})},(s,r)=>{for(let i=s.rows.length-1;i>=0;i--)if(s.rows[i].n===2)s.rows.splice(i,1)},(s,r)=>{if(s.rows[1])s.rows[1].tags.length=0},(s,r)=>{s.dict={...s.dict,z:item()}},(s,r)=>s.rows.sort((a,b)=>a.id-b.id)[0]?.id,(s,r)=>{if(s.rows[2])s.rows[s.rows.length+0]=item()}];
 const log=[]; const report=(k,...a)=>{bad[k]=(bad[k]||0)+1;if(bad[k]<=2)console.log(k,"seed",seed,"last",log.slice(-3).join(" ; "),...a)};
 outer: for(let step=0;step<20;step++){ran++;
  if(rnd(10)===0&&subs.length)subs.splice(rnd(subs.length),1)[0].off();else if(rnd(10)===0)add();
  const ops=rnd(4)===0?1+rnd(4):1,which=rnd(2),two=rnd(3)===0; const plan=Array.from({length:ops},()=>[M[rnd(M.length)],rnd(1e6)+1,two?rnd(2):which]);
  plan.forEach(p=>log.push(String(p[0]).slice(6,60)));
  const run=(arr)=>plan.map(([f,sd,w])=>{let y=sd;const r=n=>(y=(y*48271)%2147483647)%n;return f(arr[w],r)});
  const id0=id,x0=x;let r1,r2,e1,e2;try{r1=ops>1?batch(st[which],()=>run(st)):run(st)}catch(e){e1=e.message}id=id0;x=x0;try{r2=run(pl)}catch(e){e2=e.message}
  if(e1!==e2){report("error",e1,"|",e2);break}
  if(S(r1)!==S(r2)){report("returned",S(r1),S(r2));break}
  for(const i of [0,1])if(S(json(st[i]))!==S(pl[i])){report("state",S(json(st[i])).slice(0,300),S(pl[i]).slice(0,300));break outer}
  for(const c of comps)if(c.live()!==c.plain()){report("computed",c.live(),c.plain());break outer}
  for(const w of subs)if(w.seen!==w.e.plain()){report("effect-stale",w.seen,w.e.plain());break outer}
 }
}
console.log(lib,"steps",ran,"bad",JSON.stringify(bad));
