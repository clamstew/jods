// sessions of 3 clients, each with its own wrong clock, everyone connected at the end: do all sides agree?
import {store,history,sync,save,load} from "./it-lib.mjs";const real=Date.now;let skew=0;Date.now=()=>real()+skew;let errs=0;console.error=()=>errs++;const J=JSON.stringify;
for(const [name,range] of [["minutes",10*6e4],["up to 11 h either way",11*36e5],["up to 23 h either way",23*36e5],["up to 2 days",48*36e5]]){let differ=0,N=700;errs=0;for(let seed=1;seed<=N;seed++){let x=(seed*2654435761)>>>0||1;const r=n=>{x^=x<<13;x>>>=0;x^=x>>>17;x^=x<<5;x>>>=0;return x%n};
 const st=()=>({l:[{id:1,t:"a"},{id:2,t:"b"}],m:[],n:0}),S=[0,1,2,3].map(()=>store(st())),o=S.map((_,i)=>i?r(2*range)-range:0),w=[];const as=(i,f)=>{skew=o[i];try{return f()}finally{skew=0}};
 for(let c=1;c<4;c++){const A=new EventTarget,B=new EventTarget;A.send=d=>w.push([B,d,0]);B.send=d=>w.push([A,d,c]);as(c,()=>sync(S[c],A));as(0,()=>sync(S[0],B))}
 const hear=()=>{const [t,d,i]=w.shift();as(i,()=>t.dispatchEvent(Object.assign(new Event("message"),{data:d})))};
 for(let k=0;k<20;k++){const c=1+r(3),s=S[c];as(c,()=>{const l=s.l;[()=>l.push({id:c+"_"+k,t:"x"}),()=>l.length&&l.splice(r(l.length),1),()=>{if(l[0])l[0].t="e"+k},()=>{s.n=k},()=>{if(l.length)s.m.push(l.pop())}][r(5)]()});if(r(2))while(w.length&&r(4))hear()}
 while(w.length)hear();if(new Set(S.map(s=>J(s))).size>1)differ++}console.log("clocks wrong by",name,": differ",differ,"of",N,", refused messages",errs)}
