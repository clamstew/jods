// Turns the answer key (file + heading) into section ids, and scores the picks.
import fs from 'fs';import {readSections} from '../scripts/build-search-index.mjs';
const dir=process.argv[2],docs=new URL('../../../docs/docs/',import.meta.url).pathname;
const clean=h=>h.toLowerCase().replace(/\{#.*\}/,'').replace(/[^\p{L}\p{N}]+/gu,' ').trim();
const secs=readSections();const byPage={};for(const s of secs)(byPage[s.id.split('#')[0]]??=[]).push(s);
function idOf({file,heading}){const page=file.replace(/\.mdx?$/,'').replace(/(^|\/)index$/,'');const list=byPage[page];const m=list.filter(s=>clean(s.title)===clean(heading));if(m.length)return m.map(s=>s.id);
 const h4=list.filter(s=>s.text.split('\n').some(l=>/^#{4,} /.test(l)&&clean(l.replace(/^#+/,''))===clean(heading)));if(h4.length)return h4.map(s=>s.id);
 const src=fs.readFileSync(docs+file,'utf8');if(src.split('\n').some(l=>/^# /.test(l)&&clean(l)===clean(heading)))return [page];console.error('NO MATCH',file,heading);return[]}
const key=JSON.parse(fs.readFileSync(dir+'/key.json'));
const all=key.map(k=>({id:k.id,q:k.question,kind:k.kind,coverage:k.coverage,ids:k.answers.flatMap(idOf)}));
fs.writeFileSync(process.argv[3],JSON.stringify(all.filter(x=>x.ids.length)));
fs.writeFileSync(process.argv[4],JSON.stringify(all.filter(x=>!x.ids.length)));
const faq=fs.readFileSync(new URL('questions.txt',import.meta.url),'utf8').trim().split('\n').filter(l=>l[0]!='#').map(l=>l.split('|')[1].split(','));
const picks=fs.readFileSync(new URL('picks.txt',import.meta.url),'utf8').trim().split('\n').slice(1).map(l=>l.split('|'));
const T={};const text=id=>secs.find(s=>s.id===id).text;const pageTok={};for(const s of secs)pageTok[s.id.split('#')[0]]=(pageTok[s.id.split('#')[0]]??0)+(s.text.length+s.title.length+6)/4;
let entry=0,pg=0,n=0;const miss=[];
for(const [id,e,p] of picks){const k=all[id-1];if(!k.ids.length){console.log('none in docs:',id,k.q,'-> entry',e,'page',p);continue}
 const [a,b]=e.split(',').map(Number);const fa=a?faq[a-1]:[],fb=b?faq[b-1]:[];const has=l=>l.some(i=>k.ids.includes(i));
 const r={first:has(fa.slice(0,1)),any:has(fa),any2:has(fa)||has(fb),page:k.ids.some(i=>i.split('#')[0]===p)};
 n++;entry+=Math.min(1200,text(fa[0]).length)/4+fa.slice(1).join(' ').length/4;pg+=pageTok[p];
 for(const g of [k.kind,k.coverage,'ALL']){const t=T[g]??={n:0,first:0,any:0,any2:0,page:0};t.n++;for(const x in r)t[x]+=+r[x]}
 if(!r.any||!r.page)miss.push([id,k.q,r.any?'':'ENTRY '+e,r.page?'':'PAGE '+p].join(' | '))}
console.table(T);console.log('entry tokens',Math.round(entry/n),'page tokens',Math.round(pg/n));console.log(miss.join('\n'));
