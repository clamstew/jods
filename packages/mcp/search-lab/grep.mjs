import fs from 'fs';import {execFileSync} from 'child_process';
const {DocSearch,tokenize}=await import('/tmp/claude-0/s/136392346579/scratchpad/day/docs-search/packages/mcp/dist/search.js');
const idx=JSON.parse(fs.readFileSync('frozen-index.json')).map(s=>({...s,words:''})),hid=JSON.parse(fs.readFileSync('hid.json'));
const key=JSON.parse(fs.readFileSync('../search-eval/key.json'));const picks=fs.readFileSync('../docs-search/packages/mcp/search-lab/picks.txt','utf8').trim().split('\n').slice(1).map(l=>l.split('|')[2]);
const D='/tmp/claude-0/s/136392346579/scratchpad/day/docs-search/docs/docs';const all=idx.map(s=>s.title+' '+s.text).join('\n').toLowerCase();
let r=[0,0],tok=[],h=0;for(const x of hid){const p=picks[key.find(k=>k.question===x.q).id-1];const S=new DocSearch(idx.filter(s=>s.id.split('#')[0]===p));const top=S.search(x.q,3).map(h=>h.id);if(x.ids.includes(top[0]))r[0]++;if(top.some(i=>x.ids.includes(i)))r[1]++;
h+=idx.filter(s=>s.id.split('#')[0]===p).reduce((n,s)=>n+s.title.length/4+3,0);
const w=[...new Set(x.q.toLowerCase().match(/[a-z]{5,}/g))].map(w=>[w,all.split(w).length-1]).filter(a=>a[1]>0).sort((a,b)=>a[1]-b[1]).slice(0,2).map(a=>a[0]);
try{tok.push(execFileSync('grep',['-rniE',w.join('|'),D]).toString().replaceAll(D,'').length/4)}catch{tok.push(0)}}
tok.sort((a,b)=>a-b);console.log('page then keyword search inside it',r,'headings tok',Math.round(h/47),'grep two rarest words: median tok',Math.round(tok[23]),'mean',Math.round(tok.reduce((a,b)=>a+b)/47))
