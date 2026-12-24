# python3 cuts.py: takes one feature at a time out of the small core and prints what the table app gets smaller.
# With a folder as argument it writes each variant to <folder>/<name>/src, to run the tests on.
import sys,os,shutil,subprocess,re,json
here=os.path.dirname(os.path.abspath(__file__)); src=os.path.join(here,'../../src'); out=sys.argv[1] if len(sys.argv)>1 else os.path.join(here,'v'); E='core/store/engine.ts'; H='html/index.ts'; L='element/index.ts'
def cut(a,b,new=''):  # from a up to b
    def f(s):
        i=s.index(a); return s[:i]+new+s[s.index(b,i+len(a)):]
    return f
def rep(*p):
    def f(s):
        for a,b in p:
            assert a in s,a; s=s.replace(a,b)
        return s
    return f
C={
 'caret': ('the caret stays when `.value` is set',H,[cut('  const old = el.value, { selectionStart','};\n\n// What a hole','  el.value = value;\n')]),
 'submit': ('a form without `action` does not reload the page',H,[cut('  // A form that does not','  fn.call(el, e)')]),
 'focus-moves': ('focus stays in a moved row without moveBefore() (Safari)',H,[cut('      if (typing(c)) {','      // Only one is in front'),cut('  // Without moveBefore() (Safari)','  let p = 0;'),rep((' && !typing(front)',''))]),
 'one-move': ('few moves: one row moved down is one move',H,[cut('      // Only one is in front','      moved.add(c);')]),
 'move-before': ('moveBefore(): focus, frames and animations stay',H,[rep(('p[p.moveBefore && n.parentNode === p ? "moveBefore" : "insertBefore"](n, before)','p.insertBefore(n, before)'))]),
 'fragments': ('a DocumentFragment can be shown again',H,[cut('  else if (v.nodeType === 11) {',' else out.push(v);',' '),rep((', pieces = new WeakMap()',''))]),
 'busy': ('render() of a container from inside its own render()',H,[rep(('  if (busy.has(root)) return void busy.set(root, result);\n  busy.set(root, 0);\n  try {','  {'),('if ((busy.get(root) || result).strings === result.strings) ','')),cut('  } finally {\n    const next = busy','};\n','  }\n')]),
 'homes': ('a node of the app that moves to another hole',H,[rep(('homes.get(c.n) === c && ',''),(' && homes.get(v) === c',''),('  homes.set(v, c);\n',''),(', homes = new WeakMap()',''))]),
 'svg': ('`<svg>` parts made by a nested html`...`',H,[rep(('svg ? `<svg>${code}</svg>` : code','code'),('svg ? t.content.firstChild : t.content','t.content'),('el.namespaceURI?.endsWith("svg") && el.localName !== "foreignObject"','false'))]),
 'mixed-attr': ('several holes in one attribute: class="a ${b} c"',H,[cut('        } else if (b) {','        } else if (t === 4) {'),rep((', b: bits.join("") !== "" + holes[0] && bits',''))]),
 'bool-attr': ('?disabled=${x}',H,[rep(('".?@"','".@"'),('t > 2 && !x','0'),('t > 2 || x === true ? "" : x','x === true ? "" : x'),('t === 4','t === 3'))]),
 'late-props': ('`.value` of a select is set after its options',H,[rep(('    for (let late = 0; late < 2; late++)\n',''),('        if (late !== +(t === 2)) continue;\n',''),('if (late) {','if (t === 2) {'))]),
 'upgrade': ('custom elements in a template upgrade after their nodes are found',H,[cut('    if (t.up && doc.adoptNode) {','    this.set(result.values, 1);')]),
 'comments-rawtext': ('holes in comments, textarea, title and style are left out safely',H,[rep(('      if (at < raw || !(tag || hole)) return all.replace(MARK, "");\n','      if (!(tag || hole)) return all;\n'),('      if (/^(textarea|title|style|script)$/i.test(tag)) raw = src.toLowerCase().indexOf("</" + tag.toLowerCase(), at);\n',''))]),
 'root-check': ('render() notices that someone emptied the container',H,[rep((' && (at.n[0] ? at.n.every((n) => n.parentNode === root) : !root.firstChild)',''))]),
 'attributes': ('props from attributes (`size="3"`, observedAttributes)',L,[cut('function kebab','function frz'),cut('  attributeChangedCallback(','  setAttribute(name'),cut('  static get observedAttributes()','  static define<'),rep(('    if (prim(props[key])) a2k[kebab(key)] = key;\n',''),('''    if (anyEl._pa?.[key] || !prim(props[key])) continue;
    pv[key] = coerce(
      props[key],
      el.getAttribute(kebab(key)) ?? el.getAttribute(key)
    );
''','')) ,lambda s: re.sub(r'\(prim\(props\[key\]\) && \(!a2k \|\| a2k\[kebab\(key\)\] != key\)\)','false',s)]),
 'early-props': ('properties set before the element is defined',L,[lambda s: s[:s.index('  for (const key in props) {\n    if (!hop(el, key)) continue;')]+s[s.index('}\n\nconst sheets'):]]),
 'shadow': ('static shadow',L,[rep(('''      this._root = o
        ? this.shadowRoot || this.attachShadow(o == 1 ? { mode: "open" } : o)
        : this;''','      this._root = this;'))]),
 'styles': ('static styles',L,[cut('      const css = (this','      f = this.root.first'),cut('const sheets = new Map','export class JodsElement')]),
 'hydrate': ('static hydrate',L,[cut('    if (f && this.constructor.hydrate','      this.onconnect?.();\n      if (this._s === s) paint(f);','    {\n'),rep(('if (!(f && this.constructor.hydrate && !this._hd)) {','{')),cut('  setAttribute(name','  disconnectedCallback')]),
 'signal': ('this.signal',L,[cut('  get signal(): Abort','  disconnectedCallback') if False else cut('  get signal(): Abort','  attributeChangedCallback('),rep(('    try {\n      this.ondisconnect?.();\n    } finally {\n      s?.ac?.abort();\n    }','    this.ondisconnect?.();'))]),
 'store-field': ('`store = ...` with stores of other libraries',L,[cut("    try {\n      // jods' own",'    if (f && this.constructor.hydrate'),cut('        // It reads nothing yet','        if (!(f &&'),rep(('s.again || ',''),('(s.again = 0), ',''))]),
 'node-results': ('render() that returns nodes, lists or null',L,[cut('          else if (v !== undefined && v !== true','        }\n      });'),cut('fn = v?.[Symbol.for("jods.render")], ns','          if (typeof fn == "function")','fn = v?.[Symbol.for("jods.render")];\n')]),
 'spin-cap': ('a render() that asks for itself stops after 8',L,[cut('    if ((s.p = -~s.p) > 8) {','    s.o = 0;\n'),rep(('    if (!s.t) s.p = 0;\n',''))]),
 'setstate': ('setState()',E,[cut('  setState(s, partial) {','  subscribe(s, fn')]),
 'previous': ('subscribe((state, previous) => ...): the state and the one before',E,[cut('/** The state as subscribers','const api = {'),rep((' p: now(s),',''),('is = now(s), was = w.p, { n }','{ n }'),('      w.p = is;\n      running && running.add(s);\n',''),('fn(is, was)','fn(s.x.x)'),('  for (const s of running) for (const w of s.w) w.p = now(s);\n',''),('running = new Set()','running = 1'))]),
 'computed-support': ('computed() values in a store (without jods/computed itself)',E,[rep(('      if (v[COMPUTED_SYMBOL]) return cur?.l.push(this, k, v), v.call(this.s.x.x);\n',''),("    const c = old?.value; // a computed value is read-only, unless it has a setter\n    if (c?.[COMPUTED_SYMBOL] && !v?.[COMPUTED_SYMBOL]) return !!c.set && (c.set.call(this.x, v), true);\n",''),('from.w ? from.w[on ? "add" : "delete"](w) : ((w.c = 1), link(from.l, w, on))','from.w[on ? "add" : "delete"](w)'),('  if (w.on && w.c) link(l, w, 1);\n',''),('old?.[COMPUTED_SYMBOL] && !v?.[COMPUTED_SYMBOL]','0'),(' for (const k in out) if (out[k]?.[COMPUTED_SYMBOL]) try { out[k] = x[k]; } catch {}\n','\n'))]),
 'errors': ('every subscriber runs when one throws',E,[rep(('      try {\n        // One that','      {\n        // One that')),cut('      } catch (e) {\n        failed','  }\n  for (const s of running)','      }\n'),rep(('  if (failed) throw error;\n',''))]),
 'settable': ('getters and computed values with a setter',E,[rep(("    const c = old?.value; // a computed value is read-only, unless it has a setter\n    if (c?.[COMPUTED_SYMBOL] && !v?.[COMPUTED_SYMBOL]) return !!c.set && (c.set.call(this.x, v), true);\n",''))]),
}
def make(name):
    d=os.path.join(out,'cut-'+name); shutil.rmtree(d,ignore_errors=True); shutil.copytree(src,os.path.join(d,'src'),ignore=shutil.ignore_patterns('__tests__'))
    _,f,ops=C[name]; p=os.path.join(d,'src',f); s=open(p).read()
    for i,op in enumerate(ops):
        try: s=op(s)
        except Exception as e: raise Exception(i,e)
    open(p,'w').write(s); return os.path.join(d,'src')
js=r'''import { gzipSync } from "node:zlib"; import { createRequire } from "node:module"; const { build } = createRequire("/tmp/jods-bench/package.json")("esbuild");
import { readFileSync } from "node:fs"; for (const src of process.argv.slice(3)) try { const o = await build({ stdin: { contents: readFileSync(process.argv[2], "utf8"), resolveDir: process.cwd() }, bundle: true, minify: true, format: "esm", target: "es2022", write: false, logLevel: "error", define: { "process.env.NODE_ENV": '"production"', "process.env.DEBUG": "undefined", "process.env.GITHUB_ACTIONS": "undefined" },
 plugins: [{ name: "a", setup(b) { b.onResolve({ filter: /^LIB/ }, (a) => ({ path: src + "/" + a.path.slice(4) })); } }] }); console.log(gzipSync(o.outputFiles[0].contents, { level: 9 }).length); } catch (e) { console.log("fails " + e.message.split("\n")[1]); }'''
open(os.path.join(here,'.size.mjs'),'w').write(js); app=os.path.join(here,'.cut-app.js')
open(app,'w').write('import { store } from "LIB/index.ts"; import { JodsElement, define } from "LIB/element/index.ts"; import { html } from "LIB/html/index.ts"; window.a = [store, JodsElement, define, html];')
only=sys.argv[2].split(',') if len(sys.argv)>2 else list(C); dirs=[]
for n in list(only):
    try: dirs.append(make(n))
    except Exception as e: print('CANNOT CUT',n,repr(e)[:160]); only.remove(n)
r=subprocess.run(['node',os.path.join(here,'.size.mjs'),app,os.path.abspath(src)]+dirs,capture_output=True,text=True); v=r.stdout.split('\n'); print(r.stderr[:800]); base=int(v[0]); print('store + element + html',base)
rows=[]
for n,x in zip(only,v[1:]): rows.append((base-int(x) if x.isdigit() else x,n,C[n][0]))
for x in sorted(rows,key=lambda t:-t[0] if isinstance(t[0],int) else 0): print(*x,sep=' | ')
