import { store } from "jods"; import { JodsElement, ancestor } from "jods/element"; import { provide, consume } from "jods/context";
class XTabs extends JodsElement { tabs = store({ active: "a" }); onconnect() { provide(this, "tabs", this.tabs, { signal: this.signal }); } }
declare const el: XTabs;
export const typo = consume<{ active: string }>(el, "tab");           // wrong key
export const wrong = consume<{ selected: number }>(el, "tabs");       // wrong type
export const wrong2 = ancestor(el, XTabs)!.tab;                       // wrong name
