// models: name -> async embed(texts[]) -> Float32Array[]
import {performance} from 'perf_hooks';
export async function load(name){
 const t=performance.now();let f;
 if(name==='potion'){const m=await import('@yarflam/potion-base-8m');f=x=>m.embed(x)}
 if(name==='ternlight'){const m=await import('@ternlight/base');f=async x=>x.map(s=>m.embed(s))}
 if(name==='minilm'){const m=await import('@clay-design-system/embeddings');const e=await (m.createEmbedder??m.createQueryEmbedder??m.loadEmbedder??m.default)();f=async x=>{const o=[];for(const s of x)o.push(await (e.embed?e.embed(s):e(s)));return o}}
 await f(['warm up']);return{f,start:performance.now()-t}}
export const dot=(a,b)=>{let s=0;for(let i=0;i<a.length;i++)s+=a[i]*b[i];return s};
export function chunks(s,words){const t=[`${s.trail} ${s.title}`];if(words&&s.words)t.push(...s.words.split(', '));const c=s.text.replace(/```[^\n]*\n/g,'').replace(/```/g,'').replace(/\]\([^)]*\)/g,']').replace(/[|\-]{3,}/g,' ').replace(/\s+/g,' ');for(let i=0;i<c.length&&i<3000;i+=450)t.push(`${s.title}: ${c.slice(i,i+500)}`);return t}
export async function index(f,idx,words){const out=[];for(const s of idx)out.push(await f(chunks(s,words)));return out}
export function vsearch(q,vecs,idx,n=5){return vecs.map((v,i)=>({id:idx[i].id,score:Math.max(...v.map(x=>dot(q,x)))})).sort((a,b)=>b.score-a.score).slice(0,n)}
export function fuse(lists,n=5){const m=new Map();for(const l of lists)l.forEach((h,i)=>m.set(h.id,(m.get(h.id)??0)+1/(10+i)));return[...m].sort((a,b)=>b[1]-a[1]).slice(0,n).map(([id,score])=>({id,score}))}
