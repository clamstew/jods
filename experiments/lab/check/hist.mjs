const L=await import("./five.production.mjs"),{store,computed,rhistory,JodsElement,batch,persist,html}=L;
const t=(n,f)=>{try{console.log(n,JSON.stringify(f()))}catch(e){console.log(n,"THROWS",e.message)}};
t("computed added later, undo",()=>{const s=store({n:1});const h=rhistory(s);s.d=computed(()=>s.n*2);s.n=5;h.undo();const a=[s.n,s.d];h.undo();return [...a,s.d===undefined]});
t("undo one that throws in a subscriber",()=>{const s=store({n:1});const h=rhistory(s);s.n=2;s.subscribe(()=>{if(s.n===1)throw Error("x")});try{h.undo()}catch{}return [s.n,h.canUndo]});
t("subscriber that writes",()=>{const s=store({n:1,d:0});const h=rhistory(s);s.subscribe(()=>{s.d=s.n*2});s.n=5;s.n=6;const k=h.index;h.undo();return [k,s.n,s.d,h.index,h.canRedo]});
t("Map inside",()=>{const s=store({m:new Map([["a",1]])});const h=rhistory(s);s.m=new Map([["a",2]]);h.undo();return [...s.m]});
t("getter on root",()=>{const s=store({a:1,get b(){return this.a*2}});const h=rhistory(s);s.a=2;h.undo();s.a=5;return [s.a,s.b]});
t("limit then undo all",()=>{const s=store({n:0});const h=rhistory(s,{limit:3});for(let i=1;i<9;i++)s.n=i;while(h.canUndo)h.undo();return s.n});
