import fs from 'fs';import {readSections,readWords,findStale} from '/tmp/claude-0/s/136392346579/scratchpad/day/docs-search/packages/mcp/scripts/build-search-index.mjs';
const {DocSearch,formatHits}=await import('/tmp/claude-0/s/136392346579/scratchpad/day/docs-search/packages/mcp/dist/search.js');
const idx=JSON.parse(fs.readFileSync('frozen-index.json')),hid=JSON.parse(fs.readFileSync('hid.json')),none=JSON.parse(fs.readFileSync('none.json'));
const faq=fs.readFileSync('faq.txt','utf8').trim().split('\n').filter(l=>l[0]!='#').map(l=>{const[q,a]=l.split('|');return{q,a:a.split(',')}});
const score=(n,s,page)=>{const r=[0,0,0];let t=0;for(const x of hid){const h=s.search(x.q,5).map(h=>h.id);const k=h.findIndex(i=>page?x.ids.some(a=>a.split('#')[0]===i.split('#')[0]):x.ids.includes(i));if(k==0)r[0]++;if(k>=0&&k<3)r[1]++;if(k>=0)r[2]++;t+=formatHits(s,s.search(x.q,3)).length/4}console.log(n,r.join('/'),'of',hid.length,'tok',Math.round(t/hid.length))};
const nw=idx.map(s=>({...s,words:''}));
const first=new Map();for(const f of faq)first.set(f.a[0],(first.get(f.a[0])??'')+' '+f.q);
score('plain',new DocSearch(nw));score('plain, list questions as headings of first section',new DocSearch(nw.map(s=>({...s,title:s.title+(first.get(s.id)??'')}))));
const allm=new Map();for(const f of faq)for(const a of f.a)allm.set(a,(allm.get(a)??'')+' '+f.q);
score('same, all mapped sections',new DocSearch(nw.map(s=>({...s,title:s.title+(allm.get(s.id)??'')}))));
score('A',new DocSearch(idx));score('A page-level',new DocSearch(idx),1);score('plain page-level',new DocSearch(nw),1);
// keyword search in the list
const L=new DocSearch(faq.map((f,i)=>({id:String(i),title:f.q,trail:'',words:'',text:f.a.map(a=>{const s=idx.find(s=>s.id===a);return s.title+' '+s.words}).join(' ')})));
const r=[0,0,0];for(const x of hid){const h=L.search(x.q,5).map(h=>faq[h.id].a);const k=h.findIndex(a=>a.some(i=>x.ids.includes(i)));if(k==0)r[0]++;if(k>=0&&k<3)r[1]++;if(k>=0)r[2]++}console.log('keyword search picks list entry',r.join('/'));
const tl=id=>Math.min(1200,idx.find(s=>s.id===id).text.length)/4;
console.log('entry with all its sections, tok',Math.round(faq.reduce((s,f)=>s+f.a.reduce((n,a)=>n+tl(a)+20,0),0)/faq.length),'first only',Math.round(faq.reduce((s,f)=>s+tl(f.a[0]),0)/faq.length),'list tok',fs.readFileSync('faq.txt','utf8').split('\n').map(l=>l.split('|')[0]).join('\n').length/4);
for(const x of none){const h=new DocSearch(idx).search(x.q,1);console.log('none:',x.q.slice(0,50),h[0]?.id,h[0]?.score.toFixed(1))}
const S=new DocSearch(idx);console.log('median top score answerable',hid.map(x=>S.search(x.q,1)[0].score).sort((a,b)=>a-b).filter((_,i)=>i%6==0).map(x=>x.toFixed(1)).join(' '));
for(const c of ['full','partial']){let k=0,n=0,p=0;for(const x of hid.filter(x=>x.coverage===c)){n++;if(S.search(x.q,3).some(h=>x.ids.includes(h.id)))k++;if(new DocSearch(nw).search(x.q,3).some(h=>x.ids.includes(h.id)))p++}console.log(c,'A',k,'plain',p,'of',n)}
const nd=readSections('/tmp/claude-0/s/136392346579/scratchpad/day/embed-try/newdocs/docs/docs');const st=findStale(nd,readWords());console.log('docs-text: stale',Object.fromEntries(Object.entries(st).map(([k,v])=>[k,v.length])),'of',nd.length);
score('new docs plain page',new DocSearch(nd.map(s=>({...s,words:''}))),1);const W=readWords();score('new docs A (old words) page',new DocSearch(nd.map(s=>({...s,words:W[s.id]?.[1]??''}))),1);
const pt={};for(const s of nd)pt[s.id.split('#')[0]]=(pt[s.id.split('#')[0]]??0)+(s.text.length+s.title.length+6)/4;
const pk=fs.readFileSync('../docs-search/packages/mcp/search-lab/picks.txt','utf8').trim().split('\n').slice(1).map(l=>l.split('|')[2]).filter(Boolean);console.log('page tokens for picks, new docs',Math.round(pk.reduce((s,p)=>s+(pt[p]??console.log('gone',p)??0),0)/pk.length));
