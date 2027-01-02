/** Values in every place of a tag, and text that only looks like a tag. */
import { describe, expect, it, vi } from "vitest";
import { html, render } from "../../html";
import { flush } from "../../index";

const draw = (result: ReturnType<typeof html>) => {
  const root = document.createElement("div");
  render(root, result);
  return root;
};
const page = (result: ReturnType<typeof html>) => draw(result).innerHTML;
const titles = (result: ReturnType<typeof html>) => Array.from(draw(result).querySelectorAll<HTMLElement>("[title]"), (el) => el.title);

describe("values in tags", () => {
  it("a value without quotes ends at a space, at the end of the tag, or at the slash in front of it", () => {
    expect(page(html`<p class=a${1}b title=${2}c${3}>${4}</p>`)).toBe(`<p class="a1b" title="2c3">4</p>`);
    expect(page(html`<img src=/img/${1}.png/><b>x</b>`)).toBe(`<img src="/img/1.png"><b>x</b>`);
    expect(page(html`<svg><circle r=${1}/><circle r=a${2}b/><rect/></svg>`)).toBe(
      `<svg><circle r="1"></circle><circle r="a2b"></circle><rect></rect></svg>`
    );
    expect(page(html`<a href=/>${1}</a><a href=/docs/>${2}</a>`)).toBe(`<a href="/">1</a><a href="/docs/">2</a>`);
  });

  it("a slash and a > stay as they are in quotes and in a text", () => {
    expect(titles(html`<a title="${1}/">a</a><a title='x=${2}/>'>b</a><a title='a > ${3} > b'>c</a>`)).toEqual(["1/", "x=2/>", "a > 3 > b"]);
    const root = draw(html`<p title="a > b" class=${1}>${2}</p>`);
    expect([root.textContent, root.querySelector("p")!.className, root.querySelector("p")!.title]).toEqual(["2", "1", "a > b"]);
    expect(page(html`<code>&lt;input value=${1}/> = ${2}/></code>`)).toBe(`<code>&lt;input value=1/&gt; = 2/&gt;</code>`);
  });

  it("quotes in a text open nothing, and one kind can stand in the other", () => {
    expect(page(html`<p>don't ${1}</p><p title=${2}>it's "${3}"</p>`)).toBe(`<p>don't 1</p><p title="2">it's "3"</p>`);
    expect(page(html`<p title="it's ${1}" class='"${2}"'>${3}</p>`)).toBe(`<p title="it's 1" class="&quot;2&quot;">3</p>`);
  });

  it("a < in a text is a text", () => {
    expect(page(html`<p>1 < 2 ${1}</p><p>a<1 ${2} > 3</p>`)).toBe(`<p>1 &lt; 2 1</p><p>a&lt;1 2 &gt; 3</p>`);
  });

  it("spaces and new lines can stand anywhere in a tag", () => {
    const root = draw(html`<p
      title = ${1}
      class = "a ${2}"
      id=x${3}
    >${4}</p>`);
    flush();
    expect(root.innerHTML).toBe(`<p title="1" class="a 2" id="x3">4</p>`);
  });

  it("half a tag in a comment does not stop what follows, also in a table", () => {
    const row = html`<tr><td>${2}</td></tr>`;
    expect(page(html`<!-- <p don't --><p>${1}</p><!-- it's --><table>${row}</table>`)).toBe(
      `<!-- <p don't --><p>1</p><!-- it's --><table><tr><td>2</td></tr></table>`
    );
  });

  it("a value in a comment is dropped, also when it is alone there", () => {
    expect(page(html`<!-- <p title=${1}>${2}</p> --><p>${3}</p>`)).toBe(`<!-- <p title=></p> --><p>3</p>`);
    expect(page(html`<p>${1}<!--${2}-->${3}</p><table><!-- ${4} --><tr><td>${5}</td></tr></table>`)).toMatch(
      /^<p>1(<!---->)?3<\/p><table><!-- {2}--><tbody><tr><td>5<\/td><\/tr><\/tbody><\/table>$/
    );
  });

  it("gives the parser nothing that other parsers read in another way, such as the one of happy-dom", () => {
    const seen: string[] = [];
    const own = Object.getOwnPropertyDescriptor(Element.prototype, "innerHTML")!;
    const spy = vi.spyOn(Element.prototype, "innerHTML", "set").mockImplementation(function (this: Element, code: string) {
      seen.push(code);
      own.set!.call(this, code);
    });
    const root = document.createElement("div");
    render(root, html`${1}<p title=${2} class="a ${3}" .id=${"x"} @click=${() => 1}>${4}</p><table>${html`<tr><td>${5}</td></tr>`}</table>`);
    spy.mockRestore();
    flush();
    expect(root.textContent).toBe("145");
    expect(seen).toHaveLength(2);
    for (const code of seen) {
      expect(code).toMatch(/^[ -~]*$/); // no strange letters
      expect(code).not.toMatch(/<(?!\/?[a-z]|!--)/); // no `</?`, `<?`, `<!x`: a browser makes a comment of them
    }
  });

  it("a value stands in its place in a table, also behind a text with =", () => {
    const rows = [1, 2].map((n) => html`<tr title=a><td>x = ${n}</td></tr>`);
    expect(page(html`<table><caption>${0}</caption>${rows}</table>`)).toBe(
      `<table><caption>0</caption><tr title="a"><td>x = 1</td></tr><tr title="a"><td>x = 2</td></tr></table>`
    );
  });

  it("keeps the capital letters of a name, also when the text has that name in other letters", () => {
    const names: string[] = [];
    const root = draw(html`<p>.foobar = 1</p><i .fooBar="foobar ${1}" @myEvent=${() => names.push("myEvent")} data-Id=${2}></i>`);
    const i: any = root.querySelector("i");
    i.dispatchEvent(new Event("myEvent"));
    expect([Object.keys(i), names, i.dataset.id]).toEqual([["fooBar"], ["myEvent"], "2"]);
    expect(page(html`<svg viewBox=${"0 0 1 1"}></svg>`)).toBe(`<svg viewBox="0 0 1 1"></svg>`);
  });

  it("reads the real attribute name when the value prefix has = or a look-alike name", () => {
    const input = draw(html`<input .value="a=1&value=${"world"}" />`).querySelector("input")! as HTMLInputElement & Record<string, unknown>;
    expect(input.value).toBe("a=1&value=world");
    expect("&value" in input).toBe(false);

    const div = draw(html`<div data-foo="data_foo=${"bar"}"></div>`).querySelector("div")!;
    expect(div.getAttribute("data-foo")).toBe("data_foo=bar");
    expect(div.getAttribute("data_foo")).toBe(null);

    const quoted = draw(html`<div data-Foo='data-foo=${"x"}' title="a=1=${"y"}"></div>`).querySelector("div")!;
    expect(quoted.getAttribute("data-foo")).toBe("data-foo=x");
    expect(quoted.getAttribute("title")).toBe("a=1=y");

    const spaced = draw(html`<input .value = "a=1=${"z"}" />`).querySelector("input")!;
    expect(spaced.value).toBe("a=1=z");

    const flag = draw(html`<button ?disabled="n=1=${true}">x</button>`).querySelector("button")!;
    expect(flag.hasAttribute("disabled")).toBe(true);
    expect(flag.hasAttribute("n")).toBe(false);

    const svg = draw(html`<svg viewBox="0 0 ${"1"} 1"></svg>`).querySelector("svg")!;
    expect(svg.getAttribute("viewBox")).toBe("0 0 1 1");

    const both = draw(html`<i .fooBar="x .foobar=${"y"}" data-Id="n=2=${"c"}"></i>`).querySelector("i")! as HTMLElement & {
      fooBar?: string;
      foobar?: string;
    };
    expect(both.fooBar).toBe("x .foobar=y");
    expect(both.foobar).toBeUndefined();
    expect(both.getAttribute("data-id")).toBe("n=2=c");

    const click = vi.fn();
    const btn = draw(html`<button title="@click=${"x"}" @click=${click}>x</button>`).querySelector("button")!;
    btn.dispatchEvent(new Event("click"));
    expect(click).toHaveBeenCalledTimes(1);

    expect(page(html`<p class=pre${"fix"} title="a=1=${"b"}"></p>`)).toBe(`<p class="prefix" title="a=1=b"></p>`);
  });

  it("&amp; around a value is an &, as in every other attribute", () => {
    expect(titles(html`<p title="Tom &amp; ${"Ann"}">${1}</p>`)).toEqual(["Tom & Ann"]);
  });

  it("shows nothing for a value where only text can stand, and works behind it", () => {
    for (const tag of ["textarea", "title", "style"]) {
      const strings: any = [`<${tag}>a <b "${"c "}`, `</${tag}><p class="x">`, `</p>`];
      expect(draw((html as any)(Object.assign(strings, { raw: strings }), 1, 2)).querySelector("p")!.outerHTML).toBe(`<p class="x">2</p>`);
    }
    const root = draw(html`<style>@media (1px<width) { a::before { content: "<b"; } } /* don't */</style><p class='x'>${1}</p>`);
    expect(root.querySelector("p")!.textContent).toBe("1");
  });

  it("leaves nothing of its own in the page, also in old elements that hold only text", () => {
    for (const tag of ["xmp", "iframe", "noembed"]) {
      const strings: any = [`<${tag}>`, `</${tag}><p>`, `</p>`];
      const root = draw((html as any)(Object.assign(strings, { raw: strings }), 1, 2));
      flush();
      expect([root.innerHTML.replace(/<(\/?)(xmp|iframe|noembed)>/g, "<$1x>"), root.querySelector("p")!.textContent]).toEqual([
        expect.stringMatching(/^<x>1?<\/x><p>2<\/p>$/),
        "2",
      ]);
    }
  });
});
