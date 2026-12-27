import { expect, test } from "@playwright/test";
import { openShell } from "./helpers";

test.describe("element lifecycle (Chromium + dist/)", () => {
  test("upgrades markup that existed before customElements.define", async ({
    page,
  }) => {
    await openShell(page);
    const result = await page.evaluate(async () => {
      const { JodsElement } = await import("jods/element");
      const { html } = await import("jods/html");

      const tag = `x-upgrade-${Math.random().toString(36).slice(2, 8)}`;
      const el = document.createElement(tag);
      el.textContent = "pending";
      document.body.appendChild(el);

      class UpgradeEl extends JodsElement {
        render() {
          return html`<span data-ok="1">upgraded</span>`;
        }
      }
      UpgradeEl.define(tag);

      await Promise.resolve();
      await new Promise((r) => setTimeout(r, 0));

      return {
        text: el.textContent,
        ok: el.querySelector("[data-ok]")?.getAttribute("data-ok") ?? null,
        isUpgrade: customElements.get(tag) != null,
      };
    });

    expect(result.isUpgrade).toBe(true);
    expect(result.ok).toBe("1");
    expect(result.text).toContain("upgraded");
  });

  test("parent/child build onconnect ondisconnect survive mount unmount remount (#603)", async ({
    page,
  }) => {
    await openShell(page);
    const result = await page.evaluate(async () => {
      const { store } = await import("jods");
      const { JodsElement } = await import("jods/element");
      const { html } = await import("jods/html");

      // #603: child reads store state in onconnect while nested under a parent.
      const state = store({ x: 1 });
      const log: string[] = [];
      const uid = Math.random().toString(36).slice(2, 8);
      const childTag = `a-child-${uid}`;
      const parentTag = `a-parent-${uid}`;

      class Child extends JodsElement {
        build() {
          log.push("child:build");
        }
        onconnect() {
          log.push(`child:onconnect:${state.x}`);
          // Use AbortSignal so remount does not stack duplicate listeners.
          this.addEventListener(
            "click",
            () => log.push("child:click"),
            { signal: this.signal }
          );
        }
        ondisconnect() {
          log.push("child:ondisconnect");
        }
        render() {
          return html`<span data-child="1">${state.x}</span>`;
        }
      }
      Child.define(childTag);

      class ParentHost extends JodsElement {
        builds = 0;
        build(root: ParentNode) {
          this.builds++;
          log.push("parent:build");
          root.appendChild(document.createElement(childTag));
        }
        onconnect() {
          log.push("parent:onconnect");
        }
        ondisconnect() {
          log.push("parent:ondisconnect");
        }
        render() {
          log.push("parent:render");
        }
      }
      ParentHost.define(parentTag);

      const host = document.createElement(parentTag) as HTMLElement & {
        builds: number;
      };
      document.body.appendChild(host);
      await new Promise((r) => setTimeout(r, 0));
      const child1 = host.querySelector(childTag) as HTMLElement;
      child1.click();

      host.remove();
      await new Promise((r) => setTimeout(r, 0));

      document.body.appendChild(host);
      await new Promise((r) => setTimeout(r, 0));
      const child2 = host.querySelector(childTag) as HTMLElement;
      child2.click();
      child2.click();

      state.x = 2;
      await new Promise((r) => setTimeout(r, 0));

      return {
        log,
        builds: host.builds,
        childText: child2.textContent,
        clickCount: log.filter((l) => l === "child:click").length,
        sameChild: child1 === child2,
      };
    });

    // build runs once per element lifetime; onconnect runs each mount.
    expect(result.log.filter((l) => l === "parent:build").length).toBe(1);
    expect(result.log.filter((l) => l === "child:build").length).toBe(1);
    expect(result.log.filter((l) => l.startsWith("child:onconnect:")).length).toBe(
      2
    );
    expect(result.log.filter((l) => l === "child:ondisconnect").length).toBe(1);
    expect(result.log.filter((l) => l === "parent:ondisconnect").length).toBe(1);
    expect(result.log.filter((l) => l === "parent:onconnect").length).toBe(2);
    // One click before unmount + two after remount (signal prevented leaks).
    expect(result.clickCount).toBe(3);
    expect(result.builds).toBe(1);
    expect(result.sameChild).toBe(true);
    expect(result.childText).toBe("2");
  });

  test("ancestor crosses real shadow boundaries", async ({ page }) => {
    await openShell(page);
    const result = await page.evaluate(async () => {
      const { store } = await import("jods");
      const { JodsElement, ancestor } = await import("jods/element");
      const { html } = await import("jods/html");

      const uid = Math.random().toString(36).slice(2, 8);
      const tabsTag = `x-tabs-${uid}`;
      const tabTag = `x-tab-${uid}`;
      const tabsStore = store({ active: "a" });

      class XTabs extends JodsElement {
        static shadow = true;
        tabs = tabsStore;
        build(root: ShadowRoot) {
          const wrap = document.createElement("div");
          wrap.className = "panel";
          root.appendChild(wrap);
        }
        render() {
          // Keep shadow content; tabs are projected by appending into .panel.
        }
      }
      class XTab extends JodsElement {
        static props = { name: "" };
        declare name: string;
        render() {
          const tabs = ancestor(this, XTabs)?.tabs;
          this.dataset.on = tabs?.active === this.name ? "1" : "0";
          return html`${this.name}`;
        }
      }
      XTabs.define(tabsTag);
      XTab.define(tabTag);

      const tabs = document.createElement(tabsTag);
      document.body.appendChild(tabs);
      await new Promise((r) => setTimeout(r, 0));

      // Place children inside the shadow tree (not light-DOM slots) so
      // Element.closest cannot see the host while ancestor() still can.
      const panel = (tabs as HTMLElement & { shadowRoot: ShadowRoot }).shadowRoot
        .querySelector(".panel")!;
      const a = document.createElement(tabTag);
      a.setAttribute("name", "a");
      const b = document.createElement(tabTag);
      b.setAttribute("name", "b");
      panel.append(a, b);
      await new Promise((r) => setTimeout(r, 0));

      const found = ancestor(a, XTabs);
      const bySelector = ancestor(a, tabsTag);
      const closestFails = a.closest(tabsTag);

      tabsStore.active = "b";
      await new Promise((r) => setTimeout(r, 0));

      return {
        foundIsTabs: found === tabs,
        bySelectorIsTabs: bySelector === tabs,
        closestIsNull: closestFails == null,
        aOn: (a as HTMLElement).dataset.on,
        bOn: (b as HTMLElement).dataset.on,
        shadow: !!(tabs as HTMLElement & { shadowRoot?: ShadowRoot }).shadowRoot,
      };
    });

    expect(result.shadow).toBe(true);
    expect(result.foundIsTabs).toBe(true);
    expect(result.bySelectorIsTabs).toBe(true);
    expect(result.closestIsNull).toBe(true);
    expect(result.aOn).toBe("0");
    expect(result.bOn).toBe("1");
  });

  test("jods/context provide/consume across shadow DOM", async ({ page }) => {
    await openShell(page);
    const result = await page.evaluate(async () => {
      const { store } = await import("jods");
      const { provide, consume } = await import("jods/context");

      const host = document.createElement("div");
      const root = host.attachShadow({ mode: "open" });
      const child = document.createElement("span");
      root.appendChild(child);
      document.body.appendChild(host);

      const tabs = store({ active: "one" });
      provide(host, "tabs", tabs);
      const got = consume(child, "tabs") as { active: string } | undefined;
      const missing = consume(child, "nope", "fallback");

      return {
        same: got === tabs,
        active: got?.active,
        missing,
      };
    });

    expect(result.same).toBe(true);
    expect(result.active).toBe("one");
    expect(result.missing).toBe("fallback");
  });

  test("real form bindings for input select checkbox submit", async ({
    page,
  }) => {
    await openShell(page);
    const result = await page.evaluate(async () => {
      const { store } = await import("jods");
      const { html, render } = await import("jods/html");

      const form = store({
        name: "",
        color: "red",
        on: false,
        submitted: 0,
      });
      const root = document.getElementById("root")!;
      const view = () => html`
        <form
          id="f"
          @submit=${(e: Event) => {
            e.preventDefault();
            form.submitted++;
          }}
        >
          <input
            id="name"
            .value=${form.name}
            @input=${(e: Event) => {
              form.name = (e.target as HTMLInputElement).value;
            }}
          />
          <select
            id="color"
            .value=${form.color}
            @change=${(e: Event) => {
              form.color = (e.target as HTMLSelectElement).value;
            }}
          >
            <option value="red">red</option>
            <option value="blue">blue</option>
          </select>
          <input
            id="on"
            type="checkbox"
            .checked=${form.on}
            @change=${(e: Event) => {
              form.on = (e.target as HTMLInputElement).checked;
            }}
          />
          <button type="submit">go</button>
        </form>
      `;
      render(root, view());

      const name = root.querySelector("#name") as HTMLInputElement;
      const color = root.querySelector("#color") as HTMLSelectElement;
      const on = root.querySelector("#on") as HTMLInputElement;
      const f = root.querySelector("#f") as HTMLFormElement;

      name.value = "Ada";
      name.dispatchEvent(new Event("input", { bubbles: true }));
      color.value = "blue";
      color.dispatchEvent(new Event("change", { bubbles: true }));
      on.checked = true;
      on.dispatchEvent(new Event("change", { bubbles: true }));
      f.requestSubmit();

      render(root, view());

      return {
        name: form.name,
        color: form.color,
        on: form.on,
        submitted: form.submitted,
        nameDom: (root.querySelector("#name") as HTMLInputElement).value,
        colorDom: (root.querySelector("#color") as HTMLSelectElement).value,
        onDom: (root.querySelector("#on") as HTMLInputElement).checked,
        sameName: root.querySelector("#name") === name,
      };
    });

    expect(result).toEqual({
      name: "Ada",
      color: "blue",
      on: true,
      submitted: 1,
      nameDom: "Ada",
      colorDom: "blue",
      onDom: true,
      sameName: true,
    });
  });
});
