var G=Symbol.for("jods.cv");var Zt,q=Symbol.for("jods.n"),vt=Symbol(),Me=(e,t=Object.getPrototypeOf(e))=>Array.isArray(e)||!t||t===Object.prototype,te=e=>typeof e=="object"&&e?e[q]:0,ee=e=>{let t=te(e);return t&&t.s.x===t?t.s:void 0},wt=e=>{let t=te(e);return t&&t.s.x!==t?t.o:e};var d=globalThis[Zt=Symbol.for("jods.7")]||(globalThis[Zt]={cur:void 0,gen:1,turn:1,page:{w:new Set},dirty:new Set,round:0}),{page:xt,dirty:H}=d;var K=(e,t)=>{let n=d.cur,s=e&&e.l,r;d.cur=e||null,e&&(e.l=[]);try{let o=t();return r=1,o}finally{if(d.cur=n,e&&!(r&&(e.l[0]||e.fn))){let o=new Set;$t(s,i=>o.add(i)),o.forEach(i=>lt(e,i))}}},kt=e=>{e.on=0,xt.w.delete(e),Ot(e)},ne=({l:e})=>{for(let t=0;t<e.length;t+=3)if(!(e[t].t<=e[t+2])&&e[t].v(e[t+1])>e[t+2])return!0},$t=(e,t,n={})=>{for(let s=0;s<e.length;s+=3){let r=e[s];r.fn?r.m!==n&&(r.m=n,$t(r.l,t,n)):r===e[s-3]||t(r.s)}},Ot=e=>{let{q:t}=e,n=e.q=new Set;e.on&&$t(e.l,s=>n.add(s)&&s.w.add(e)),t?.forEach(s=>n.has(s)||s.w.delete(e))},bt=e=>e.s.i?.forEach(t=>t(e)),F=(e,t)=>{let{s:n}=e,s=e.t=n.t=++d.gen;t!==void 0?(e.k||(e.k={}))[t]=s:(e.k=0,e.a=s);let r=d.copies?.get(e.o);r&&(r.old=1,r.up&&d.round++),W(n),n.e?.forEach(o=>o())},W=(e=xt)=>{H.add(e),!d.due&&(d.due=1,queueMicrotask(Y))},Y=()=>{if(d.due===2)return;d.due=2;let e=new Set;for(let t=99;H.size&&t>-9;t--){let n=[...H];H.clear(),t||console.error("[jods] Subscribers answer each other again and again.");for(let s of n)e.add(s),t>0&&gt(s.w,Ft);if(H.size||gt(xt.w,Ft),!H.size)for(let s of e)gt(s.h,r=>r())}H.clear(),d.due=0,d.turn++},gt=(e,t)=>e?.forEach(n=>{try{t(n)}catch(s){console.error(s)}}),Ft=e=>{try{for(let t=2;e.o||ne(e);)if(t--)e.f();else{e.o=0;for(let n=2;n<e.l.length;n+=3)e.l[n]=d.gen}}finally{e.d&&Ot(e)}},Xt=(e,t)=>{let{l:n}=d.cur;Array.isArray(e.o)&&(t=vt),(e.l!==n||e.j!==t)&&(e.l=n,e.j=t,n.push(e,t,d.gen))},at=class{constructor(t,n){this.o=t,this.s=n,this.t=0,this.x=new Proxy(t,this)}v(t){return t===vt?this.t:this.k?.[t]||this.a}get(t,n,s){if(n===q)return this;if(n==="toJSON"&&this.s.x===this&&!(n in t))return()=>Le(this.s);let r=Array.isArray(t)?t[n]:Reflect.get(t,n,s);return typeof r=="function"?r[G]?(d.cur?.l.push(this,n,d.gen),r.call(this.s.x.x)):Array.isArray(t)&&Ie.includes(n)?(...o)=>{o=o.map(wt),bt(this);let i=r.apply(t,o);return F(this),i===t?this.x:i}:r:typeof n=="symbol"?r:(d.cur&&Xt(this,n),this.s.wrap(r))}set(t,n,s){s=wt(s);let r=Object.getOwnPropertyDescriptor(t,n),o=r?.value;if(o?.[G]&&!s?.[G])return!!o.set&&(o.set.call(this.x,s),!0);if(r&&!r.get&&!r.set&&Object.is(o,s))return!0;if(bt(this),r?.set)r.set.call(this.x,s);else if(!Reflect.set(t,n,s))return!1;return F(this,n),!0}deleteProperty(t,n){let s=Object.hasOwn(t,n);return s&&bt(this),Reflect.deleteProperty(t,n)?(s&&F(this,(this.z=-~this.z)%999?n:void 0),!0):!1}keys(){d.cur&&Xt(this,vt)}has(t,n){return this.keys(),n in t}getOwnPropertyDescriptor(t,n){return this.keys(),Reflect.getOwnPropertyDescriptor(t,n)}ownKeys(t){return this.keys(),Reflect.ownKeys(t)}},Ie=["push","pop","shift","unshift","splice","sort","reverse","fill","copyWithin"],lt=(e,t)=>{e.l.push(t,0,d.gen)},Re=(e,t)=>e.d||t,Le=e=>(d.cur&&lt(d.cur,Re(d.cur,e)),{...e.x.o}),se=(e,t,n)=>{let s={l:[],d:e,f(){K(s,t),s.l.length||lt(s,e)}};return n?lt(s,e):s.f(),s.on=1,Ot(s),()=>kt(s)};function re(e){let t=new WeakMap,n={t:0,w:new Set,v:()=>n.t,wrap(r){if(r=wt(r),typeof r!="object"||!r)return r;let o=t.get(r);if(!o){if(r[q]||!Me(r))return r;t.set(r,o=new at(r,n))}return o.x}};n.s=n;let s=Object.getOwnPropertyDescriptors(e);for(let r in s){let{get:o,set:i,enumerable:a}=s[r];o&&(s[r]={value:Object.assign(function(){return o.call(this)},{[G]:!0,set:i}),enumerable:a,configurable:!0,writable:!0})}return n.x=new at(Object.defineProperties({},s),n),n.x.x}function U(e){let t=function(n){let s=this!==void 0&&this!==globalThis?this:n||t.me,r=d.cur;if(t.me&&s!==t.me){let o=(t.own||(t.own=new WeakMap)).get(s);return o||t.own.set(s,o=U(e)),o.call(s)}return r&&r!==t&&r.l.push(t,0,d.gen),t.b?(d.loop||(d.loop=[]),t.r):(t.me=s,t.u())};return t.fn=e,t.l=[],t.v=()=>{if(t.b)return d.loop||(d.loop=[]),t.n;try{t.u()}catch(n){if(!t.e)throw n}return t.n},t.u=()=>{if(t.by!==t.me||t.q!==d.gen){if(t.b=1,d.deep=-~d.deep,!t.n||t.by!==t.me||ne(t)){let n=t.r,s=t.e;t.by=t.me,t.e=0;try{t.r=K(t,()=>e.call(t.me))}catch(r){t.r=r,t.e=1}(!t.n||s||t.e||Object(t.r)===t.r||!Object.is(n,t.r))&&(t.n=d.gen)}t.b=0,t.q=d.gen,d.loop?.push(t),--d.deep||(d.loop?.forEach(n=>n===t||(n.n=n.q=0)),d.loop=void 0)}if(t.e)throw t.r;return t.r},Object.defineProperty(t,G,{value:!0}),t}function O(e){return re(e)}var X=Object.hasOwn,De=e=>/str|nu|boo/.test(typeof e),oe=(e,t)=>{let n=typeof e=="number";return typeof e=="boolean"?t!=null:t==null||n&&(!t.trim()||isNaN(t))?e:n?+t:t},ct=e=>{if(X(e,"_a"))return e._a;let t=e._a={},n=e.props,s=X(e,"props");n&&ct(Object.getPrototypeOf(e));for(let r in n)De(n[r])&&(t[r.toLowerCase()]=t[r.replace(/[A-Z]/g,"-$&").toLowerCase()]=r),s&&!X(e.prototype,r)&&Object.defineProperty(e.prototype,r,{get(){return r in this._pv?this._pv[r]:n[r]},set(o){Object.is(this[r],o)||(this._pv[r]=o,this.update())}});return t},ie=new Map;function qe(e){if(typeof e!="string")return e;let t=ie.get(e);return t||(ie.set(e,t=new CSSStyleSheet),t.replaceSync?.(e)),t}var Et=class e extends HTMLElement{constructor(){super(),this._pv={}}static get observedAttributes(){return Object.keys(ct(this))}static set observedAttributes(t){Object.defineProperty(this,"observedAttributes",{value:t,writable:!0})}static define(t){return typeof customElements<"u"&&Ue(t,this),this}get signal(){var t;return this._s?((t=this._s).ac||(t.ac=new AbortController)).signal:AbortSignal.abort()}attributeChangedCallback(t,n,s){let r=this.constructor,o=ct(r)[t];o?X(this,o)||(this[o]=oe(r.props[o],s)):this.update()}disconnectedCallback(){let t=this._s;if(this._s=null,!!t){kt(t);try{K(0,()=>this.ondisconnect?.())}finally{t.ac?.abort()}}}get root(){return this._root||this}connectedCallback(){if(this._s)return;let t=this.constructor,n=ct(t),s=this._pv,r=this;for(let i in n)n[i]in s||(s[n[i]]=oe(t.props[n[i]],r.getAttribute(i)??r.getAttribute(n[i])));for(let i in t.props)if(X(r,i)){let a=r[i];delete r[i],r[i]=a}if(!this._root){let i=this.constructor.shadow;this._root=i?this.shadowRoot||this.attachShadow(i==1?{mode:"open"}:i):this;let a=this.constructor.styles;if(a&&i)try{this._root.adoptedStyleSheets=[a].flat(9).map(qe)}catch(l){console.error(l)}K(0,()=>this.build?.(this.root))}let o=this._s={on:1,l:[],f:()=>o.o||this.update===e.prototype.update?this._paint():this.update()};d.page.w.add(o),K(0,()=>this.onconnect?.()),this._s===o&&this._paint()}update(){let t=this._s;t&&(t.o=1,W())}_paint(){let t=this._s||{l:[]};t.o=0;try{K(t,()=>{let n=this.render?.(this),s=this.root,r=n?.[Symbol.for("jods.render")];typeof r=="function"?r.call(n,s):(n===null||n===!1||n?.nodeType||Array.isArray(n))&&s.replaceChildren(...[n].flat(1/0).filter(o=>o!=null&&typeof o!="boolean")),this._s===t&&this.onrender?.()})}catch(n){console.error(n)}}},P=Et;function Ue(e,t){customElements.get(e)||customElements.define(e,t)}function ae(e,t,n,s,r,o){let i=-1,a;t.length&&e.contains(a=e.getRootNode().activeElement)&&n.forEach((p,h)=>t[h]>=0&&o(p,g=>g.contains(a)&&(i=h),e));let l=[];for(let p=n.length;p--;){let h=t[p];if(!(h>=0)||(p-i)*(h-t[i])<0)continue;let g=0,u=l.length;for(;g<u;){let y=g+u>>1;l[y][1]>h?g=y+1:u=y}l[g]=[n[p],h,l[g-1]]}let f=l.pop();for(let p of n){for(;f&&r(f[0]).parentNode!==e;)f=f[2];f?.[0]===p?f=f[2]:o(p,h=>e[e.moveBefore&&h.parentNode===e?"moveBefore":"insertBefore"](h,f?r(f[0]):s),e)}}var Be=Symbol.for("jods.render"),tt=/(?:<!--)?jods:(\d+)_(?:-->)?/g,We=[new WeakMap,new WeakMap],dt=Symbol(),et=Symbol(),St=Symbol(),V=Symbol(),z=class{constructor(t,n){this.strings=t,this.values=n}[Be](t){Nt(t,this)}};function b(e,...t){return new z(e,t)}var ze=(e,t)=>{let n=e.reduce((i,a,l)=>i+"jods:"+(l-1)+"_"+a).replace(/(<!--[^]*?-->)|<\w(?:(["'])[^]*?\2|[^>])*|jods:\d+_/g,(i,a)=>a?i.replace(tt,""):i[0]==="<"?i.replace(/(jods:\S*)\/$/,"$1 /"):`<!--${i}-->`),s=/<\w[^\s>]*-/.test(n),r=document.createElement("template");r.innerHTML=t?`<svg>${n}</svg>`:n;let o=(i,a)=>{let l=[],f=[],p=i.content,h=e.length,g=!0,u=a?p.firstChild:p,y=(w,m,v)=>{let A=document.createTextNode("");return l.push({i:w,t:"",n:ce(m),g:v,el:A}),A},T=w=>{for(let m of[...w.childNodes])if(m.nodeType===1){if(!g&&m.getAttribute("key")?.replace(tt,"")===""){let v=document.createElement("template");v.content.append(m.cloneNode(!0));let A=o(v);w.replaceChild(y(0,w,c=>new z(A,c)),m);continue}for(let{name:v,value:A}of[...m.attributes]){if(v.includes("jods:"))throw new TypeError("html: a value cannot be an attribute name");let c=A.split(tt),E=+c[1],S=v[0];if(c[1])if(m.removeAttribute(v),v==="key"&&g&&!c[3])h=E;else{let k=e[E].match(new RegExp(`(${v.replace(/\W/g,"\\$&")})\\s*=\\s*(?:"[^"]*|'[^']*|\\S*)$`,"i"))[1],x=v==="value"&&/^(input|textarea|select)$/.test(m.localName);(x||S==="."?f:l).push({i:E,t:S,n:k.replace(/^[.?@]/,""),g:c.join("")!==c[1]&&(D=>c.reduce((J,$,it)=>J+`${it%2?Tt(D[$]):$}`,"")),live:x?D=>""+Tt(D):/^\?(checked|selected)$/.test(v)&&Boolean,el:m})}}g=!1,T(m)}else(m.nodeType===8?!m.data.startsWith("jods:"):/^(TEXTAREA|TITLE|STYLE|SCRIPT)$/.test(w.tagName))?m.data=m.data.replace(tt,""):m.replaceWith(...m.data.split(tt).flatMap((v,A)=>A%2?y(+v,w):v||[]))};T(u),a&&u.replaceWith(...u.childNodes),p.firstChild?.data===""&&e!==ue&&p.prepend(""),!s&&p.childNodes.length===1&&(p=p.firstChild),l.push(...f);for(let w of l){w.at=[];for(let m=w.el,v;m!==p;m=v||m.parentNode)w.at.unshift(!(v=m.previousSibling))}return{root:p,key:h,parts:l,up:s}};return o(r,t)},le=(e,t)=>{let n=We[+t],s=e.parts?e:n.get(e);return s||n.set(e,s=ze(e,t)),s},ce=e=>/svg$/.test(e.namespaceURI)&&e.localName!=="foreignObject",pt=class{constructor(t,n,s){let r=this.t=le(t.strings,n),o=this.root=r.root.cloneNode(!0);this.s=t.strings,this.k=t.values[r.key]??void 0,this.v=[];let i=[];for(let a=o.nodeType===11?o.firstChild:o;a;a=a.nextSibling)i.push(a);this.n=i.slice(),!s&&!this.n[0]&&o.append(this.n[0]=document.createTextNode("")),this.at=r.parts.map(a=>a.at.reduce((l,f)=>f?l.firstChild:l.nextSibling,o)),r.up&&document.adoptNode&&(document.adoptNode(o),customElements.initialize?.(o),customElements.upgrade(o)),this.set(t.values,1)}handleEvent(t){let n=t.currentTarget,s=t.submitter;s!==void 0&&t.target==n&&!n.matches("[action],[method]")&&!s?.matches("[formaction],[formmethod]")&&t.preventDefault(),this.v[this.t.parts.find((r,o)=>r.t==="@"&&this.at[o]===n&&r.n===t.type).i].call(n,t)}set(t,n){let s=this.v,{parts:r}=this.t;this.v=t;for(let o=0;o<r.length;o++){let{i,t:a,n:l,g:f,live:p}=r[o],h=this.at[o],g=f?f(s):s[i],u=f?f(t):t[i];if(!(!n&&a!=="."&&u===g)){if(a==="@"){let y=typeof u=="function";y!==(typeof g=="function")&&h[y?"addEventListener":"removeEventListener"](l,this);continue}if(!a){He(h,u,l);continue}if(a!=="."){let y=a==="?"?!!u:u;if(typeof y=="boolean"&&!/^aria-/i.test(l)&&(y=y?"":null),y==null?h.removeAttribute(l):h.setAttribute(l,y),!p||!n&&h[l]!==p(g))continue;u=p(u),h.localName==="textarea"&&(h.defaultValue=u)}h[l]!==u&&(l==="value"?Je(h,u):h[l]=u)}}}},Tt=e=>e==null||e===!1?"":e,Je=(e,t)=>{let n=""+e.value,{selectionStart:s,selectionEnd:r,selectionDirection:o}=e;if(e.value=t,s==null||s===n.length||e.getRootNode().activeElement!==e)return;let i=e.value,a=l=>{let f=n.slice(0,l);return i.startsWith(f)?l:i.endsWith(n.slice(l))?i.length-n.length+l:f.split("").reduce((p,h)=>p+(i.slice(p,p+4).indexOf(h)+1||1),0)};e.setSelectionRange?.(a(s),a(r),o)},ue=["",""],de=e=>Array.isArray(e)?(e=[...e]).every(t=>t instanceof z)?e:e.flatMap(de):e==null||typeof e=="boolean"?[]:e.nodeType===11?e.firstChild?e[et]=[...e.childNodes]:e[et]||[]:[e.nodeType>0||e instanceof z?e:new z(ue,[String(e)])],ut=(e,t)=>t.nodeType?t[dt]===e&&t.parentNode:e.s===t.strings&&Object.is(e.k,t.values[e.t.key]??void 0)&&(e.set(t.values),1),jt=e=>e.n[0],At=(e,t,n)=>{if(e.root)t(e.root),e.root=0;else for(let s of e.n)s[et]?.forEach(r=>At(r,t,n)),(!n||s.parentNode===n)&&(s[dt]||e)===e&&t(s)},He=(e,t,n)=>{let s=e[et];if(!s){if(t==null||typeof t!="object")return void(e.data=t===!0?"":Tt(t));e.data="",s=[]}let r=de(t),o=e.parentNode,i=0,a=s.length,l=r.length;for(;i<a&&i<l&&ut(s[i],r[i]);)i++;for(;i<a&&i<l&&s[a-1].k!=null&&ut(s[a-1],r[l-1]);)a--,l--;if(i===a&&i===l)return;for(;s[a]&&jt(s[a]).parentNode!==o;a++)l++;let f=s.slice(i,a),p=new Map,h=[];for(let u=f.length;u--;)p.set(f[u].k??f[u],u);let g=r.slice(i,l).map((u,y)=>{let T=u.nodeType?u[dt]:u.values[le(u.strings,n).key],w=T==null?y:p.get(T),m=f[w];return!m||!ut(m,u)?u.nodeType?u[dt]={n:[u],root:u}:new pt(u,n):(f[w]=0,h[y]=w,m)});for(let u of f)u&&At(u,y=>u.s?.parts?y.replaceWith():y.remove());e[et]=[...s.slice(0,i),...g,...s.slice(a)],ae(o,h,g,s[a]?jt(s[a]):e,jt,At)};function Nt(e,t){if(!(t instanceof z))throw new TypeError("html`...` result required");let n=e[St];if(e[V])return void(e[V]=t);e[V]=t;try{n?.n[0]&&n.n.every(s=>s.parentNode===e)&&ut(n,t)||(e[St]=null,n=new pt(t,ce(e),1),e[V].strings===t.strings&&(e[St]=n,e.replaceChildren(n.root)))}finally{let s=e[V];e[V]=0,s!==t&&Nt(e,s)}}var B=globalThis,Ge=e=>{B.CLOCK&&(B.hold=(B.hold||0)+1)},Ke=()=>{if(B.CLOCK&&B.hold&&!--B.hold){let e=B.held;B.held=0,e?.()}};var pe=(e,t)=>{if(!B.CLOCK)return t();Ge();try{return t()}finally{Ke()}};function Ye(...e){let t=[],n=[],s={w:new Set,v:r=>{let o=e[r]();return t[r]!==o&&(t[r]=o,n[r]=d.gen),n[r]},is:r=>t[r]};return s.s=s}var fe=e=>Array.isArray(e)?e.slice():Object.defineProperties({},Object.getOwnPropertyDescriptors(e)),ft=e=>{try{return JSON.stringify(e)}catch{return NaN}},he=(e,t)=>e.length!==t.length?["length"]:Object.keys({...e,...t}).filter(n=>e[n]!==t[n]&&ft(e[n])!==ft(t[n])),_t,Qe=e=>_t=e,Pt=class{constructor(t,{maxEntries:n=50,throttleMs:s=0,active:r=!0}={}){let{s:o}=t[q],i=[],a=0,l=new Map,f,p,h=0,g=0,u=()=>[...l].some(([c,[,E]])=>he(E,c)[0]),y=Ye(()=>!!a||u(),()=>!!i[a]&&!u(),()=>a+ +u()),T=c=>{g||(l.size||(p=_t?.eventPhase&&_t.inputType,W(y)),l.has(c.o)||l.set(c.o,[c,fe(c.o)]))},w=c=>c&&l.forEach((E,S)=>c.has(S)||c.set(S,[...E])),m=()=>{if(u()){let c=i[a-1],E=Date.now();f&&E-h<s?w(c):(p&&p===f&&E-h<1e3&&[...l].every(([S,[,k]])=>c.has(S)&&he(k,S).every(x=>c.get(S)[1][x]!==k[x]))||(i.length=a,i.push(l),i.length>n&&i.shift(),a=i.length),f=p||1,h=E)}else[i[a-1],i[a]].forEach(w);l.size&&W(y),l=new Map},v=c=>{this.flush();let E=ft(o.x.o),S;for(;(S=i[c<0?a-1:a])&&ft(o.x.o)===E;){a+=c;for(let[k,x]of S){let[D,J]=x;x[1]=fe(k);for(let $ in k)delete k[$];Array.isArray(k)&&(k.length=0),Object.defineProperties(k,Object.getOwnPropertyDescriptors(J)),F(D)}}W(y),g=1,Y(),g=0},A=c=>({get:()=>(y.v(c),d.cur?.l.push(y,c,d.gen),y.is(c))});Object.defineProperties(this,{canUndo:A(0),canRedo:A(1),currentIndex:A(2)}),this.undo=()=>v(-1),this.redo=()=>v(1),this.travelTo=c=>{for(this.flush();c<a&&a;)v(-1);for(;c>a&&i[a];)v(1)},this.flush=()=>{d.due&&Y(),m(),f=0},this.clear=()=>{this.flush(),i=[],a=0,d.gen++,W(y)},this.destroy=()=>{o.i.delete(T),o.h.delete(m)},r&&(globalThis.addEventListener?.("input",Qe,!0),(o.i||(o.i=new Set)).add(T),(o.h||(o.h=new Set)).add(m))}},me=(e,t)=>new Pt(e,t);function Ct(e){return e=="__proto__"||e=="constructor"||e=="prototype"}var M=e=>Array.isArray(e)?2:e&&typeof e=="object";var C=JSON.stringify,Z=(e,t)=>{try{return JSON.parse(e||C(t))}catch{}},be=(e,t,n)=>{let s=e[q]?.o||e;for(let r in n&&s)r in t||typeof s[r]=="function"||delete e[r];for(let r in t)try{if(Ct(r)||s[r]?.[G])continue;let o=e[r],i=t[r],a=M(i);a&&a==M(o)?be(o,i,n||a>1):e[r]=i}catch{}M(t)>1&&(e.length=t.length)},ye=(e,t,n,s)=>{let r=M(n);r&&r==M(e[t])?be(e[t],n,s||r>1):n===void 0?delete e[t]:e[t]=n},ht=(...e)=>new Set(C(e).match(/"id":[^,}]+/g)).size,ge=(e,t,n,s)=>{let r=M(t);if(C(e)==C(t))return n;if(C(e)==C(n))return t;if(s>1||!r||r!=M(n))throw 0;for(let o in{...e,...n})t[o]=ge(e[o],t[o],n[o],r);return r>1?t.filter(C):t};function mt(e,t,n){let s=n||Object(t),r=typeof t=="string"?t:s.key||"jods",o=globalThis,{version:i,debounceMs:a=100}=s,l=c=>Ct(c)||s.include?.includes(c)==!1||s.exclude?.includes(c)||c=="version"&&i!=null,f,p={...Z("",e)},h,g,u=s.onError||console.error,y,T,w=c=>{if((c?.key??r)==r&&!(e[q].y&&c?.type))try{let E=!f,S=(f=localStorage).getItem(r),k=Z("",e),x=Z(S);M(x)==1&&i!=null&&i!==x.version&&(x=E&&(s.migrate?s.migrate(x):(g=S)&&0));let D;try{D=M(x)==1&&(s.validate?s.validate(x):1)}catch{}D?.valid??D?(g=S,h={...h,...x}):x=p,Y(),y=1;let J=2;for(let $ in!(e[q].y&&!E)&&h)try{if(!l($)&&C(x[$])!=C(p[$])){let it=(!c||T)&&C(k[$])!=C(p[$]);it&&J>1&&M(k[$])&&(J=1+ht(p,x)+ht(p,e)-ht(p,x,e)-ht(p));let Ce=it?Z("",ge(p[$],k[$],x[$],J)):x[$];ye(p,$,Z("",x[$]),!0),ye(e,$,Ce,!E)}}catch{}if(Y(),y=0,!c){k=Z("",e);for(let $ in k)l($)&&delete k[$];k.version=i??k.version,S&&S!=g&&!f.getItem(r+".backup")&&f.setItem(r+".backup",S),f.setItem(r,C(k)),h=p=k}}catch(E){f&&(u?.(E),u=s.onError,c||T||(T=s))}},m=()=>{clearTimeout(T),T&&w(T=0)},v=se(ee(e),()=>{!y&&f&&(clearTimeout(T),T=setTimeout(m,a),a||m())});w({});let A=c=>{o[c]?.("storage",w),o[c]?.("pageshow",w),o[c]?.("pagehide",m),o[c]?.("visibilitychange",m)};return f?A("addEventListener"):v(),()=>{A("removeEventListener"),v(),m()}}var Ve=e=>typeof e?.id=="string"&&typeof e.name=="string"&&typeof e.packed=="boolean",N=O({items:[]});mt(N,"packing-list",{validate:e=>Array.isArray(e.items)&&e.items.every(Ve)});var nt=me(N,{maxEntries:1e3}),ve=U(()=>N.items.filter(e=>!e.packed).length);function we(e){N.items.push({id:crypto.randomUUID(),name:e,packed:!1})}function xe(e){N.items=N.items.filter(t=>t.id!==e)}function Mt(e,t){let n=N.items.findIndex(r=>r.id===e),s=n+t;s<0||s>=N.items.length||pe(N,()=>{let[r]=N.items.splice(n,1);N.items.splice(s,0,r)})}var st=O({text:""}),ke=e=>e.target.value,It=class extends P{static props={item:null};state=O({draft:null});finish(t){let{draft:n}=this.state;n!==null&&n!==t.name&&(t.name=n),this.state.draft=null}render({item:t}){return t?b`
      <input
        type="checkbox"
        aria-label="Packed"
        data-testid="packed"
        .checked=${t.packed}
        @change=${()=>t.packed=!t.packed}
      />
      <input
        aria-label="Name"
        data-testid="name"
        .value=${this.state.draft??t.name}
        @input=${n=>this.state.draft=ke(n)}
        @blur=${()=>this.finish(t)}
      />
      <button data-testid="up" @click=${()=>Mt(t.id,-1)}>Up</button>
      <button data-testid="down" @click=${()=>Mt(t.id,1)}>Down</button>
      <button data-testid="remove" @click=${()=>xe(t.id)}>Remove</button>
    `:null}};It.define("item-row");var Rt=class extends P{submit(){st.text.trim()&&we(st.text.trim()),st.text="",this.querySelector("form input").focus()}render(){return b`
      <h1>Packing list</h1>
      <form @submit=${()=>this.submit()}>
        <input
          aria-label="New thing"
          data-testid="new-item"
          .value=${st.text}
          @input=${t=>st.text=ke(t)}
        />
        <button data-testid="add">Add</button>
      </form>
      <p data-testid="left">${ve()} left</p>
      <button data-testid="undo" ?disabled=${!nt.canUndo} @click=${()=>nt.undo()}>
        Undo
      </button>
      <button data-testid="redo" ?disabled=${!nt.canRedo} @click=${()=>nt.redo()}>
        Redo
      </button>
      <ul>
        ${N.items.map(t=>b`<li key=${t.id} data-testid="item">
            <item-row .item=${t}></item-row>
          </li>`)}
      </ul>
    `}};Rt.define("packing-list");async function Dt(e,t){let n=await fetch(e,t);if(!n.ok){let s=await n.json().catch(()=>null);throw new Error(s?.error??"The server has a problem. Please try again.")}return n.json()}var rt=O({stock:{}}),_=O({text:"",results:null,running:!1,failed:!1}),Lt=new AbortController;function qt(e=_.text){Lt.abort(),Lt=new AbortController;let{signal:t}=Lt,n=e.trim();Object.assign(_,{text:e,running:n!=="",failed:!1}),n?setTimeout(()=>Ze(n,t),200):_.results=null}async function Ze(e,t){if(!t.aborted){try{let n=await Dt(`/api/products?q=${encodeURIComponent(e)}`,{signal:t});if(t.aborted)return;_.results=n;for(let{id:s,stock:r}of n)rt.stock[s]=r}catch{if(t.aborted)return;_.results=null,_.failed=!0}_.running=!1}}setInterval(async()=>{try{Object.assign(rt.stock,await Dt("/api/stock"))}catch{}},5e3);var j=O({lines:[],email:"",note:""}),L=O({busy:!1,error:"",number:""}),$e=U(()=>j.lines.reduce((e,t)=>e+t.price*t.quantity,0)),Ut=U(()=>!L.busy&&j.email.trim()!==""&&j.lines.length>0&&j.lines.every(e=>e.quantity>0));function Oe({id:e,name:t,price:n}){let s=j.lines.find(r=>r.id===e);s?s.quantity++:j.lines.push({id:e,name:t,price:n,quantity:1})}async function Ee(){if(Ut()){Object.assign(L,{busy:!0,error:"",number:""});try{let{number:e}=await Dt("/api/orders",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({email:j.email.trim(),note:j.note,lines:j.lines.map(({id:t,quantity:n})=>({id:t,quantity:n}))})});L.number=e,Object.assign(j,{lines:[],email:"",note:""})}catch(e){L.error=e.message}L.busy=!1}}var Se=e=>`$${(e/100).toFixed(2)}`,yt=e=>e.target.value,Bt=class extends P{result(t){return b`
      <li key=${t.id} data-testid="result">
        <span data-testid="result-name">${t.name}</span>
        <span data-testid="result-price">${Se(t.price)}</span>
        <span data-testid="result-stock">${rt.stock[t.id]} in stock</span>
        <button data-testid="add-to-basket" @click=${()=>Oe(t)}>Add</button>
      </li>
    `}render(){return b`
      <h2>Products</h2>
      <input
        type="search"
        aria-label="Search"
        data-testid="search"
        .value=${_.text}
        @input=${t=>qt(yt(t))}
      />
      ${_.running&&b`<p data-testid="searching">Searching…</p>`}
      ${_.failed&&b`<p data-testid="search-error">
        The search failed.
        <button data-testid="retry" @click=${()=>qt()}>Try again</button>
      </p>`}
      ${_.results?.length===0&&b`<p data-testid="no-results">Nothing found</p>`}
      <ul>
        ${_.results?.map(t=>this.result(t))}
      </ul>
    `}};Bt.define("product-search");var Wt=class extends P{static props={line:null};state=O({text:null});render({line:t}){if(!t)return null;let{state:n}=this,s=rt.stock[t.id]??1/0;return b`
      <span data-testid="line-name">${t.name}</span>
      <input
        type="number"
        min="1"
        aria-label="Quantity"
        data-testid="quantity"
        .value=${n.text??t.quantity}
        @input=${r=>{n.text=yt(r),t.quantity=Math.max(0,Math.floor(Number(n.text)))}}
        @blur=${()=>n.text=null}
      />
      <button
        type="button"
        data-testid="line-remove"
        @click=${()=>j.lines=j.lines.filter(r=>r.id!==t.id)}
      >
        Remove
      </button>
      ${t.quantity>s&&b`<strong data-testid="line-warning">Only ${s} in stock</strong>`}
    `}};Wt.define("basket-line");var zt=class extends P{render(){return b`
      <h2>Order</h2>
      <form @submit=${Ee}>
        <ul>
          ${j.lines.map(t=>b`<li key=${t.id} data-testid="line">
              <basket-line .line=${t}></basket-line>
            </li>`)}
        </ul>
        <p>Total: <span data-testid="total">${Se($e())}</span></p>
        <input
          type="email"
          aria-label="Email"
          data-testid="email"
          .value=${j.email}
          @input=${t=>j.email=yt(t)}
        />
        <textarea
          aria-label="Note"
          data-testid="note"
          .value=${j.note}
          @input=${t=>j.note=yt(t)}
        ></textarea>
        <button data-testid="send" ?disabled=${!Ut()}>Send order</button>
        ${L.error&&b`<p data-testid="order-error">${L.error}</p>`}
        ${L.number&&b`<p>Order <b data-testid="order-number">${L.number}</b> is sent</p>`}
      </form>
    `}};zt.define("order-form");var Jt=class extends P{render(){return b`<h1>Tea shop</h1><product-search></product-search><order-form></order-form>`}};Jt.define("order-page");var Fe=e=>typeof e?.id=="string"&&typeof e.name=="string"&&typeof e.left=="number"&&(e.endsAt===null||typeof e.endsAt=="number"),R=O({timers:[]});mt(R,"kitchen-timers",{validate:e=>Array.isArray(e.timers)&&e.timers.every(Fe)});var Q=O({now:Date.now()}),I=O({timer:null,at:0,until:0});setInterval(()=>{Q.now=Date.now(),I.timer&&I.until<=Q.now&&(I.timer=null)},200);var ot=e=>e.endsAt===null?e.left:Math.max(0,e.endsAt-Q.now),je=U(()=>R.timers.filter(e=>e.endsAt!==null&&ot(e)>0).sort((e,t)=>e.endsAt-t.endsAt)[0]);function Ht(e){let t=Math.ceil(e/1e3);return`${Math.floor(t/60)}:${String(t%60).padStart(2,"0")}`}function Te(e,t){Q.now=Date.now();let n=Q.now+t*6e4;R.timers.push({id:crypto.randomUUID(),name:e,endsAt:n,left:0})}function Ae(e){Q.now=Date.now(),e.endsAt===null?e.endsAt=Q.now+e.left:(e.left=ot(e),e.endsAt=null)}var Ne=e=>R.timers.findIndex(t=>t.id===e);function Gt(e,t){let n=Ne(e),s=n+t;if(s<0||s>=R.timers.length)return;let[r]=R.timers.splice(n,1);R.timers.splice(s,0,r)}function _e(e){let t=Ne(e),[n]=R.timers.splice(t,1);Object.assign(I,{timer:n,at:t,until:Date.now()+5e3})}function Pe(){I.timer&&R.timers.splice(I.at,0,I.timer),I.timer=null}var Kt=e=>e.target.value,Yt=class extends P{form=O({name:"",minutes:""});submit(){let{form:t}=this;!t.name.trim()||!(Number(t.minutes)>0)||(Te(t.name.trim(),Number(t.minutes)),t.name="",t.minutes="")}row(t){let n=ot(t);return b`
      <li key=${t.id} data-testid="timer">
        <input
          aria-label="Name"
          data-testid="name"
          .value=${t.name}
          @input=${s=>t.name=Kt(s)}
        />
        <span data-testid="time-left">${Ht(n)}</span>
        ${n>0?b`<button data-testid="pause" @click=${()=>Ae(t)}>
              ${t.endsAt===null?"Resume":"Pause"}
            </button>`:b`<strong data-testid="done">Done</strong>`}
        <button data-testid="up" @click=${()=>Gt(t.id,-1)}>Up</button>
        <button data-testid="down" @click=${()=>Gt(t.id,1)}>Down</button>
        <button data-testid="remove" @click=${()=>_e(t.id)}>Remove</button>
      </li>
    `}render(){let{form:t}=this,n=je();return b`
      <h1>Kitchen timers</h1>
      <form @submit=${()=>this.submit()}>
        <input
          aria-label="Name"
          data-testid="new-name"
          .value=${t.name}
          @input=${s=>t.name=Kt(s)}
        />
        <input
          type="number"
          step="any"
          aria-label="Minutes"
          data-testid="new-minutes"
          .value=${t.minutes}
          @input=${s=>t.minutes=Kt(s)}
        />
        <button data-testid="start">Start</button>
      </form>
      <p data-testid="next">
        ${n?`Next: ${n.name} in ${Ht(ot(n))}`:"Nothing is running"}
      </p>
      ${I.timer&&b`<button data-testid="undo-remove" @click=${Pe}>
        Undo: remove ${I.timer.name}
      </button>`}
      <ul>
        ${R.timers.map(s=>this.row(s))}
      </ul>
    `}};Yt.define("kitchen-timers");var Qt=O({page:"packing"}),Vt=class extends P{render(){return b`<nav>${["packing","orders","timers"].map(t=>b`<button @click=${()=>Qt.page=t}>${t}</button>`)}</nav>
  ${Qt.page==="packing"?b`<packing-list></packing-list>`:Qt.page==="orders"?b`<order-page></order-page>`:b`<kitchen-timers></kitchen-timers>`}`}};Vt.define("my-app");
