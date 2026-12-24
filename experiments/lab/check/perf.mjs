const {lib}=process.env; const {store,computed,json,batch}=await import(`./${lib}.production.mjs`); const now=()=>performance.now();
const med=a=>a.sort((x,y)=>x-y)[a.length>>1]; const T=(f,n=15)=>med(Array.from({length:n},()=>{const t=now();f();return now()-t})); const mem=()=>{gc();gc();return process.memoryUsage().heapUsed/1e6}; const out={};
{const s=store({q:"",items:Array.from({length:1000},(_,i)=>({id:i,u:i%200,n:(i*7919)%1000})),users:Array.from({length:200},(_,i)=>({id:i,name:"u"+i}))});
 const m0=mem();let r;s.subscribe(()=>{r=s.items.map(i=>s.users.find(u=>u.id===i.u).name).join()});out["join find 1000x200: heap MB"]=(mem()-m0).toFixed(1);let k=0;
 out["  edit one item (ms)"]=T(()=>{s.items[5].u=(k++)%200}).toFixed(2);out["  write unread key of item"]=T(()=>{s.items[5].n=k++}).toFixed(2);out["  edit last item"]=T(()=>{s.items[999].u=(k++)%200}).toFixed(2)}
{const s=store({q:"",sel:0,items:Array.from({length:10000},(_,i)=>({id:i,n:(i*7919)%10000}))});const sorted=computed(()=>[...s.items].sort((a,b)=>a.n-b.n));const total=computed(()=>s.items.reduce((a,b)=>a+b.n,0));
 const m0=mem();let k=0;out["10k: sort computed first read ms"]=T(()=>{sorted()},1).toFixed(1);total();out["10k: heap MB of 2 computeds"]=(mem()-m0).toFixed(1);
 let seen;s.subscribe(()=>{seen=s.q+sorted().length+total()});out["10k: unrelated keystroke with effect on both ms"]=T(()=>{s.q+="a"}).toFixed(2);out["10k: unrelated key, then read computed ms"]=T(()=>{s.sel=k++;sorted();total()}).toFixed(2);
 const other=store({z:0});out["10k: write in OTHER store then read computed"]=T(()=>{other.z=k++;sorted();total()}).toFixed(2);out["10k: edit one n"]=T(()=>{s.items[7].n=k++}).toFixed(2);out["10k: push"]=T(()=>{s.items.push({id:k,n:k++})}).toFixed(2)}
{const s=store({items:Array.from({length:10000},(_,i)=>({id:i,n:i,d:{a:1}}))});let k=0;json(s);out["json 10k after one edit ms"]=T(()=>{s.items[5].n=k++;json(s)}).toFixed(2)}
{const s=store({items:Array.from({length:1000},(_,i)=>({id:i,sel:false}))});s.items.forEach(i=>s.subscribe(()=>i.sel));out["1000 subs: write each item (no batch) ms"]=T(()=>{for(const i of s.items)i.sel=!i.sel},5).toFixed(2)}
{const s=store({n:0});out["create+drop"]="";const o=store({m:Object.fromEntries(Array.from({length:2000},(_,i)=>["k"+i,0]))});for(let i=0;i<2000;i++){const key="k"+i;o.subscribe(()=>o.m[key])}out["2000 subs on 2000 keys of one object, 100 writes ms"]=T(()=>{for(let i=0;i<100;i++)o.m["k"+i]++},5).toFixed(2)}
console.log(JSON.stringify(out));
