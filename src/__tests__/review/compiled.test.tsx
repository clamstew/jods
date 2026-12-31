import { c as _c } from "/tmp/claude-0/s/136392346579/scratchpad/seven/r5/node_modules/react/compiler-runtime.js";
/** @vitest-environment jsdom */
import React, { act, memo, useMemo, useState } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, describe, expect, it } from "vitest";
import { computed, json, store } from "../../index";
import { useJods } from "../../frameworks/react/useJods";
globalThis.IS_REACT_ACT_ENVIRONMENT = true;
const undo = [];
afterEach(() => {
  for (const f of undo.splice(0)) f();
  document.body.innerHTML = "";
});
const show = async el => {
  const box = document.createElement("div");
  document.body.append(box);
  const root = createRoot(box);
  undo.push(() => act(() => root.unmount()));
  await act(async () => root.render(el));
  return {
    box,
    text: () => box.textContent,
    click: sel => act(async () => box.querySelector(sel).click())
  };
};
const later = f => act(async () => {
  await f();
});
const make = () => store({
  n: 1,
  user: {
    name: "a",
    age: 1
  },
  rows: [{
    id: "x",
    text: "X",
    done: false
  }, {
    id: "y",
    text: "Y",
    done: false
  }],
  left: computed(() => S.rows.filter(r => !r.done).length)
});
let S;
function Counter() {
  const $ = _c(2);
  const {
    n
  } = useJods(S);
  let t0;
  if ($[0] !== n) {
    t0 = <button onClick={_temp}>{n}</button>;
    $[0] = n;
    $[1] = t0;
  } else {
    t0 = $[1];
  }
  return t0;
}
function _temp() {
  S.n = S.n + 1;
  return S.n;
}
function One(t0) {
  const $ = _c(3);
  const {
    row
  } = t0;
  const t1 = row.done ? "!" : "";
  let t2;
  if ($[0] !== row.text || $[1] !== t1) {
    t2 = <li>{row.text}{t1}</li>;
    $[0] = row.text;
    $[1] = t1;
    $[2] = t2;
  } else {
    t2 = $[2];
  }
  return t2;
}
const OneMemo = memo(One);
function List() {
  const $ = _c(5);
  const {
    rows,
    left
  } = useJods(S);
  let t0;
  if ($[0] !== rows) {
    t0 = rows.map(_temp2);
    $[0] = rows;
    $[1] = t0;
  } else {
    t0 = $[1];
  }
  let t1;
  if ($[2] !== left || $[3] !== t0) {
    t1 = <ul>{t0}{left}</ul>;
    $[2] = left;
    $[3] = t0;
    $[4] = t1;
  } else {
    t1 = $[4];
  }
  return t1;
}
function _temp2(r) {
  return <One key={r.id} row={r} />;
}
function OwnState() {
  const $ = _c(9);
  const [open, setOpen] = useState(false);
  const state = useJods(S);
  let t0;
  let t1;
  if ($[0] !== open) {
    t0 = <button onClick={() => setOpen(!open)}>o</button>;
    t1 = open && <i>open</i>;
    $[0] = open;
    $[1] = t0;
    $[2] = t1;
  } else {
    t0 = $[1];
    t1 = $[2];
  }
  let t2;
  if ($[3] !== state.rows) {
    t2 = state.rows.map(_temp3);
    $[3] = state.rows;
    $[4] = t2;
  } else {
    t2 = $[4];
  }
  let t3;
  if ($[5] !== t0 || $[6] !== t1 || $[7] !== t2) {
    t3 = <div>{t0}{t1}{t2}</div>;
    $[5] = t0;
    $[6] = t1;
    $[7] = t2;
    $[8] = t3;
  } else {
    t3 = $[8];
  }
  return t3;
}
function _temp3(r) {
  return <OneMemo key={r.id} row={r} />;
}
function Upper() {
  const $ = _c(4);
  const state = useJods(S);
  let t0;
  if ($[0] !== state.user.name) {
    t0 = state.user.name.toUpperCase();
    $[0] = state.user.name;
    $[1] = t0;
  } else {
    t0 = $[1];
  }
  const name = t0;
  let t1;
  if ($[2] !== name) {
    t1 = <b>{name}</b>;
    $[2] = name;
    $[3] = t1;
  } else {
    t1 = $[3];
  }
  return t1;
}
function Rest() {
  const $ = _c(9);
  const t0 = useJods(S);
  let n;
  let rest;
  if ($[0] !== t0) {
    ({
      n,
      ...rest
    } = t0);
    $[0] = t0;
    $[1] = n;
    $[2] = rest;
  } else {
    n = $[1];
    rest = $[2];
  }
  let t1;
  if ($[3] !== rest) {
    t1 = Object.keys(rest);
    $[3] = rest;
    $[4] = t1;
  } else {
    t1 = $[4];
  }
  let t2;
  if ($[5] !== n || $[6] !== rest.user.name || $[7] !== t1.length) {
    t2 = <b>{n}{t1.length}{rest.user.name}</b>;
    $[5] = n;
    $[6] = rest.user.name;
    $[7] = t1.length;
    $[8] = t2;
  } else {
    t2 = $[8];
  }
  return t2;
}
function Whole() {
  const $ = _c(5);
  const [k, setK] = useState(0);
  const state = useJods(S);
  let t0;
  if ($[0] !== k || $[1] !== state) {
    const text = JSON.stringify(json(state));
    let t1;
    if ($[3] !== k) {
      t1 = () => setK(k + 1);
      $[3] = k;
      $[4] = t1;
    } else {
      t1 = $[4];
    }
    t0 = <b onClick={t1}>{k}{text.length}{text.includes("zz") ? "yes" : "no"}</b>;
    $[0] = k;
    $[1] = state;
    $[2] = t0;
  } else {
    t0 = $[2];
  }
  return t0;
}
function Memo() {
  const $ = _c(8);
  const [k, setK] = useState(0);
  const {
    rows
  } = useJods(S);
  let t0;
  if ($[0] !== rows) {
    t0 = rows.map(_temp4).join();
    $[0] = rows;
    $[1] = t0;
  } else {
    t0 = $[1];
  }
  const texts = t0;
  let t1;
  if ($[2] !== k) {
    t1 = () => setK(k + 1);
    $[2] = k;
    $[3] = t1;
  } else {
    t1 = $[3];
  }
  let t2;
  if ($[4] !== k || $[5] !== t1 || $[6] !== texts) {
    t2 = <b onClick={t1}>{k}{texts}</b>;
    $[4] = k;
    $[5] = t1;
    $[6] = texts;
    $[7] = t2;
  } else {
    t2 = $[7];
  }
  return t2;
}
function _temp4(r) {
  return r.text;
}
function Selected() {
  const $ = _c(3);
  const user = useJods(S, _temp5);
  const n = useJods(S, _temp6);
  let t0;
  if ($[0] !== n || $[1] !== user.name) {
    t0 = <b>{user.name}{n}</b>;
    $[0] = n;
    $[1] = user.name;
    $[2] = t0;
  } else {
    t0 = $[2];
  }
  return t0;
}
function _temp6(s_0) {
  return s_0.rows.length;
}
function _temp5(s) {
  return s.user;
}
function PropSelected(t0) {
  const $ = _c(4);
  const {
    id
  } = t0;
  let t1;
  if ($[0] !== id) {
    t1 = s => s.rows.find(r => r.id === id)?.text;
    $[0] = id;
    $[1] = t1;
  } else {
    t1 = $[1];
  }
  const text = useJods(S, t1);
  let t2;
  if ($[2] !== text) {
    t2 = <b>{text}</b>;
    $[2] = text;
    $[3] = t2;
  } else {
    t2 = $[3];
  }
  return t2;
}
function Switch() {
  const $ = _c(3);
  const [id, setId] = useState("x");
  let t0;
  if ($[0] === Symbol.for("react.memo_cache_sentinel")) {
    t0 = () => setId("y");
    $[0] = t0;
  } else {
    t0 = $[0];
  }
  let t1;
  if ($[1] !== id) {
    t1 = <div onClick={t0}><PropSelected id={id} /></div>;
    $[1] = id;
    $[2] = t1;
  } else {
    t1 = $[2];
  }
  return t1;
}
function Conditional() {
  const $ = _c(3);
  const [on, setOn] = useState(false);
  const state = useJods(S);
  let t0;
  if ($[0] === Symbol.for("react.memo_cache_sentinel")) {
    t0 = () => setOn(true);
    $[0] = t0;
  } else {
    t0 = $[0];
  }
  const t1 = on ? state.user.name : "off";
  let t2;
  if ($[1] !== t1) {
    t2 = <b onClick={t0}>{t1}</b>;
    $[1] = t1;
    $[2] = t2;
  } else {
    t2 = $[2];
  }
  return t2;
}
function Early() {
  const $ = _c(3);
  const state = useJods(S);
  if (state.n === 1) {
    let t0;
    if ($[0] === Symbol.for("react.memo_cache_sentinel")) {
      t0 = <b>one</b>;
      $[0] = t0;
    } else {
      t0 = $[0];
    }
    return t0;
  }
  let t0;
  if ($[1] !== state.user.name) {
    t0 = <b>{state.user.name}</b>;
    $[1] = state.user.name;
    $[2] = t0;
  } else {
    t0 = $[2];
  }
  return t0;
}
describe("with React Compiler", () => {
  it("was compiled", () => {
    expect(String(Counter)).toMatch(/_c|\$\[/);
    expect(String(OwnState)).toMatch(/\$\[/);
  });
  it("counter", async () => {
    S = make();
    const p = await show(<Counter />);
    await p.click("button");
    expect(p.text()).toBe("2");
    await later(() => {
      S.n = 5;
    });
    expect(p.text()).toBe("5");
  });
  it("list", async () => {
    S = make();
    const p = await show(<List />);
    await later(() => {
      S.rows[0].text = "Z";
    });
    expect(p.text()).toBe("ZY2");
    await later(() => {
      S.rows[1].done = true;
    });
    expect(p.text()).toBe("ZY!1");
    await later(() => {
      S.rows.push({
        id: "w",
        text: "W",
        done: false
      });
    });
    expect(p.text()).toBe("ZY!W2");
    await later(() => {
      S.rows.reverse();
    });
    expect(p.text()).toBe("WY!Z2");
  });
  it("own state, then a row", async () => {
    S = make();
    const p = await show(<OwnState />);
    await p.click("button");
    await later(() => {
      S.rows[0].text = "Z";
    });
    expect(p.text()).toBe("oopenZY");
    await p.click("button");
    await later(() => {
      S.rows[1].text = "Q";
    });
    expect(p.text()).toBe("oZQ");
  });
  it("a derived value", async () => {
    S = make();
    const p = await show(<Upper />);
    await later(() => {
      S.user.name = "b";
    });
    expect(p.text()).toBe("B");
    await later(() => {
      S.user = {
        name: "c"
      };
    });
    expect(p.text()).toBe("C");
  });
  it("rest", async () => {
    S = make();
    const p = await show(<Rest />);
    await later(() => {
      S.user.name = "b";
    });
    expect(p.text()).toBe("13b");
    await later(() => {
      S.more = 1;
    });
    expect(p.text()).toBe("14b");
  });
  it("json", async () => {
    S = make();
    const p = await show(<Whole />);
    await p.click("b");
    await later(() => {
      S.rows[1].text = "zz";
    });
    expect(p.text()).toContain("yes");
  });
  it("useMemo with [rows]", async () => {
    S = make();
    const p = await show(<Memo />);
    await later(() => {
      S.rows[0].text = "Z";
    });
    expect(p.text()).toBe("0Z,Y");
    await p.click("b");
    await later(() => {
      S.rows[1].text = "Q";
    });
    expect(p.text()).toBe("1Z,Q");
  });
  it("selectors", async () => {
    S = make();
    const p = await show(<Selected />);
    await later(() => {
      S.user.name = "b";
    });
    expect(p.text()).toBe("b2");
    await later(() => {
      S.rows.pop();
    });
    expect(p.text()).toBe("b1");
  });
  it("a selector with a prop", async () => {
    S = make();
    const p = await show(<Switch />);
    await p.click("div");
    expect(p.text()).toBe("Y");
    await later(() => {
      S.rows[1].text = "Q";
    });
    expect(p.text()).toBe("Q");
  });
  it("conditional read", async () => {
    S = make();
    const p = await show(<Conditional />);
    await p.click("b");
    await later(() => {
      S.user.name = "b";
    });
    expect(p.text()).toBe("b");
  });
  it("early return", async () => {
    S = make();
    const p = await show(<Early />);
    await later(() => {
      S.n = 2;
    });
    await later(() => {
      S.user.name = "b";
    });
    expect(p.text()).toBe("b");
  });
});