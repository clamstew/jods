// Compiles every html`...` of an app to: one <template> per call site, code that walks to its holes, code that sets them.
import { readFileSync } from "node:fs";
import { isHtml, parse, readHtml, source, walk } from "../../shared/compile.mjs";
export const compile = (code) => {
  const sites = [];
  const visit = (n) => {
    if (n.type === "ImportDeclaration" && n.source.value === "lib") return code.slice(n.start, n.end).replace(/\bhtml\b/, "$site, $kids, $attr, $row");
    if (!isHtml(n)) return;
    const kids = readHtml(n.quasi.quasis.map((q) => q.value.cooked)), id = "$t" + sites.length;
    if (kids[0]?.hole != null) kids.unshift({ text: "<!---->" });
    let key, setup = "", vars = 0;
    const w = walk(kids, {
      child(parent, anchor, hole) { const v = "p" + vars++; setup += `const ${v}={_b:${parent},_e:${anchor},_o:[]};`; return `$kids(${v},v[${hole}]);`; },
      attr(el, name, b) {
        if (name === "key") { key = b[1]; return ""; }
        const one = b.length === 3 && !b[0] && !b[2], own = JSON.stringify(name.slice(1)), v = "p" + vars++;
        const value = one ? `v[${b[1]}]` : "`" + b.map((x, i) => (i % 2 ? `\${v[${x}]??""}` : x.replace(/[`\\$]/g, "\\$&"))).join("") + "`";
        setup += `let ${v};`;
        if (name[0] === "@") { setup += `${el}.addEventListener(${own},(e)=>${v}(e));`; return `${v}=${value};`; }
        if (name[0] === ".") return `if(${el}[${own}]!==(${v}=${value}))${el}[${own}]=${v};`;
        return `if(${v}!==(${v}=${value}))` + (name[0] === "?" ? `${el}.toggleAttribute(${own},!!${v});` : `$attr(${el},${JSON.stringify(name)},${v});`);
      },
    });
    sites.push(`const ${id}=$site(${JSON.stringify(w.html)},(f)=>{${w.walk}${setup}return (v)=>{${w.code}};}${key ? "," + key : ""});`);
    return `$row(${id},[${n.quasi.expressions.map((e) => source(code, e, visit, true))}])`;
  };
  const out = source(code, parse(code), visit);
  return sites.join("\n") + "\n" + out;
};
export const plugin = (compile) => ({ name: "compile-html", setup(b) {
  b.onLoad({ filter: /(apps|v\/[\w-]+)\/(table|board)\.js$/ }, ({ path }) => {
    const contents = compile(readFileSync(path, "utf8"));
    if (process.env.SHOW) console.log(contents);
    return { contents, loader: "js" };
  });
} });
export default plugin(compile);
