import{i as m,j as d,k as u,l as s}from"./chunk-Q7P7WFEV.js";async function f(e,t){let n=await fetch(e,t);if(!n.ok){let o=await n.json().catch(()=>null);throw new Error(o?.error??"The server has a problem. Please try again.")}return n.json()}var c=d({stock:{}}),a=d({text:"",results:null,running:!1,failed:!1}),b=new AbortController;function y(e=a.text){b.abort(),b=new AbortController;let{signal:t}=b,n=e.trim();Object.assign(a,{text:e,running:n!=="",failed:!1}),n?setTimeout(()=>E(n,t),200):a.results=null}async function E(e,t){if(!t.aborted){try{let n=await f(`/api/products?q=${encodeURIComponent(e)}`,{signal:t});if(t.aborted)return;a.results=n;for(let{id:o,stock:l}of n)c.stock[o]=l}catch{if(t.aborted)return;a.results=null,a.failed=!0}a.running=!1}}setInterval(async()=>{try{Object.assign(c.stock,await f("/api/stock"))}catch{}},5e3);var r=d({lines:[],email:"",note:""}),i=d({busy:!1,error:"",number:""}),v=m(()=>r.lines.reduce((e,t)=>e+t.price*t.quantity,0)),h=m(()=>!i.busy&&r.email.trim()!==""&&r.lines.length>0&&r.lines.every(e=>e.quantity>0));function q({id:e,name:t,price:n}){let o=r.lines.find(l=>l.id===e);o?o.quantity++:r.lines.push({id:e,name:t,price:n,quantity:1})}async function T(){if(h()){Object.assign(i,{busy:!0,error:"",number:""});try{let{number:e}=await f("/api/orders",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({email:r.email.trim(),note:r.note,lines:r.lines.map(({id:t,quantity:n})=>({id:t,quantity:n}))})});i.number=e,Object.assign(r,{lines:[],email:"",note:""})}catch(e){i.error=e.message}i.busy=!1}}var w=e=>`$${(e/100).toFixed(2)}`,p=e=>e.target.value,$=class extends u{result(t){return s`
      <li key=${t.id} data-testid="result">
        <span data-testid="result-name">${t.name}</span>
        <span data-testid="result-price">${w(t.price)}</span>
        <span data-testid="result-stock">${c.stock[t.id]} in stock</span>
        <button data-testid="add-to-basket" @click=${()=>q(t)}>Add</button>
      </li>
    `}render(){return s`
      <h2>Products</h2>
      <input
        type="search"
        aria-label="Search"
        data-testid="search"
        .value=${a.text}
        @input=${t=>y(p(t))}
      />
      ${a.running&&s`<p data-testid="searching">Searching…</p>`}
      ${a.failed&&s`<p data-testid="search-error">
        The search failed.
        <button data-testid="retry" @click=${()=>y()}>Try again</button>
      </p>`}
      ${a.results?.length===0&&s`<p data-testid="no-results">Nothing found</p>`}
      <ul>
        ${a.results?.map(t=>this.result(t))}
      </ul>
    `}};$.define("product-search");var g=class extends u{static props={line:null};state=d({text:null});render({line:t}){if(!t)return null;let{state:n}=this,o=c.stock[t.id]??1/0;return s`
      <span data-testid="line-name">${t.name}</span>
      <input
        type="number"
        min="1"
        aria-label="Quantity"
        data-testid="quantity"
        .value=${n.text??t.quantity}
        @input=${l=>{n.text=p(l),t.quantity=Math.max(0,Math.floor(Number(n.text)))}}
        @blur=${()=>n.text=null}
      />
      <button
        type="button"
        data-testid="line-remove"
        @click=${()=>r.lines=r.lines.filter(l=>l.id!==t.id)}
      >
        Remove
      </button>
      ${t.quantity>o&&s`<strong data-testid="line-warning">Only ${o} in stock</strong>`}
    `}};g.define("basket-line");var x=class extends u{render(){return s`
      <h2>Order</h2>
      <form @submit=${T}>
        <ul>
          ${r.lines.map(t=>s`<li key=${t.id} data-testid="line">
              <basket-line .line=${t}></basket-line>
            </li>`)}
        </ul>
        <p>Total: <span data-testid="total">${w(v())}</span></p>
        <input
          type="email"
          aria-label="Email"
          data-testid="email"
          .value=${r.email}
          @input=${t=>r.email=p(t)}
        />
        <textarea
          aria-label="Note"
          data-testid="note"
          .value=${r.note}
          @input=${t=>r.note=p(t)}
        ></textarea>
        <button data-testid="send" ?disabled=${!h()}>Send order</button>
        ${i.error&&s`<p data-testid="order-error">${i.error}</p>`}
        ${i.number&&s`<p>Order <b data-testid="order-number">${i.number}</b> is sent</p>`}
      </form>
    `}};x.define("order-form");var k=class extends u{render(){return s`<h1>Tea shop</h1><product-search></product-search><order-form></order-form>`}};k.define("order-page");
