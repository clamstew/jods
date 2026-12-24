# Utiliser jods avec les Web Components

> Éléments personnalisés simples avec un store jods. Sans aide, avec JodsElement ou avec shadow

`JodsElement` est une base fine pour les éléments personnalisés : construction unique, suivi automatique des lectures de store dans `render()`, et repeint lorsque ces stores changent. Un store jods reste un objet simple que vous mutez (`counter.count++`). Pas de hooks, pas de compilateur.

**Sur cette page**

1. [Tutoriel](#tutorial) - trois chemins de markup (`jods/html`, `jods/h`, `jods/element` brut)
2. [Props et listes](#props-and-lists) - `static props`, listes avec clé, quand utiliser quoi
3. [Styles et shadow](#styling) - apps en Light DOM, widgets en Shadow DOM, encapsulation
4. [Référence](#reference) - cycle de vie, hydratation static-first, DSD, Lit, `HTMLElement` brut

Ce que `JodsElement` fait pour vous sur chaque chemin :

- **construction unique** : `build(root)` uniquement à la première connexion (les déplacements / reconnexions l'ignorent)
- **suivi automatique** : `render()` enregistre les lectures de stores jods et repeint lorsque ces stores changent. Aucune déclaration `store` / `stores` n'est requise.
- **abonnement / désabonnement** : câblés dans `connectedCallback` / `disconnectedCallback`. Les `store` / `stores` explicites restent pris en charge pour les stores personnalisés et pour les stores qui doivent repeindre même lorsqu'un rendu donné ne les lit pas.
- **regroupement** : les notifications du store passent par `update()`, et plusieurs écritures synchrones ou attributs observés se fusionnent en un rendu de microtâche.

Utilisez `onconnect` / `ondisconnect` pour les ressources externes (écouteurs window, timers), pas pour configurer le DOM. Préférez `this.signal` dans `onconnect()` pour que ces écouteurs et les appels `fetch()` s'interrompent automatiquement à la déconnexion.

## Tutoriel {#tutorial}

Les docs destinées aux humains commencent par le HTML familier :

1. `jods/html` - recommandé / templates étiquetés style Lit
2. `jods/h` - remplacement plus petit pour les bundles minimaux et les agents de code
3. `jods/element` brut - liaisons DOM manuelles, sans aide de markup

Les tailles gzip exactes figurent une seule fois dans [Quand utiliser quoi](#when-to-use-which) (et [Taille du bundle](https://jods.run/fr/bundle-size.md)). Shadow DOM, `static props` et `jods/list` couvrent l'encapsulation, les props parent-enfant et les lignes avec clé. Le `HTMLElement` brut reste dans [Référence](#reference).

### Idiomes partagés {#shared-idioms}

Énoncez-les une fois et réutilisez-les partout :

- **Fichiers dédiés.** Gardez chaque classe `JodsElement` dans son propre fichier.
- **Ordre de définition.** Préférez `MyEl.define("x-tag")` après le corps de la classe (zéro piège d'ordre). `define("x-tag", MyEl)` fonctionne aussi. Si vous enregistrez dans le corps de la classe, placez `static { this.define("x-tag"); }` **sous** `static props` et `static shadow`. Inverser cet ordre casse les props réactives (et peut ignorer le shadow pour des nœuds DOM déjà dans le document). En développement (`process.env.NODE_ENV !== "production"`), `jods/element` journalise un avertissement ; la production reste à **0 B**. `MyEl.define(tag)` et `static { this.define(tag); }` renvoient le constructeur de la sous-classe et ne font rien lorsque la balise est déjà enregistrée.
- **Point d'appel du template.** Gardez un template `jods/html` à un seul point d'appel (une fonction ou une méthode) pour que les rendus suivants mettent à jour les zones d'insertion en place. Deux templates qui se ressemblent à des endroits différents sont des templates différents et se remontent.

Stores partagés pour les exemples ci-dessous :

```js
// stores.ts
import { store, computed } from "jods";

export const counter = store({ count: 0 });

export const todos = store({
  items: [{ id: 1, text: "Try jods", done: false }],
  draft: "",
  nextId: 2,
});
todos.left = computed(
  () => todos.items.filter((item) => !item.done).length
);
```

### 1. `jods/html` {#jodshtml-tagged-templates-293-kb-gzip}

Défaut recommandé pour les humains. Templates étiquetés style Lit. Voir [Quand utiliser quoi](#when-to-use-which) pour les tailles.

```js
// counter-card.ts
import { html } from "jods/html";
import { JodsElement } from "jods/element";
import { counter } from "./stores";

class XCounter extends JodsElement {
  render() {
    return html`
      <button @click=${() => counter.count--}>-</button>
      <b>${counter.count}</b>
      <button @click=${() => counter.count++}>+</button>
    `;
  }
}
XCounter.define("x-counter");
```

`html` renvoie `{ strings, values }`. `JodsElement.render()` peut renvoyer ce résultat. L'élément le monte dans `this.root` via `Symbol.for("jods.render")`. `jods/element` et `jods/html` restent des entrées distinctes. Aucune n'importe l'autre.

Vous pouvez toujours appeler `render(container, result)` vous-même. Au premier appel, il monte. Lorsque le **même `TemplateStringsArray` du point d'appel** est réutilisé, il ne met à jour en place que les zones d'insertion qui ont changé. Les nœuds DOM, le focus, la sélection et l'état des `<input>` restent en place. Voir [Idiomes partagés](#shared-idioms) pour la règle du point d'appel unique.

Zones d'insertion :

| Syntaxe | Rôle |
| --- | --- |
| `` html`<p>${v}</p>` `` | Texte / enfant. Chaînes, nombres, `Node`, résultats `html` imbriqués, tableaux imbriqués. Ignore `null` / `undefined` / `false` / `true`. |
| `` attr=${v} `` / `` attr="${v}" `` | Attribut à valeur entière. `null` / `undefined` / `false` le retirent ; `true` définit `""`. |
| `` class="card ${active ? "on" : ""}" `` | Attribut partiel / à plusieurs trous. Segments statiques + valeurs converties en chaîne ; `null` / `undefined` / `false` deviennent `""`. Aussi `style="width:${w}%"` et `href="/items/${id}/${slug}"`. |
| `` ?disabled=${cond} `` | Attribut booléen. Une valeur truthy définit `""` ; une valeur falsy le retire. |
| `` .value=${v} `` / `` .checked=${v} `` | Propriété DOM, appliquée après les enfants (`<select .value=${v}>`). Annule les modifications utilisateur rejetées au re-rendu tout en conservant le focus. Les formes d'attribut (`value=${v}`) laissent les modifications utilisateur intactes. |
| `` @click=${fn} `` | Écouteur d'événement. Se remplace lorsque l'identité de la fonction change ; se retire avec `null` / `undefined` / `false` ; ne fait rien lorsque la même référence est passée à nouveau. |

Les tableaux enfants se réconcilient **par position**, sauf si le template de la ligne a un `key`. Mettez `key=${id}` sur le premier élément de la ligne et elle garde ses nœuds DOM lors d'un réordonnancement, d'une insertion ou d'une suppression :

```js
html`<ul>
  ${todos.items.map((item) => html`<li key=${item.id}>${item.text}</li>`)}
</ul>`;
```

`key` ne sert qu'à l'identité et n'est jamais écrit dans le DOM. Les clés doivent être uniques dans une même zone d'insertion. En cas de doublons, toutes les lignes s'affichent, mais seule la première garde ses nœuds et les autres sont recréées. La clé doit être une seule valeur : écrivez `` key=${`${a}-${b}`} ``, et non `key="${a}-${b}"`, qui reste un attribut normal. Un `key` sur tout autre élément reste aussi un attribut normal.

#### Mises en garde de `jods/html` {#jodshtml-caveats}

- **Identité du point d'appel.** L'analyse est mise en cache sur l'objet `TemplateStringsArray`. Gardez le template à un seul point d'appel. Voir [Idiomes partagés](#shared-idioms).
- **Listes sans clé.** Les tableaux enfants sans `key` déplacent le contenu par index. Ajoutez `key=${id}` lorsque les lignes doivent garder leur identité lors d'un réordonnancement.
- **Focus sur les lignes déplacées.** Les réordonnancements utilisent `moveBefore()` si le navigateur le propose, ce qui conserve le focus. Les autres navigateurs utilisent `insertBefore()`, et un input qui a le focus dans une ligne déplacée le perd (sa valeur reste). `reconcileList` restaure le focus lui-même.
- **Éléments à texte brut.** Les trous à l'intérieur de `<textarea>`, `<style>`, `<title>` et `<script>` ne sont pas fiables. Ces éléments traitent le markup comme du texte. Définissez plutôt `.value` / `textContent`.
- **Contenu de `<template>`.** Les trous à l'intérieur d'un élément `<template>` imbriqué ne sont pas parcourus.
- **Marqueurs de commentaire.** Les trous d'enfant laissent des marqueurs de commentaire avec nonce dans le DOM vivant (`innerHTML` les affichera). Les marqueurs internes de commentaire et d'attribut utilisent un nonce par chargement, afin que des commentaires statiques tels que `<!--j#0-->` n'entrent pas en collision.
- **Navigateur uniquement.** `render` a besoin de `document`.
- **Trusted Types.** Le montage assigne `innerHTML` sur un `<template>`. Une CSP Trusted Types doit autoriser cette assignation (ou une politique capable de produire le markup).
- **Conteneurs vidés.** Si autre chose appelle `container.replaceChildren()` ou définit `innerHTML = ""`, le `render` suivant avec le même template remonte au lieu de mettre à jour des nœuds détachés.

### 2. `jods/h` {#jodsh-hyperscript-401-b-gzip}

Remplacement plus petit lorsque vous ou un agent de code voulez le bundle le plus petit possible. Voir [Quand utiliser quoi](#when-to-use-which) pour les tailles. Gardez les classes dans leurs propres fichiers ([Idiomes partagés](#shared-idioms)).

```js
// counter-card.ts
import { h } from "jods/h";
import { JodsElement } from "jods/element";
import { counter } from "./stores";

class XCounter extends JodsElement {
  render() {
    return [
      h("button", { onclick: () => counter.count-- }, "-"),
      " ",
      h("b", null, String(counter.count)),
      " ",
      h("button", { onclick: () => counter.count++ }, "+"),
    ];
  }
}
XCounter.define("x-counter");
```

`JodsElement.render()` peut renvoyer un `Node` ou un `Node[]`. L'élément monte cette valeur dans `this.root` avec `replaceChildren(...)`. `null` / `false` vident les enfants. Renvoyer `undefined` (la valeur par défaut d'un `render()` impératif) laisse le DOM tel que `render()` l'a muté. Renvoyer un nouvel arbre `h(...)` remonte ces nœuds : gardez les `<input>` / `<textarea>` / `<select>` focalisés dans `build(root)` et patchez-les dans `render()`, ou utilisez `jods/html`. Renvoyer `Node` / `Node[]` remplace aussi les nœuds de style ajoutés par `build(root)`. Utilisez `adoptedStyleSheets`, ou renvoyez le nœud de style dans le tableau.

`h(tag, props?, ...children)` :

- Passez `null` pour `props` lorsque vous n'avez que des enfants : `h("div", null, "hi")`.
- Les clés `on*` avec une valeur fonction appellent `addEventListener(name.slice(2), fn)` (`onclick` → `"click"`). Utilisez des noms d'événement en minuscules (`onclick`, pas `onClick`).
- Les clés qui commencent par `"."` définissent une propriété DOM **après** l'ajout des enfants, donc `h("select", { ".value": "b" }, optionA, optionB)` fonctionne.
- Les autres clés sont des attributs HTML : `null` / `undefined` / `false` retirent l'attribut ; `true` définit `""` ; sinon `String(value)`. `style` est un attribut chaîne (`style: "color:red"`), pas un objet de style.
- Enfants : `null` / `undefined` / `false` / `true` sont ignorés (ainsi `cond && h(...)` ne rend rien). Les tableaux s'aplatissent à n'importe quelle profondeur. Les `Node` sont ajoutés tels quels. Les autres primitifs deviennent des nœuds texte.

`jods/h` crée **uniquement des éléments HTML**. Pour le SVG, utilisez `jods/html` ou `document.createElementNS`. Ne passez pas de chaînes non fiables à `onclick` ou à `.innerHTML`. Placez le texte utilisateur dans les enfants / `textContent`.

### 3. `jods/element` brut {#2-jodselement}

Le même compteur avec du DOM brut et sans aide de markup. `build(root)` s'exécute **une fois** par instance ; les écouteurs vivent sur les boutons ; mettez en cache le `<b>`. Enregistrement : [Idiomes partagés](#shared-idioms).

```js
// counter-card.ts
import { JodsElement } from "jods/element";
import { counter } from "./stores";

class XCounter extends JodsElement {
  build(root) {
    const dec = document.createElement("button");
    const inc = document.createElement("button");
    dec.textContent = "-";
    inc.textContent = "+";
    dec.onclick = () => counter.count--;
    inc.onclick = () => counter.count++;
    this.b = document.createElement("b");
    root.append(dec, this.b, inc);
  }
  render() {
    this.b.textContent = counter.count;
  }
}
XCounter.define("x-counter");
```

## Props et listes {#props-and-lists}

Props parent-enfant, lignes avec clé qui conservent l'identité DOM et le focus, et aide-mémoire des tailles.

### `static props` {#4-static-props}

Déclarez les props par instance avec un objet simple de valeurs par défaut. Les types viennent de `typeof` sur chaque défaut. Les clés primitives deviennent des propriétés d'instance réactives et des attributs observés en kebab-case. Les clés objet, `null`, `undefined` et fonction restent en JS uniquement. Utilisez cela pour le passage de props parent-enfant.

```js
// badge-card.ts
import { JodsElement } from "jods/element";

class XBadge extends JodsElement {
  static shadow = true;
  static props = {
    count: 0,
    items: [],
    onSelect: () => {},
    label: "",
    maxItems: 10,
    disabled: false,
    user: null,
  };

  render() {
    this.root.textContent = `${this.label} (${this.maxItems})`;
  }
}
XBadge.define("x-badge");
```

Trois façons de passer des props :

1. **Attributs HTML déclaratifs** (chaînes et primitifs uniquement) : `<x-badge label="Orders" max-items="20"></x-badge>`
2. **Liaison parent-enfant** dans `jods/html` (``.prop=${value}``) et `jods/h` (`h("x-badge", { label, maxItems, ".user": user })`)
3. **Assignation directe de propriété JS** après `createElement` / `querySelector` (fonctionne aussi pour les objets, tableaux et fonctions) :

```js
const badge = document.createElement("x-badge") as XBadge;
// or: const badge = document.querySelector<XBadge>("x-badge");
badge.label = "Orders";
badge.maxItems = 20;
badge.user = { name: "Pip Hazel" };
badge.onSelect = (id) => console.log(id);
```

En TypeScript, ajoutez des champs `declare` correspondants sur la sous-classe (`declare label: string`). Les propriétés directes correspondent aux éléments natifs, donc les liaisons ci-dessus restent naturelles.

Coercion pour les primitifs observés :

| Type du défaut | Comportement de l'attribut |
| --- | --- |
| `string` | Observé. Un attribut manquant conserve le défaut. |
| `number` | Observé. `null`, `""` et `NaN` retombent sur le défaut. `"0"`, `"-5"` et `"3.14"` sont convertis avec `Number`. |
| `boolean` | Présence HTML. Présent signifie `true`, y compris `disabled="false"`. Absent signifie `false`. |

Définir `el.maxItems = 20` ou `el.user = next` ignore les no-ops `Object.is` et appelle `update()`. Les attributs ne se reflètent pas par défaut. Les écritures JS restent hors du DOM.

Mise en garde pour un défaut booléen `true` : retirer l'attribut donne `false`, même si le défaut était `true`. C'est le comportement standard de présence HTML.

Les défauts tableau et objet sont partagés par référence entre les instances. `static props` est un sac peu profond de primitifs. Remplacez les tableaux et les objets. Une mutation en place telle que `.push()` n'appelle pas `update()`.

```js
// Avoid: mutates the shared default and skips update()
this.items.push(x);

// Prefer: immutable replace triggers update()
this.items = [...this.items, x];
```

Pour des collections mutables ou un état réactif par instance, préférez `store()` :

```js
// list-card.ts
import { store } from "jods";
import { JodsElement } from "jods/element";

class XList extends JodsElement {
  state = store({ items: [] });
  render() {
    this.root.textContent = this.state.items.join(",");
  }
}
XList.define("x-list");
```

<details>
<summary>Cas limites et règles</summary>

- Les propriétés propres pré-upgrade (`el.items = [...]` avant `customElements.define()`) sont récupérées à la connexion.
- Une propriété JS définie avant la connexion l'emporte sur le défaut.
- Les attributs HTML initiaux sont lus avant le premier rendu. La connexion peint tout de même une fois.
- En développement, les défauts objet plain et tableau dans `static props` sont profondément gelés, et `jods/element` avertit une fois par défaut mutable. Les objets et tableaux imbriqués sont aussi gelés. Les proxies `store()`, les callbacks et les instances de classe (`Date`, `Map`, `Set`, nœuds DOM, classes personnalisées) restent intacts. Node et les bundlers chargent `dist/element.dev.js` via la condition d'export `development`. La production de `jods/element` reste épurée (**0 B**).
- Une sous-classe sans son propre `static props` hérite de l'objet parent. Une sous-classe qui déclare `static props` le remplace. Étalez l'objet parent pour l'étendre : `static props = { ...Parent.props, extra: "" }`.
- Si la sous-classe définit déjà un getter ou un setter pour une clé, `JodsElement` laisse cet accesseur tranquille.
- Évitez les noms intégrés de `HTMLElement` tels que `id`, `title` et `hidden`.
- Exemple de défauts partagés gelés en développement :

```js
class XItems extends JodsElement {
  static props = { items: [] };
  render() {
    this.root.textContent = this.items.join(",");
  }
}
const a = new XItems();
const b = new XItems();
a.items.push("x"); // TypeError in development (frozen shared default)
a.items = [...a.items, "x"]; // reactive replace
```

</details>

### Listes et inputs {#lists-and-inputs}

Dans `jods/html`, commencez par [`key=${id}` sur la ligne](#jodshtml-tagged-templates-293-kb-gzip). Utilisez `jods/list` avec `jods/h` ou des nœuds créés à la main, ou lorsque vous avez besoin qu'il restaure le focus dans tous les navigateurs.

Les listes avec clé réutilisent les nœuds de ligne par id pour qu'un `<input>` dans une ligne conserve le focus lors d'un réordonnancement, d'une insertion ou d'une suppression. Importez `reconcileList` depuis l'entrée optionnelle `jods/list`. Les apps qui ne l'utilisent pas paient **0 B** sur `jods`, `jods/element`, `jods/h` et `jods/html`. Taille : [Quand utiliser quoi](#when-to-use-which).

`reconcileList(parent, items, keyOf, render)` :

- `parent` ne doit contenir que des lignes de liste (`ul`, `ol`, `tbody`, ou un wrapper dédié).
- `keyOf(item, index)` doit renvoyer un primitif stable (`id`).
- `render(item, index, node)` reçoit le nœud précédent pour cette clé (`undefined` à la première création). Mettez à jour ce nœud en place et renvoyez un nœud `Element` ou `Text`. Ne renvoyez pas un `DocumentFragment` (il se vide au passage suivant) ni un `HtmlResult` (cela lève un `TypeError`).
- Les clés manquantes (`null` / `undefined`) ou en double ignorent cet élément. Les nœuds de ligne inutilisés sont retirés.

Placez le texte utilisateur dans `textContent` ou dans `.value` de l'input. N'écrivez un champ que lorsqu'il a changé.

#### TodoList avec `jods/html` (recommandé)

Gardez un nœud `<ul>` stable. Réconciliez les lignes dedans, puis placez ce nœud dans le template. `reconcileList` a besoin d'un `Element` DOM par ligne, tandis que ``render(li, html`...`)`` vous permet d'écrire et de patcher le markup de ligne avec `jods/html` en place. Les écritures directes sur le store (`item.done = !item.done`, `todos.items.push(...)`, `todos.items = next`) planifient un seul rendu `JodsElement`. Pas de hooks.

```js
import { batch } from "jods/batch";
import { JodsElement } from "jods/element";
import { html, render } from "jods/html";
import { reconcileList } from "jods/list";
import { todos } from "./stores";

class TodoList extends JodsElement {
  build() {
    this.ul = document.createElement("ul");
  }
  render() {
    reconcileList(
      this.ul,
      todos.items,
      (item) => item.id,
      (item, _index, node) => {
        const li = node ?? document.createElement("li");
        render(
          li,
          html`
            <input
              type="checkbox"
              .checked=${item.done}
              @change=${() => {
                item.done = !item.done;
              }}
            />
            <input
              .value=${item.text}
              @input=${(e) => {
                item.text = e.target.value;
              }}
            />
            <button
              type="button"
              @click=${() => {
                const i = todos.items.indexOf(item);
                if (i > 0) {
                  const next = todos.items.slice();
                  [next[i - 1], next[i]] = [next[i], next[i - 1]];
                  todos.items = next;
                }
              }}
            >
              Up
            </button>
            <button
              type="button"
              @click=${() => {
                todos.items = todos.items.filter((row) => row.id !== item.id);
              }}
            >
              Delete
            </button>
          `
        );
        li.dataset.id = String(item.id);
        li.classList.toggle("done", item.done);
        return li;
      }
    );
    return html`
      <form
        @submit=${(e) => {
          e.preventDefault();
          const text = todos.draft.trim();
          if (!text) return;
          batch(todos, () => {
            todos.items.push({
              id: todos.nextId++,
              text,
              done: false,
            });
            todos.draft = "";
          });
        }}
      >
        <input
          .value=${todos.draft}
          @input=${(e) => {
            todos.draft = e.target.value;
          }}
        />
        <button type="submit">Add</button>
      </form>
      ${this.ul}
    `;
  }
}
TodoList.define("x-todo-list");
```

Cet exemple n'utilise pas `key` : c'est donc le nœud stable `this.ul` qui conserve l'identité des lignes. Avec `key=${item.id}` sur chaque `<li>`, `html` le fait pour vous et vous pouvez retirer `this.ul` et `jods/list`.

:::tip 🪶 Remplacement pour un bundle plus petit
Besoin de la même liste avec `jods/h` ? Ouvrez les détails ci-dessous, ou parcourez le court extrait de liste `jods/h` dans [Référence](#reference-jodsh-list).
:::

<details>
<summary>Même liste avec <code>jods/h</code></summary>

```js
import { batch } from "jods/batch";
import { JodsElement } from "jods/element";
import { h } from "jods/h";
import { reconcileList } from "jods/list";
import { todos } from "./stores";

class TodoList extends JodsElement {
  build(root) {
    this.input = h("input", {
      oninput: () => {
        todos.draft = this.input.value;
      },
    });
    this.ul = h("ul");
    root.append(
      h(
        "form",
        {
          onsubmit: (e) => {
            e.preventDefault();
            const text = todos.draft.trim();
            if (!text) return;
            batch(todos, () => {
              todos.items.push({
                id: todos.nextId++,
                text,
                done: false,
              });
              todos.draft = "";
            });
          },
        },
        this.input,
        h("button", { type: "submit" }, "Add")
      ),
      this.ul
    );
  }
  render() {
    if (this.input.value !== todos.draft) this.input.value = todos.draft;
    reconcileList(
      this.ul,
      todos.items,
      (item) => item.id,
      (item, _index, node) => {
        let li = node;
        if (!li) {
          li = h(
            "li",
            { "data-id": String(item.id) },
            h("input", { type: "checkbox", "data-toggle": "" }),
            h("input", { "data-edit": "" }),
            h("button", { type: "button", "data-up": "" }, "Up"),
            h("button", { type: "button", "data-del": "" }, "Delete")
          );
          li.querySelector("[data-toggle]").onchange = () => {
            item.done = !item.done;
          };
          li.querySelector("[data-edit]").oninput = (e) => {
            item.text = e.target.value;
          };
          li.querySelector("[data-up]").onclick = () => {
            const i = todos.items.indexOf(item);
            if (i > 0) {
              const next = todos.items.slice();
              [next[i - 1], next[i]] = [next[i], next[i - 1]];
              todos.items = next;
            }
          };
          li.querySelector("[data-del]").onclick = () => {
            todos.items = todos.items.filter((row) => row.id !== item.id);
          };
        }
        const box = li.querySelector("[data-toggle]");
        const edit = li.querySelector("[data-edit]");
        box.checked = item.done;
        if (edit.value !== item.text) edit.value = item.text;
        li.dataset.id = String(item.id);
        li.classList.toggle("done", item.done);
        return li;
      }
    );
  }
}
TodoList.define("x-todo-list");
```

</details>

<details>
<summary>Même liste avec <code>jods/element</code> brut</summary>

```js
reconcileList(this.ul, todos.items, (item) => item.id, (item, _index, node) => {
  const li = node ?? document.createElement("li");
  li.dataset.id = String(item.id);
  if (li.textContent !== item.text) li.textContent = item.text;
  li.classList.toggle("done", item.done);
  return li;
});
```

</details>

### Quand utiliser quoi {#when-to-use-which}

Tailles gzip depuis [Taille du bundle](https://jods.run/fr/bundle-size.md). Les entrées optionnelles inutilisées restent à **0 B**.

| Choix | Gzip | Utiliser quand |
| --- | --- | --- |
| `jods/html` | **4.82 kB** avec `jods/element`, **3.04 kB** standalone | Défaut recommandé - HTML familier style Lit |
| `jods/h` | **2.23 kB** avec `jods/element`, **401 B** standalone | Remplacement plus petit pour bundles minimaux / agents de code |
| `jods/element` brut | **1.99 kB** | Liaisons DOM manuelles, sans aide de markup |
| `jods/list` | **+554 B** | Lignes avec clé qui conservent le focus et l'identité DOM |
| Shadow DOM / `static props` | (dans `jods/element`) | Encapsulation et props parent-enfant |
| `HTMLElement` brut | **0 B** | Zéro dépendance à `jods/element` |
| Déjà sur Lit | **0 B** en plus | Appelez `store.subscribe(() => this.requestUpdate())` et ignorez `JodsElement` |

**Mélanger les aides par rôle.** Par défaut, utilisez `jods/html` pour l'UI de l'app. Descendez vers `jods/h` pour les chemins retenus ou chauds, ou lorsque le budget gzip est serré. Vous pouvez mélanger les deux dans une app ; les aides inutilisées restent hors du bundle.

## Styles et shadow {#styling}

`jods/element` reste sans runtime de styles (**0 B**). Choisissez un chemin selon le scénario.

### Apps (recommandation par défaut)

Restez en **Light DOM** (le défaut). Importez des fichiers `.css` standards (propriétés CSS personnalisées, `[data-theme]`, `@scope` natif, CSS Modules) ou utilisez Tailwind CSS. Uniquement au build : **0 B** de runtime JS de styles.

Vite extrait, minifie et hashe automatiquement un fichier `.css` séparé et mis en cache. Les feuilles de style globales, les thèmes, les polices web et les utilitaires Tailwind fonctionnent d'emblée, sans friction Shadow DOM.

Note Tailwind CSS v4 : les règles `@property` ne s'enregistrent qu'à la portée du document (pas à l'intérieur du Shadow DOM), donc les classes utilitaires qui s'y appuient fonctionnent proprement en Light DOM sans contournements supplémentaires. De plus, `CSSStyleSheet.replaceSync()` ignore les règles `@import`, donc gardez les imports dans une feuille de style normale (ou en Light DOM) plutôt que de passer du CSS importé via `replaceSync`.

```js
// main.js (app entry)
import "./styles.css";
import "./components/x-counter.js";
```

```css
/* styles.css */
:root,
[data-theme="light"] {
  --ink: #1a1a1a;
  --surface: #f7f7f5;
}

[data-theme="dark"] {
  --ink: #f5f5f5;
  --surface: #121212;
}

@scope (x-counter) {
  :scope {
    color: var(--ink);
    background: var(--surface);
  }
}
```

```js
// x-counter.js
import { html } from "jods/html";
import { JodsElement } from "jods/element";
import { counter } from "./stores";

class XCounter extends JodsElement {
  render() {
    return html`
      <button @click=${() => counter.count--}>-</button>
      <b>${counter.count}</b>
      <button @click=${() => counter.count++}>+</button>
    `;
  }
}
XCounter.define("x-counter");
```

### Widgets Shadow DOM {#3-jodselement--shadow}

Utilisez le **Shadow DOM** (`static shadow = true`) lorsque vous avez besoin d'une encapsulation sans collision pour des widgets embarquables ou portables. Les styles scopés restent à l'intérieur. Préférez de vrais fichiers `.css` aux chaînes `<style>` en ligne.

`true` signifie `{ mode: "open" }`. Passez un `ShadowRootInit` complet pour le mode fermé. Un `shadowRoot` existant (shadow DOM déclaratif) est réutilisé.

```js
// x-counter.js
import { JodsElement } from "jods/element";
import { counter } from "./stores";
import styles from "./counter.css?inline";

const sheet = new CSSStyleSheet();
sheet.replaceSync(styles);

class XCounter extends JodsElement {
  static shadow = true;
  build(root) {
    root.adoptedStyleSheets = [sheet];
    const dec = document.createElement("button");
    const inc = document.createElement("button");
    dec.textContent = "-";
    inc.textContent = "+";
    dec.onclick = () => counter.count--;
    inc.onclick = () => counter.count++;
    this.b = document.createElement("b");
    root.append(dec, this.b, inc);
  }
  render() {
    this.b.textContent = counter.count;
  }
}
XCounter.define("x-counter");
```

#### Vite `?inline` + `adoptedStyleSheets`

Importez un vrai fichier `.css` avec `?inline`, créez un `CSSStyleSheet` au niveau du module, et adoptez-le une fois dans `build(root)` (ou `onconnect()`). Cela conserve les outils d'édition CSS et la minification CSS, et la feuille s'analyse une fois par module pour toutes les instances via `adoptedStyleSheets`. Vite intègre tout de même la chaîne minifiée dans le chunk JS, donc pour un fichier `.css` mis en cache séparément utilisez plutôt `?url` + `<link rel="stylesheet">`.

```js
// x-widget.js
import { html } from "jods/html";
import { JodsElement } from "jods/element";
import styles from "./widget.css?inline";

const sheet = new CSSStyleSheet();
sheet.replaceSync(styles);

class XWidget extends JodsElement {
  static shadow = true;
  build(root) {
    root.adoptedStyleSheets = [sheet];
  }
  render() {
    return html`<p part="label">Hello</p>`;
  }
}
XWidget.define("x-widget");
```

```css
/* widget.css */
:host {
  display: block;
  color: var(--widget-ink, #1a1a1a);
}

p {
  margin: 0;
  font: 600 1rem system-ui;
}
```

#### Vite `?url` + `<link rel="stylesheet">`

Importez l'URL d'asset hachée et rendez un `<link>` dans le shadow root. La feuille de style reste un fichier `.css` séparé, indépendamment mise en cache.

```js
// x-widget.js
import { html } from "jods/html";
import { JodsElement } from "jods/element";
import stylesUrl from "./widget.css?url";

class XWidget extends JodsElement {
  static shadow = true;
  render() {
    return html`
      <link rel="stylesheet" href=${stylesUrl} />
      <p part="label">Hello</p>
    `;
  }
}
XWidget.define("x-widget");
```

Pour un thème intentionnel à travers une frontière shadow, utilisez des propriétés CSS personnalisées (`--var` sur l'hôte ou un ancêtre) et `::part()` pour des surfaces internes sélectionnées. Voir [Ce qui est encapsulé](#what-gets-encapsulated).

### Ce qui est encapsulé {#what-gets-encapsulated}

| | Light DOM | Shadow DOM |
| --- | --- | --- |
| Le CSS de la page entre | oui | non (sauf `::part` / `::slotted`) |
| Vos styles fuient vers l'extérieur | oui | non |
| `document.querySelector` trouve les enfants | oui | non |
| Enfants / slots existants | facile | utilisez `<slot>` |
| Retargeting de `target` d'événement | non | oui. Écoutez sur les nœuds dans `root`, pas sur l'hôte |

`JodsElement` encapsule uniquement le **cycle de vie**, pas l'état, pas les styles. Un `const counter = store(...)` au niveau du module est partagé par chaque instance. Pour un état par instance :

```js
class XCounter extends JodsElement {
  state = store({ count: 0 }); // one store per element
  render() {
    this.root.textContent = String(this.state.count);
  }
}
```

### Ce qu'il faut éviter (et pourquoi)

- **Chaînes template `CSSStyleSheet.replaceSync` en ligne dans des fichiers JS/TS.** Toute édition JS invalide le cache CSS parce que les styles vivent dans le chunk JS. Vous passez aussi à côté de la minification CSS standard et des outils d'édition / lint, et la syntaxe est lourde à maintenir. Préférez un vrai fichier `.css` mis en cache séparément via Vite `?url` + `<link rel="stylesheet">` (Shadow DOM) ou une importation CSS standard en Light DOM.
- **Runtimes de styles CSS-in-JS.** Hors périmètre pour jods. `jods/element` reste fin et orienté standards avec **0 B** de runtime de styles.

## Référence {#reference}

Détails du cycle de vie, notes multi-stores, recettes et échappatoires.

### Cycle de vie

```
first connect:  build(root) → onconnect → subscribe → render (sync)
store change:   schedule → render (one microtask)
disconnect:     unsubscribe → ondisconnect → abort this.signal
reconnect:      onconnect → subscribe → render (sync)   // build skipped
```

### Plusieurs stores {#several-stores}

```js
import { JodsElement } from "jods/element";
import { counter, todos } from "./stores";

class Summary extends JodsElement {
  render() {
    this.textContent = `${counter.count} / ${todos.left}`;
  }
}
```

`render()` suit automatiquement chaque store jods qu'il lit. Chaque store suit les
dépendances fines de ce rendu (et des rendus suivants), donc les clés non lues ne
repeignent pas. Un changement d'une clé lue sur l'un ou l'autre store planifie un seul re-rendu.

Les `store` / `stores` explicites restent pris en charge :

```js
import { JodsElement } from "jods/element";
import { counter, todos } from "./stores";

class Summary extends JodsElement {
  stores = [counter, todos];
  render() {
    this.textContent = `${counter.count} / ${todos.left}`;
  }
}
```

Utilisez des déclarations explicites pour les stores `subscribe()` personnalisés, ou lorsqu'un store doit
repeindre même si un `render()` donné ne le lit pas.

:::note ⚠️ Mises en garde du suivi automatique

- Appeler `json(store)` ou `getState()` dans `render()` ne s'abonne pas automatiquement sur les stores non déclarés. Déclarez `store` ou `stores` lorsque vous avez besoin d'un abonnement au store entier.
- Si `render()` lève avant toute lecture de store, l'élément ne s'est pas encore abonné et ne se rétablira pas automatiquement sur les écritures de store ultérieures tant que vous n'appelez pas `update()` ou qu'un attribut observé ne change.
- Une lecture-modification-écriture dans `render()` (telle que `telemetry.renders += 1`) lit la clé et abonne l'élément à sa propre écriture, donc gardez les écritures dans les gestionnaires d'événements ou des compteurs locaux.
- `update()` et les attributs observés pendant le rendu de connexion ne planifient pas un autre rendu. Une écriture de store jods pendant le premier rendu de connexion ne repeint pas non plus (l'affichage peut rester en retard sur ce store). Préférez écrire depuis les gestionnaires d'événements. Un store personnalisé qui notifie pendant `subscribe()` et est écrit pendant le premier rendu de connexion suit pour que l'affichage corresponde. Une reconnexion ou un rendu ultérieur qui écrit un store qu'il lit suit une fois. Le plafond de 8 tours arrête toujours un `render()` ultérieur qui continue d'appeler `update()`.

:::

### Ligne de liste idiomatique `jods/h` {#reference-jodsh-list}

Forme courte et scannable de `jods/h` + `reconcileList` (le TodoList complet est sous [Listes et inputs](#lists-and-inputs)) :

```js
reconcileList(
  this.ul,
  todos.items,
  (item) => item.id,
  (item, _index, node) => {
    const li =
      node ??
      h(
        "li",
        null,
        h("input", {
          type: "checkbox",
          onchange: () => {
            item.done = !item.done;
          },
        }),
        h("span")
      );
    li.querySelector("span").textContent = item.text;
    li.querySelector("input").checked = item.done;
    return li;
  }
);
```

### Recettes

Celles-ci restent dans votre composant, pas dans `jods/element`.

#### Planification `requestAnimationFrame`

Le regroupement en microtâche est le défaut. Préférez rAF lorsque vous voulez vous aligner sur le paint (par ex. UI liée au scroll).
`update()` est le point de surcharge pris en charge ; les champs ci-dessous sont des détails d'implémentation de `JodsElement`
et peuvent changer. Préférez copier cette recette avec soin, ou ouvrir une issue si vous avez besoin d'un hook de planification public.
Un `update()` surchargé doit appeler `this._paint()` (pas `this.render()`) pour que les lectures conditionnelles dans `render()` soient re-suivies :

```js
// in a subclass: replace update's microtask with rAF
update() {
  if (this._queued || !this._subs) return;
  this._queued = true;
  requestAnimationFrame(() => {
    if (!this._queued) return;
    this._queued = false;
    if (this._subs) this._paint();
  });
}
```

#### Nettoyage `AbortSignal`

`this.signal` est un `AbortSignal` limité à la connexion. `JodsElement` crée le controller paresseusement à la première lecture tant que l'élément est connecté, l'interrompt à la déconnexion, juste après `ondisconnect()`, et renvoie un signal neuf à la reconnexion. Passez-le à `addEventListener`, `fetch`, `scheduler.postTask` ou `signal.addEventListener("abort", cleanup)`.

```js
onconnect() {
  const { signal } = this;
  window.addEventListener("resize", () => this.update(), { signal });
  fetch("/api", { signal });
}
```

Lisez `this.signal` dans `onconnect()` ou un gestionnaire d'événement. Une lecture avant la connexion, dans `build()`, ou après la déconnexion renvoie un signal déjà interrompu et journalise un avertissement de développement (retiré des builds de production). Une clé `signal` dans `static props` le remplace, mais TypeScript ne permet plus à une sous-classe de déclarer un membre de ce nom. Affecter `this.signal = ...` lève une erreur, car il est en lecture seule. Gardez chaque classe `JodsElement` dans son propre fichier.

#### `adoptedStyleSheets`

Préférez un vrai fichier `.css` (Vite `?inline`) aux chaînes template en ligne. Guide complet : [Styles](#styling).

```js
// x-counter.js
import { JodsElement } from "jods/element";
import styles from "./counter.css?inline";

const sheet = new CSSStyleSheet();
sheet.replaceSync(styles);

class XCounter extends JodsElement {
  static shadow = true;
  build(root) {
    root.adoptedStyleSheets = [sheet];
    // ...
  }
}
XCounter.define("x-counter");
```

#### `ElementInternals` (associé à un formulaire)

```js
import { JodsElement } from "jods/element";
import { counter } from "./stores";

class XScore extends JodsElement {
  static formAssociated = true;
  build() {
    this.internals = this.attachInternals();
  }
  render() {
    this.internals.setFormValue(String(counter.count));
  }
}
```

#### Props via getters / setters

Préférez `static props` pour le cas courant. Utilisez des accesseurs manuels lorsque vous avez besoin d'une coercion personnalisée ou d'une réflexion d'attributs.

`attributeChangedCallback` appelle déjà `update()`. Miroitez les attributs avec des setters :

```js
class XLabel extends JodsElement {
  static observedAttributes = ["caption"];
  get caption() {
    return this.getAttribute("caption") || "";
  }
  set caption(v) {
    this.setAttribute("caption", v); // → attributeChangedCallback → update()
  }
  render() {
    this.textContent = this.caption;
  }
}
```

Pour les props hors attributs, appelez `this.update()` depuis le setter vous-même.

#### Shadow DOM déclaratif (DSD)

Si l'hôte a déjà un `shadowRoot` (depuis SSR / `<template shadowrootmode="open">`), `JodsElement` le réutilise et n'appelle pas `attachShadow` à nouveau. Placez le markup dans ce template. `build(root)` s'exécute tout de même une fois pour câbler les écouteurs et mettre en cache les nœuds.

Définissez `static shadow = true` lorsque vous comptez rendre dans ce shadow root. En développement (`process.env.NODE_ENV !== "production"`), si `connectedCallback` trouve un `shadowRoot` ouvert et que `static shadow` n'est pas défini, `jods/element` avertit que `render()` cible le Light DOM tandis que le Shadow DOM déclaratif le masque. Les builds de production retirent l'avertissement (**0 B**).

#### Hydratation static-first {#static-hydrate}

Activez-la avec `static hydrate = true` (par défaut `false`) pour que le navigateur affiche le Light DOM ou le Shadow DOM déclaratif ouvert existant avant que `jods/element` ne valide le `html`. Indépendant de l'environnement et du moteur de rendu : le même indicateur fonctionne avec du HTML statique ou tout serveur, SSG ou edge.

À la première connexion, lorsque la racine de rendu a déjà un `firstElementChild` avant que `build()` ne s'exécute, qu'aucune template `html` n'a encore été validée et que la connexion n'est pas sale, `render()` s'exécute tout de même pour que le suivi automatique enregistre les lectures du store, mais le résultat `html` n'est pas validé. Les coquilles vides ne contenant que des espaces s'affichent toujours immédiatement, même si `build()` ajoute un enfant. Les attributs du parseur et de `innerHTML` ne salissent pas l'hydratation. Les écritures de props avant la connexion, `setAttribute()` programmatique, les mises à jour d'attribut, de prop ou de store dans `onconnect()`, et toute reconnexion valident un DOM frais. Un `onconnect()` limité aux écouteurs conserve l'arbre statique. Le prochain rendu (mutation du `store`, changement de prop ou d'attribut, ou `this.update()`) valide le `html` une fois ; les mises à jour suivantes patchent sur place. Sans `static hydrate = true`, la connexion remplace toujours immédiatement le markup statique.

Light DOM :

```html
<counter-el><b>0</b></counter-el>
```

```js
class CounterEl extends JodsElement {
  static hydrate = true;
  render() {
    return html`<b>${counter.count}</b>`;
  }
}
CounterEl.define("counter-el");
```

Shadow DOM déclaratif ouvert (à combiner avec `static shadow = true`) :

```html
<counter-el>
  <template shadowrootmode="open"><b>0</b></template>
</counter-el>
```

```js
class CounterEl extends JodsElement {
  static shadow = true;
  static hydrate = true;
  render() {
    return html`<b>${counter.count}</b>`;
  }
}
CounterEl.define("counter-el");
```

Points d'attention :

- Les écouteurs délégués sur l'hôte restent valides après le premier commit. Les écouteurs attachés directement aux nœuds enfants statiques sont perdus lorsque ce premier commit remplace ces nœuds.
- Les valeurs saisies dans des champs de formulaire avant l'upgrade ne sont pas copiées dans le premier commit `html`. Lisez l'état live de l'input dans `render()`, ou retardez le premier commit jusqu'après avoir capturé ces valeurs.
- L'hydratation n'omet le premier commit que lors de la connexion initiale. Une reconnexion valide toujours l'état courant.
- Un `onconnect()` limité aux écouteurs conserve le DOM SSR statique. Les écritures au store, aux props ou `setAttribute()` dans `onconnect()` valident un DOM frais.

### Interop Lit

```js
import { LitElement, html } from "lit";

class LitCounter extends LitElement {
  connectedCallback() {
    super.connectedCallback();
    this.stop = counter.subscribe(() => this.requestUpdate());
  }
  disconnectedCallback() {
    this.stop?.();
    super.disconnectedCallback();
  }
  render() {
    return html`<button @click=${() => counter.count++}>${counter.count}</button>`;
  }
}
```

### Toujours à votre charge

- Lisez le store **vivant** dans `render()` (`counter.count`), pas les arguments de snapshot de `subscribe`. Lire un snapshot (ou ne lire aucune clé) ne suit rien, donc vous re-rendez à chaque changement jusqu'à ce qu'un rendu enregistre des dépendances fines.
- Les dépendances sont **re-suivies à chaque notification** (et à chaque paint `JodsElement`). Les clés que vous commencez à lire après qu'une condition bascule plus tard sont suivies à ce passage, et les clés que vous arrêtez de lire ne notifient plus cet abonné.
- Patchez les nœuds dans `render()`, renvoyez `html\`...\``, ou renvoyez un `Node` / `Node[]` depuis `h(...)`. Ne réassignez pas `innerHTML` (perd le focus / l'état des inputs). Préférez les mises à jour de listes avec clé plutôt que d'effacer les enfants. Renvoyer `undefined` conserve un rendu impératif. Renvoyer `null` / `false` vide `this.root`. Renvoyer `Node` / `Node[]` remplace les nœuds de style de `build(root)` ; utilisez `adoptedStyleSheets` ou renvoyez le nœud de style dans le tableau.
- Placez le texte utilisateur dans `textContent`, jamais en HTML.
- En shadow DOM, écoutez sur les nœuds dans `root`, pas sur l'hôte (`event.target` est retargeté).
- Appelez `this.update()` depuis les setters de propriétés personnalisées. Les setters `static props` et les attributs observés le font déjà.

Un `render()` qui lève est capturé et journalisé avec `console.error`. Corrigez le bug. S'il a levé avant toute lecture de store, appelez `update()` (ou changez un attribut observé) pour que l'élément puisse s'abonner et peindre à nouveau. Les cas limites de timing du rendu de connexion sont sous [Mises en garde du suivi automatique](#several-stores).

### `HTMLElement` brut {#1-plain-htmlelement}

Recette minimale (~15 lignes). Vous gérez vous-même la garde de construction et le regroupement. **0 B** depuis `jods/element`.

```js
class XCounter extends HTMLElement {
  connectedCallback() {
    if (!this.built) {
      this.built = true;
      this.innerHTML = `<button id="dec">-</button><b></b><button id="inc">+</button>`;
      this.querySelector("#inc").onclick = () => counter.count++;
      this.querySelector("#dec").onclick = () => counter.count--;
    }
    this.stop = counter.subscribe(() => this.render());
  }
  disconnectedCallback() {
    this.stop?.();
  }
  render() {
    this.querySelector("b").textContent = counter.count;
  }
}
customElements.define("x-counter", XCounter);
```

`subscribe()` rappelle immédiatement, donc le premier rendu est synchrone. Le regroupement (fusionner plusieurs mutations en un rendu) est quelque chose que vous ajouteriez vous-même avec `queueMicrotask`.

## Tester un composant {#testing}

Les tests peuvent tourner dans Node, sans navigateur. `linkedom` et `jsdom` conviennent tous les deux. Définissez trois variables globales avant d'importer le composant :

```js
// counter.test.js, run with: node --test
import { parseHTML } from "linkedom";
import assert from "node:assert/strict";
import { test } from "node:test";

const { document, HTMLElement, customElements } = parseHTML(
  "<html><body></body></html>"
);
Object.assign(globalThis, { document, HTMLElement, customElements });
await import("./my-counter.js"); // after the globals exist

test("the counter counts", async () => {
  const el = document.createElement("my-counter");
  document.body.append(el);
  el.querySelector("button").click();
  await Promise.resolve(); // renders are batched into the next microtask
  assert.equal(el.textContent.trim(), "1");
});
```

Utilisez un vrai navigateur pour le focus, la mise en page et les animations. `linkedom` ne les a pas.

## Voir aussi

- [Styles](#styling) : apps Light DOM, widgets Shadow DOM, Vite `?inline` / `?url`
- [Intégrations de frameworks](https://jods.run/fr/guides/framework-integrations.md) : React, Preact, Remix
- [Réactivité fine](https://jods.run/fr/fine-grained-reactivity.md) : ce que `subscribe` suit
- [Mises à jour par lots](https://jods.run/fr/batch.md) : `batch(store, fn)` depuis `jods/batch`
- [Comparaison](https://jods.run/fr/comparison.md)
