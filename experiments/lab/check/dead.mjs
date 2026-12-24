for(const lib of ["v45","five"]){const L=await import(`./${lib}.production.mjs?d`);const {store,computed,batch}=L;const J=JSON.stringify;
const s=store({user:{name:"Ann"},x:1});s.hi=computed(()=>"Hi "+s.user.name);let title=[];s.subscribe(()=>{try{title.push(s.hi)}catch{title.push("-")}});
const cart=store({n:0});let saved=[];cart.subscribe(()=>saved.push(cart.n));let e;try{s.user=null}catch(x){e=x.message}cart.n=1;cart.n=2;try{s.user={name:"Bo"}}catch{}console.log(lib,"title",J(title),"| write threw:",e,"| other store saw",J(saved));}
