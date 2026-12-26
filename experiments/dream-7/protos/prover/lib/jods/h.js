const f = Object.prototype.hasOwnProperty;
function a(c, n) {
  for (let o = 0; o < n.length; o++) {
    const e = n[o];
    e == null || e === !0 || e === !1 || (Array.isArray(e) ? a(c, e) : e.nodeType ? c.appendChild(e) : c.appendChild(document.createTextNode(String(e))));
  }
}
function r(c, n, ...o) {
  const e = document.createElement(c);
  if (n)
    for (const t in n) {
      if (!f.call(n, t) || t[0] === ".") continue;
      const i = n[t];
      if (t[0] === "o" && t[1] === "n" && typeof i == "function")
        e.addEventListener(t.slice(2), i);
      else {
        const l = /^aria-/i.test(t);
        i == null || i === !1 && !l ? e.removeAttribute(t) : e.setAttribute(t, i === !0 && !l ? "" : String(i));
      }
    }
  if (a(e, o), n)
    for (const t in n)
      !f.call(n, t) || t[0] !== "." || (e[t.slice(1)] = n[t]);
  return e;
}
export {
  r as h
};
//# sourceMappingURL=h.js.map
