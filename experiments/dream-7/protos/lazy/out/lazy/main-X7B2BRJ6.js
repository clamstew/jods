import{a as $}from"./chunk-AUEPB5B7.js";import{i as f,j as a,k as b,l as m}from"./chunk-Q7P7WFEV.js";var k=t=>typeof t?.id=="string"&&typeof t.name=="string"&&typeof t.left=="number"&&(t.endsAt===null||typeof t.endsAt=="number"),o=a({timers:[]});$(o,"kitchen-timers",{validate:t=>Array.isArray(t.timers)&&t.timers.every(k)});var r=a({now:Date.now()}),i=a({timer:null,at:0,until:0});setInterval(()=>{r.now=Date.now(),i.timer&&i.until<=r.now&&(i.timer=null)},200);var u=t=>t.endsAt===null?t.left:Math.max(0,t.endsAt-r.now),v=f(()=>o.timers.filter(t=>t.endsAt!==null&&u(t)>0).sort((t,e)=>t.endsAt-e.endsAt)[0]);function l(t){let e=Math.ceil(t/1e3);return`${Math.floor(e/60)}:${String(e%60).padStart(2,"0")}`}function x(t,e){r.now=Date.now();let n=r.now+e*6e4;o.timers.push({id:crypto.randomUUID(),name:t,endsAt:n,left:0})}function h(t){r.now=Date.now(),t.endsAt===null?t.endsAt=r.now+t.left:(t.left=u(t),t.endsAt=null)}var w=t=>o.timers.findIndex(e=>e.id===t);function d(t,e){let n=w(t),s=n+e;if(s<0||s>=o.timers.length)return;let[A]=o.timers.splice(n,1);o.timers.splice(s,0,A)}function g(t){let e=w(t),[n]=o.timers.splice(e,1);Object.assign(i,{timer:n,at:e,until:Date.now()+5e3})}function y(){i.timer&&o.timers.splice(i.at,0,i.timer),i.timer=null}var p=t=>t.target.value,c=class extends b{form=a({name:"",minutes:""});submit(){let{form:e}=this;!e.name.trim()||!(Number(e.minutes)>0)||(x(e.name.trim(),Number(e.minutes)),e.name="",e.minutes="")}row(e){let n=u(e);return m`
      <li key=${e.id} data-testid="timer">
        <input
          aria-label="Name"
          data-testid="name"
          .value=${e.name}
          @input=${s=>e.name=p(s)}
        />
        <span data-testid="time-left">${l(n)}</span>
        ${n>0?m`<button data-testid="pause" @click=${()=>h(e)}>
              ${e.endsAt===null?"Resume":"Pause"}
            </button>`:m`<strong data-testid="done">Done</strong>`}
        <button data-testid="up" @click=${()=>d(e.id,-1)}>Up</button>
        <button data-testid="down" @click=${()=>d(e.id,1)}>Down</button>
        <button data-testid="remove" @click=${()=>g(e.id)}>Remove</button>
      </li>
    `}render(){let{form:e}=this,n=v();return m`
      <h1>Kitchen timers</h1>
      <form @submit=${()=>this.submit()}>
        <input
          aria-label="Name"
          data-testid="new-name"
          .value=${e.name}
          @input=${s=>e.name=p(s)}
        />
        <input
          type="number"
          step="any"
          aria-label="Minutes"
          data-testid="new-minutes"
          .value=${e.minutes}
          @input=${s=>e.minutes=p(s)}
        />
        <button data-testid="start">Start</button>
      </form>
      <p data-testid="next">
        ${n?`Next: ${n.name} in ${l(u(n))}`:"Nothing is running"}
      </p>
      ${i.timer&&m`<button data-testid="undo-remove" @click=${y}>
        Undo: remove ${i.timer.name}
      </button>`}
      <ul>
        ${o.timers.map(s=>this.row(s))}
      </ul>
    `}};c.define("kitchen-timers");
