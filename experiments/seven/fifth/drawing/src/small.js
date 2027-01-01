import * as H from "jods-src/html/index"; import * as E from "jods-src/element/index"; import * as HY from "jods-src/html/hydrate"; import { store } from "jods-src/index"; import * as Li from "jods-src/list/index"; import { h } from "jods-src/h/index";
import * as L from "lit-html"; import { LitElement } from "lit";
Object.assign(window, { ...H, ...E, store, HY, L, h, LitElement, ...Li, tick: () => new Promise((r) => setTimeout(r)) });
