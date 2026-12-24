import fs from 'fs';import {performance} from 'perf_hooks';import {load,index,vsearch,fuse} from './embed.mjs';
const P='/tmp/claude-0/s/136392346579/scratchpad/day/docs-search/packages/mcp';
const {DocSearch,formatHits}=await import(P+'/dist/search.js');
const idx=JSON.parse(fs.readFileSync(P+'/dist/search-index.json'));
const qs=JSON.parse(fs.readFileSync(process.argv[2]));// [{q,ids,kind}]
const A=new DocSearch(idx),plain=new DocSearch(idx.map(s=>({...s,words:''})));
const kinds=[...new Set(qs.map(x=>x.kind))];const details={};
async function run(n,f){const R={},rows=[];let tok=0,ms=0;for(const x of qs){const t=performance.now();const h=(await f(x.q)).map(h=>h.id);ms+=performance.now()-t;const k=h.slice(0,5).findIndex(i=>x.ids.includes(i));const page=h.slice(0,3).some(i=>x.ids.some(a=>a.split('#')[0]===i.split('#')[0]));for(const g of [x.kind,'ALL']){const r=R[g]??=[0,0,0,0,0];r[4]++;if(k===0)r[0]++;if(k>=0&&k<3)r[1]++;if(k>=0)r[2]++;if(page)r[3]++}tok+=formatHits(A,h.slice(0,3).map(id=>({id}))).length/4;rows.push({q:x.q,kind:x.kind,k,top:h.slice(0,3),want:x.ids})}
details[n]=rows;console.log(n.padEnd(24),'top1/3/5/page3',R.ALL.slice(0,4).join('/'),'of',R.ALL[4],'tok',Math.round(tok/qs.length),'ms/q',(ms/qs.length).toFixed(2),'|',kinds.map(k=>`${k} ${R[k][1]}/${R[k][4]}`).join(', '))}
await run('plain BM25',q=>plain.search(q,5));await run('A words',q=>A.search(q,5));
const h=createHash(JSON.stringify(idx));function createHash(s){let a=0;for(const c of s)a=(a*31+c.charCodeAt(0))|0;return a>>>0}
for(const m of process.env.M?[]:['potion','ternlight','minilm']){const {f,start}=await load(m);console.log(m,'start ms',Math.round(start));for(const w of [false,true]){const file=`vec-${m}-${w}-${h}.json`;let v;if(fs.existsSync(file))v=JSON.parse(fs.readFileSync(file)).map(a=>a.map(x=>Float32Array.from(x)));else{const t=performance.now();v=await index(f,idx,w);console.log('index',Math.round(performance.now()-t),'ms, vectors',v.flat().length);fs.writeFileSync(file,JSON.stringify(v.map(a=>a.map(x=>[...x].map(n=>+n.toFixed(4))))))}
const q1=async q=>(await f([q]))[0];
await run(`${m}${w?'+words':''}`,async q=>vsearch(await q1(q),v,idx));
await run(`${m}${w?'+words':''}+BM25`,async q=>fuse([vsearch(await q1(q),v,idx,20),(w?A:plain).search(q,20)]))}}
fs.writeFileSync(process.argv[3],JSON.stringify(details,null,1));
