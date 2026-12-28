import{a as G}from"./chunk-AUEPB5B7.js";import{b as z,d as b,e as J,f as g,g as T,i as K,j as v,k as C,l as I}from"./chunk-Q7P7WFEV.js";var h=globalThis,st=t=>{h.CLOCK&&(h.hold=(h.hold||0)+1)},it=()=>{if(h.CLOCK&&h.hold&&!--h.hold){let t=h.held;h.held=0,t?.()}};var q=(t,e)=>{if(!h.CLOCK)return e();st();try{return e()}finally{it()}};function nt(...t){let e=[],i=[],m={w:new Set,v:o=>{let l=t[o]();return e[o]!==l&&(e[o]=l,i[o]=b.gen),i[o]},is:o=>e[o]};return m.s=m}var F=t=>Array.isArray(t)?t.slice():Object.defineProperties({},Object.getOwnPropertyDescriptors(t)),A=t=>{try{return JSON.stringify(t)}catch{return NaN}},Q=(t,e)=>t.length!==e.length?["length"]:Object.keys({...t,...e}).filter(i=>t[i]!==e[i]&&A(t[i])!==A(e[i])),H,ot=t=>H=t,L=class{constructor(e,{maxEntries:i=50,throttleMs:m=0,active:o=!0}={}){let{s:l}=e[z],a=[],n=0,d=new Map,w,$,P=0,j=0,O=()=>[...d].some(([s,[,c]])=>Q(c,s)[0]),f=nt(()=>!!n||O(),()=>!!a[n]&&!O(),()=>n+ +O()),U=s=>{j||(d.size||($=H?.eventPhase&&H.inputType,g(f)),d.has(s.o)||d.set(s.o,[s,F(s.o)]))},B=s=>s&&d.forEach((c,p)=>s.has(p)||s.set(p,[...c])),D=()=>{if(O()){let s=a[n-1],c=Date.now();w&&c-P<m?B(s):($&&$===w&&c-P<1e3&&[...d].every(([p,[,u]])=>s.has(p)&&Q(u,p).every(y=>s.get(p)[1][y]!==u[y]))||(a.length=n,a.push(d),a.length>i&&a.shift(),n=a.length),w=$||1,P=c)}else[a[n-1],a[n]].forEach(B);d.size&&g(f),d=new Map},E=s=>{this.flush();let c=A(l.x.o),p;for(;(p=a[s<0?n-1:n])&&A(l.x.o)===c;){n+=s;for(let[u,y]of p){let[_,tt]=y;y[1]=F(u);for(let et in u)delete u[et];Array.isArray(u)&&(u.length=0),Object.defineProperties(u,Object.getOwnPropertyDescriptors(tt)),J(_)}}g(f),j=1,T(),j=0},N=s=>({get:()=>(f.v(s),b.cur?.l.push(f,s,b.gen),f.is(s))});Object.defineProperties(this,{canUndo:N(0),canRedo:N(1),currentIndex:N(2)}),this.undo=()=>E(-1),this.redo=()=>E(1),this.travelTo=s=>{for(this.flush();s<n&&n;)E(-1);for(;s>n&&a[n];)E(1)},this.flush=()=>{b.due&&T(),D(),w=0},this.clear=()=>{this.flush(),a=[],n=0,b.gen++,g(f)},this.destroy=()=>{l.i.delete(U),l.h.delete(D)},o&&(globalThis.addEventListener?.("input",ot,!0),(l.i||(l.i=new Set)).add(U),(l.h||(l.h=new Set)).add(D))}},V=(t,e)=>new L(t,e);var rt=t=>typeof t?.id=="string"&&typeof t.name=="string"&&typeof t.packed=="boolean",r=v({items:[]});G(r,"packing-list",{validate:t=>Array.isArray(t.items)&&t.items.every(rt)});var x=V(r,{maxEntries:1e3}),W=K(()=>r.items.filter(t=>!t.packed).length);function X(t){r.items.push({id:crypto.randomUUID(),name:t,packed:!1})}function Y(t){r.items=r.items.filter(e=>e.id!==t)}function M(t,e){let i=r.items.findIndex(o=>o.id===t),m=i+e;m<0||m>=r.items.length||q(r,()=>{let[o]=r.items.splice(i,1);r.items.splice(m,0,o)})}var k=v({text:""}),Z=t=>t.target.value,S=class extends C{static props={item:null};state=v({draft:null});finish(e){let{draft:i}=this.state;i!==null&&i!==e.name&&(e.name=i),this.state.draft=null}render({item:e}){return e?I`
      <input
        type="checkbox"
        aria-label="Packed"
        data-testid="packed"
        .checked=${e.packed}
        @change=${()=>e.packed=!e.packed}
      />
      <input
        aria-label="Name"
        data-testid="name"
        .value=${this.state.draft??e.name}
        @input=${i=>this.state.draft=Z(i)}
        @blur=${()=>this.finish(e)}
      />
      <button data-testid="up" @click=${()=>M(e.id,-1)}>Up</button>
      <button data-testid="down" @click=${()=>M(e.id,1)}>Down</button>
      <button data-testid="remove" @click=${()=>Y(e.id)}>Remove</button>
    `:null}};S.define("item-row");var R=class extends C{submit(){k.text.trim()&&X(k.text.trim()),k.text="",this.querySelector("form input").focus()}render(){return I`
      <h1>Packing list</h1>
      <form @submit=${()=>this.submit()}>
        <input
          aria-label="New thing"
          data-testid="new-item"
          .value=${k.text}
          @input=${e=>k.text=Z(e)}
        />
        <button data-testid="add">Add</button>
      </form>
      <p data-testid="left">${W()} left</p>
      <button data-testid="undo" ?disabled=${!x.canUndo} @click=${()=>x.undo()}>
        Undo
      </button>
      <button data-testid="redo" ?disabled=${!x.canRedo} @click=${()=>x.redo()}>
        Redo
      </button>
      <ul>
        ${r.items.map(e=>I`<li key=${e.id} data-testid="item">
            <item-row .item=${e}></item-row>
          </li>`)}
      </ul>
    `}};R.define("packing-list");
