---
title: Référence des Web Components
description: Règles, détails et cas limites de jods/element, jods/html et jods/h
---

# Référence des Web Components

Les détails. Vous débutez ? Commencez par [Créer des Web Components](./web-components).

## Idiomes partagés {#shared-idioms}

Ils valent pour chaque composant :

- **Fichiers dédiés.** Gardez chaque classe `JodsElement` dans son propre fichier.
- **Ordre de définition.** Préférez `MyEl.define("x-tag")` après le corps de la classe (zéro piège d'ordre). `define("x-tag", MyEl)` fonctionne aussi. Si vous enregistrez dans le corps de la classe, placez `static { this.define("x-tag"); }` **sous** `static props` et `static shadow`. Inverser cet ordre casse les props réactives (et peut ignorer le shadow pour des nœuds DOM déjà dans le document). En développement (`process.env.NODE_ENV !== "production"`), `jods/element` journalise un avertissement. `MyEl.define(tag)` et `static { this.define(tag); }` renvoient le constructeur de la sous-classe et ne font rien lorsque la balise est déjà enregistrée.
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
  () => todos.items.filter(item => !item.done).length
);
```

## `jods/html` {#html}

Le choix par défaut : du HTML dans un template. Voir [Quand utiliser quoi](./web-components#when-to-use-which) pour les tailles.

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
| `` html`<p>${v}</p>` `` | Texte / enfant. Chaînes, nombres, `Node`, résultats `html` imbriqués, tableaux imbriqués. Ignore `null` / `undefined` / `false` / `true`, mais affiche `0`. |
| `` attr=${v} `` / `` attr="${v}" `` | Attribut à valeur entière. `null` / `undefined` / `false` le retirent ; `true` définit `""`. Un attribut `aria-` écrit `true` et `false` comme `"true"` et `"false"` ; `null` / `undefined` le retirent encore. |
| `` class="card ${active ? "on" : ""}" `` | Attribut partiel / à plusieurs trous. Segments statiques + valeurs converties en chaîne ; `null` / `undefined` / `false` deviennent `""`. Aussi `style="width:${w}%"` et `href="/items/${id}/${slug}"`. |
| `` ?disabled=${cond} `` | Attribut booléen. Une valeur truthy définit `""` ; une valeur falsy le retire. |
| `` .value=${v} `` / `` .checked=${v} `` | Propriété DOM, appliquée après les enfants (`<select .value=${v}>`). `.value=` définit le champ à chaque rendu. Tant qu'un input a le focus et que `.value=` est un nombre, jods garde le texte tapé quand ce texte est encore le même nombre, donc `1.` reste tant que le store vaut `1`. Une valeur qui n'est pas un nombre définit encore le champ. Un champ vide, y compris un `-` seul que le navigateur enregistre comme vide, reste quand le store vaut `NaN`, ou quand le store vaut `0` et que la valeur précédente du store était un nombre. Une autre valeur du store remplace le champ, même s'il a encore le focus. Le blur n'écrit rien. Le rendu suivant, quand le champ n'a plus le focus, montre la valeur du store. Annule les modifications utilisateur rejetées au re-rendu tout en conservant le focus, et garde le curseur derrière la même lettre quand le texte change. Un curseur à la fin reste à la fin. Les formes d'attribut (`value=${v}`) laissent les modifications utilisateur intactes. |
| `` @click=${fn} `` | Écouteur d'événement. Une nouvelle fonction à chaque `render()` ne coûte rien : l'écouteur reste et appelle la nouvelle. `null`, `undefined` ou `false` le retire. Sur un `<form>` sans `action` ni `method`, `@submit` empêche aussi le rechargement de la page ; écrivez `action=""` pour le garder. |

Les tableaux enfants se réconcilient **par position**, sauf si le template de la ligne a un `key`. Mettez `key=${id}` sur le premier élément de la ligne et elle garde ses nœuds DOM lors d'un réordonnancement, d'une insertion ou d'une suppression :

```js
html`<ul>
  ${todos.items.map(item => html`<li key=${item.id}>${item.text}</li>`)}
</ul>`;
```

`key` ne sert qu'à l'identité et n'est jamais écrit dans le DOM. Les clés doivent être uniques dans une même zone d'insertion. En cas de doublons, toutes les lignes s'affichent, mais le texte saisi peut se retrouver dans une autre. La clé doit être une seule valeur : écrivez `` key=${`${a}-${b}`} ``, et non `key="${a}-${b}"`, qui reste un attribut normal.

À partir de la 5.0, un `key` marche aussi sur un élément plus à l'intérieur : avec une nouvelle clé, jods recrée cet élément, donc le texte saisi et son propre état disparaissent. Avant la 5.0, c'est là un attribut normal.

### Mises en garde de `jods/html` {#jodshtml-caveats}

- **Identité du point d'appel.** L'analyse est mise en cache sur l'objet `TemplateStringsArray`. Gardez le template à un seul point d'appel. Voir [Idiomes partagés](#shared-idioms).
- **Listes sans clé.** Les tableaux enfants sans `key` déplacent le contenu par index. Ajoutez `key=${id}` lorsque les lignes doivent garder leur identité lors d'un réordonnancement.
- **Lignes déplacées.** La ligne qui a le focus le garde, avec son curseur : elle reste dans la page et les autres se déplacent autour d'elle. Le moins de lignes possible se déplacent. Dans les navigateurs sans `moveBefore()`, comme Safari, les composants des lignes déplacées se déconnectent puis se reconnectent, et un `<iframe>` est rechargé. Si une liste change d'ordre d'elle-même et que la page défile avec une ligne, mettez `overflow-anchor: none` sur l'élément qui défile.
- **Un rendu dans un rendu.** Si le code d'un composant appelle `render()` sur un conteneur en cours de rendu, cet appel s'exécute quand le rendu en cours est terminé. S'il y en a plusieurs, seul le dernier compte.
- **Méthodes de saisie.** Si `.value` change pendant que quelqu'un compose un mot (japonais, chinois), le navigateur termine ce mot.
- **Le curseur dans `type="email"`.** Quand `.value` change, le curseur va à la fin, car les navigateurs ne disent pas où il se trouve dans ce type de champ.
- **Éléments à texte brut.** Les trous entre les balises de `<textarea>`, `<style>`, `<title>` et `<script>` n'affichent rien. Écrivez `value=${…}` sur un `<textarea>` (avant la 5.0, `.defaultValue=`), et `.textContent=${…}` sur les autres.
- **Contenu de `<template>`.** Les trous à l'intérieur d'un élément `<template>` imbriqué ne sont pas parcourus.
- **Marqueurs de commentaire.** À partir de la 5.0, `jods/html` n'en laisse aucun dans la page. `jods/html/hydrate` retire les marqueurs du HTML serveur au premier parcours et n'en laisse plus ensuite.
- **Navigateur uniquement.** `render` a besoin de `document`.
- **Trusted Types.** Le montage assigne `innerHTML` sur un `<template>`. Une CSP Trusted Types doit autoriser cette assignation (ou une politique capable de produire le markup).
- **Conteneurs vidés.** Si autre chose appelle `container.replaceChildren()` ou définit `innerHTML = ""`, le `render` suivant avec le même template remonte au lieu de mettre à jour des nœuds détachés.

## `jods/h` {#h}

Plus petit que `jods/html`, et plus de travail à écrire : vous créez les éléments dans `build()` et les modifiez dans `render()`. Voir [Quand utiliser quoi](./web-components#when-to-use-which) pour les tailles. Gardez les classes dans leurs propres fichiers ([Idiomes partagés](#shared-idioms)).

```js
// counter-card.ts
import { h } from "jods/h";
import { JodsElement } from "jods/element";
import { counter } from "./stores";

class XCounter extends JodsElement {
  declare b: HTMLElement;

  // S'exécute une seule fois : les boutons gardent donc le focus.
  build(root: HTMLElement | ShadowRoot) {
    this.b = h("b");
    root.append(
      h("button", { onclick: () => counter.count-- }, "-"),
      " ",
      this.b,
      " ",
      h("button", { onclick: () => counter.count++ }, "+")
    );
  }

  render() {
    this.b.textContent = String(counter.count);
  }
}
XCounter.define("x-counter");
```

`JodsElement.render()` peut renvoyer un `Node` ou un `Node[]`. L'élément monte cette valeur dans `this.root` avec `replaceChildren(...)`. `null` / `false` vident les enfants. Renvoyer `undefined` (la valeur par défaut d'un `render()` impératif) laisse le DOM tel que `render()` l'a muté. Renvoyer un nouvel arbre `h(...)` remonte ces nœuds : gardez les `<input>` / `<textarea>` / `<select>` focalisés dans `build(root)` et patchez-les dans `render()`, ou utilisez `jods/html`. Renvoyer `Node` / `Node[]` remplace aussi les nœuds de style ajoutés par `build(root)`. Utilisez `adoptedStyleSheets`, ou renvoyez le nœud de style dans le tableau.

`h(tag, props?, ...children)` :

- Passez `null` pour `props` lorsque vous n'avez que des enfants : `h("div", null, "hi")`.
- Les clés `on*` avec une valeur fonction appellent `addEventListener(name.slice(2), fn)` (`onclick` → `"click"`). Utilisez des noms d'événement en minuscules (`onclick`, pas `onClick`).
- Les clés qui commencent par `"."` définissent une propriété DOM **après** l'ajout des enfants, donc `h("select", { ".value": "b" }, optionA, optionB)` fonctionne.
- Les autres clés sont des attributs HTML : `null` / `undefined` / `false` retirent l'attribut ; `true` définit `""` ; sinon `String(value)`. Une clé `aria-` écrit `true` et `false` comme `"true"` et `"false"` ; `null` / `undefined` le retirent encore. `style` est un attribut chaîne (`style: "color:red"`), pas un objet de style.
- Enfants : `null` / `undefined` / `false` / `true` sont ignorés (ainsi `cond && h(...)` ne rend rien). Les tableaux s'aplatissent à n'importe quelle profondeur. Les `Node` sont ajoutés tels quels. Les autres primitifs deviennent des nœuds texte.

`jods/h` crée **uniquement des éléments HTML**. Pour le SVG, utilisez `jods/html` ou `document.createElementNS`. Ne passez pas de chaînes non fiables à `onclick` ou à `.innerHTML`. Placez le texte utilisateur dans les enfants / `textContent`.

## `jods/element` brut {#element}

Le même compteur avec du DOM brut et sans aide de markup. `build(root)` s'exécute **une fois** par instance ; les écouteurs vivent sur les boutons ; mettez en cache le `<b>`. Enregistrement : [Idiomes partagés](#shared-idioms).

```js
// counter-card.ts
import { JodsElement } from "jods/element";
import { counter } from "./stores";

class XCounter extends JodsElement {
  build(root: HTMLElement | ShadowRoot) {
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

## `static props` {#static-props}

Déclarez les props par instance avec un objet simple de valeurs par défaut. Les types viennent de `typeof` sur chaque défaut. Les clés primitives deviennent des propriétés d'instance réactives et des attributs observés en kebab-case. Les clés objet, `null`, `undefined` et fonction restent en JS uniquement. Utilisez cela pour le passage de props parent-enfant.

```js
// badge-card.ts
import { JodsElement } from "jods/element";
import { html } from "jods/html";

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

  render({ label, maxItems }) {
    return html`${label} (${maxItems})`;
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
badge.onSelect = id => console.log(id);
```

En TypeScript, `render({ label }: typeof XBadge.props)` suffit pour le composant lui-même. Si un autre code définit ses props, comme ci-dessus, ajoutez deux lignes sous la classe. Elles donnent leurs types à `badge.label` et `this.label`, vous n'avez donc pas besoin de champs `declare` :

```ts
export class XBadge extends JodsElement {
  static props = {
    label: "",
    maxItems: 10,
    user: null as { name: string } | null,
    onSelect: (_id: number): void => {},
  };
  render({ label, user }: Props) {
    return html`${label}: ${user?.name}`;
  }
}

type Props = typeof XBadge.props;
export interface XBadge extends Props {}
```

Les valeurs par défaut portent les types : écrivez-les pour les listes, les objets et les fonctions. Avec typescript-eslint, désactivez `no-unsafe-declaration-merging` et `no-empty-object-type` dans les fichiers qui font cela.

À partir de la 4.6, il existe une forme plus courte pour une classe qui étend directement `JodsElement`. Elle ne demande ni lignes sous la classe, ni exception de lint :

```ts
export class XBadge extends JodsElement<typeof XBadge.props> {
  static props = { label: "", maxItems: 10 };
  render({ label }: XBadge) {
    return html`${label}`;
  }
}
```

En JavaScript avec vérification des types (`// @ts-check`), écrivez-le en commentaire au-dessus de la classe : `/** @extends {JodsElement<typeof XBadge.props>} */`.

TypeScript affiche « Base constructor return type 'never' » ? Une prop porte alors le nom d'une propriété du navigateur, mais avec un autre type, comme `hidden: ""`. Avec `title: 5`, il n'y a pas de message, mais `this.title` a le type `never`. Donnez un autre nom à la prop.

Avec les deux formes, `document.querySelector("x-badge")` connaît le type si vous ajoutez la balise à `HTMLElementTagNameMap` :

```ts
declare global {
  interface HTMLElementTagNameMap {
    "x-badge": XBadge;
  }
}
```

Coercion pour les primitifs observés :

| Type du défaut | Comportement de l'attribut |
| --- | --- |
| `string` | Observé. Un attribut manquant conserve le défaut. |
| `number` | Observé. `null`, `""` et `NaN` retombent sur le défaut. `"0"`, `"-5"` et `"3.14"` sont convertis avec `Number`. |
| `boolean` | Présence HTML. Présent signifie `true`, y compris `disabled="false"`. Absent signifie `false`. |

L'attribut de `maxItems` est `max-items`. Écrit `maxItems="20"`, il fonctionne aussi.

Définir `el.maxItems = 20` ou `el.user = next` ignore les no-ops `Object.is` et appelle `update()`. Les attributs ne se reflètent pas par défaut. Les écritures JS restent hors du DOM.

Mise en garde pour un défaut booléen `true` : retirer l'attribut donne `false`, même si le défaut était `true`. C'est le comportement standard de présence HTML.

Les défauts tableau et objet sont partagés par référence entre les instances. `static props` est un sac peu profond de primitifs. Remplacez les tableaux et les objets. Une mutation en place telle que `.push()` n'appelle pas `update()`.

```js
// Avoid: mutates the shared default and skips update()
this.items.push(x);

// Prefer: immutable replace triggers update()
this.items = [...this.items, x];
```

Cela concerne la liste par défaut. Pour une liste qui vient d'un store, c'est différent : modifiez-la directement avec `this.items.push(x)`.

Pour des collections mutables ou un état réactif par instance, préférez `store()` :

```js
// list-card.ts
import { store } from "jods";
import { JodsElement } from "jods/element";
import { html } from "jods/html";

class XList extends JodsElement {
  state = store({ items: [] });
  render({ state }) {
    return html`${state.items.join(",")}`;
  }
}
XList.define("x-list");
```

<details>
<summary>Cas limites et règles</summary>

- Les propriétés propres pré-upgrade (`el.items = [...]` avant `customElements.define()`) sont récupérées à la connexion.
- Une propriété JS définie avant la connexion l'emporte sur le défaut.
- Les attributs HTML initiaux sont lus avant le premier rendu. La connexion peint tout de même une fois.
- En développement, les défauts objet plain et tableau dans `static props` sont profondément gelés, et `jods/element` avertit une fois par défaut mutable. Les objets et tableaux imbriqués sont aussi gelés. Les proxies `store()`, les callbacks et les instances de classe (`Date`, `Map`, `Set`, nœuds DOM, classes personnalisées) restent intacts. Node et les bundlers chargent `dist/element.dev.js` via la condition d'export `development`. La production de `jods/element` reste épurée.
- Une sous-classe sans son propre `static props` hérite de l'objet parent. Une sous-classe qui déclare `static props` le remplace. Étalez l'objet parent pour l'étendre : `static props = { ...Parent.props, extra: "" }`.
- Si la sous-classe définit déjà un getter ou un setter pour une clé, `JodsElement` laisse cet accesseur tranquille.
- Évitez les noms intégrés de `HTMLElement` tels que `id`, `title` et `hidden`.
- Exemple de défauts partagés gelés en développement :

```js
class XItems extends JodsElement {
  static props = { items: [] };
  render({ items }) {
    return html`${items.join(",")}`;
  }
}
const a = new XItems();
const b = new XItems();
a.items.push("x"); // TypeError in development (frozen shared default)
a.items = [...a.items, "x"]; // reactive replace
```

</details>

## Widgets Shadow DOM {#shadow}

Utilisez le **Shadow DOM** (`static shadow = true`) lorsque vous avez besoin d'une encapsulation sans collision pour des widgets embarquables ou portables. Les styles scopés restent à l'intérieur. Préférez de vrais fichiers `.css` aux chaînes `<style>` en ligne.

`static styles` accepte du texte CSS, une `CSSStyleSheet` (par exemple avec `import sheet from "./x.css" with { type: "css" }`) ou une liste : `static styles = [baseStyles, counterStyles]`. Les éléments qui ont le même texte partagent une feuille de styles. `@import` dans le texte ne fonctionne pas : c'est une règle du navigateur. Une sous-classe complète les styles de sa base avec `static styles = [Base.styles ?? "", more]`, même si la base n'en a pas. En TypeScript, écrivez `static styles: any = …` dans la sous-classe. N'écrivez pas `...Base.styles` : cela découpe un texte en lettres. Le navigateur retire ces styles si vous déplacez un élément dans un autre document, comme une iframe.

`true` signifie `{ mode: "open" }`. Passez un `ShadowRootInit` complet pour le mode fermé. Un `shadowRoot` existant (shadow DOM déclaratif) est réutilisé.

```js
// x-counter.js
import { JodsElement } from "jods/element";
import { counter } from "./stores";
import counterStyles from "./counter.css?inline";

class XCounter extends JodsElement {
  static shadow = true;
  static styles = counterStyles;
  build(root: HTMLElement | ShadowRoot) {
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

### Vite `?url` + `<link rel="stylesheet">`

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

## Ce qui est encapsulé {#what-gets-encapsulated}

| | Light DOM | Shadow DOM |
| --- | --- | --- |
| Le CSS de la page entre | oui | non (sauf `::part` / `::slotted`) |
| Vos styles fuient vers l'extérieur | oui | non |
| `document.querySelector` trouve les enfants | oui | non |
| Enfants / slots existants | facile | utilisez `<slot>` |
| Retargeting de `target` d'événement | non | oui. Écoutez sur les nœuds dans `root`, ou lisez `event.composedPath()[0]` |

`JodsElement` encapsule uniquement le **cycle de vie**, pas l'état, pas les styles. Un `const counter = store(...)` au niveau du module est partagé par chaque instance. Pour un état par instance, faites du store un champ de la classe dans son propre fichier :

```js
// x-counter.js
import { store } from "jods";
import { JodsElement } from "jods/element";
import { html } from "jods/html";

class XCounter extends JodsElement {
  state = store({ count: 0 }); // one store per element
  render({ state }) {
    return html`${state.count}`;
  }
}
XCounter.define("x-counter");
```

Les champs de classe ordinaires tels que `open = false` ne sont pas réactifs. Mettez la valeur dans un store avec `state = store({ open: false })`. Ou appelez `this.update()` après chaque modification d'un champ ordinaire. Pour les minuteries, les nœuds en cache et toute comptabilité qui ne doit pas re-render, utilisez `_field` ou `#field`. `jods/element` avertit de ce cas uniquement dans les builds de développement. L'avertissement n'apparaît que si `render()` a lu un champ de classe propre à un `JodsElement`, que vous avez ensuite affecté une valeur à ce champ et qu'aucun nouveau rendu n'a eu lieu. Il apparaît une fois par classe et par champ. Les modifications sur place ne déclenchent aucun avertissement. C'est le cas de `this.items.push(x)` et de `this.draft.text = "hi"`. Les builds de production retirent cet avertissement, donc il ajoute 0 B. Exemple pour `XToggle.open` sur `<x-toggle>` :

```text
[jods/element] <x-toggle> XToggle.open changed and nothing re-rendered. Own fields are not reactive, and neither are in-place changes to an array or object. This warning only detects assignments to the field itself. Use state = store({ open: ... }) and this.state.open. For bookkeeping, use _open or #open.
```

Voir [Créer des Web Components](./web-components#own-fields-not-reactive) et [Conseils en développement](../api-reference#development-hints).

## Cycle de vie

```
first connect:  build(root) → onconnect → subscribe → render (sync)
store change:   schedule → render (one microtask)
disconnect:     unsubscribe → ondisconnect → abort this.signal
reconnect:      onconnect → subscribe → render (sync)   // build skipped
```

À partir de la 4.6, `onrender()` s'exécute juste après chaque rendu, avant que le navigateur n'affiche la page. Elle est ignorée si `render()` lève une erreur, une erreur dans cette méthode est affichée dans la console, et une boucle d'écritures dans le store s'arrête après 8 rendus. [Exemple](./web-components#after-render).

## Plusieurs stores {#several-stores}

```js
import { JodsElement } from "jods/element";
import { html } from "jods/html";
import { counter, todos } from "./stores";

class Summary extends JodsElement {
  render() {
    return html`${counter.count} / ${todos.left}`;
  }
}
Summary.define("x-summary");
```

`render()` suit automatiquement chaque store jods qu'il lit. Chaque store suit les
dépendances fines de ce rendu (et des rendus suivants), donc les clés non lues ne
repeignent pas. Un changement d'une clé lue sur l'un ou l'autre store planifie un seul re-rendu.

Un champ `stores = [counter, todos]` fonctionne toujours. Utilisez-le pour les stores `subscribe()` personnalisés, ou lorsqu'un store doit
repeindre même si un `render()` donné ne le lit pas.

:::note ⚠️ Mises en garde du suivi automatique

- `json(store)` et `store.getState()` dans `render()` lisent tout le store, donc l'élément se rend après chaque changement. Avant la 5.0, ils ne sont pas suivis : déclarez-y `store` ou `stores`.
- Si `render()` lève avant toute lecture de store, l'élément ne s'est pas encore abonné et ne se rétablira pas automatiquement sur les écritures de store ultérieures tant que vous n'appelez pas `update()` ou qu'un attribut observé ne change.
- Une lecture-modification-écriture dans `render()` (telle que `telemetry.renders += 1`) lit la clé et abonne l'élément à sa propre écriture, donc gardez les écritures dans les gestionnaires d'événements ou des compteurs locaux.
- `update()` et les attributs observés pendant le rendu de connexion ne planifient pas un autre rendu. Une écriture de store jods pendant le premier rendu de connexion ne repeint pas non plus (l'affichage peut rester en retard sur ce store). Préférez écrire depuis les gestionnaires d'événements. Un store personnalisé qui notifie pendant `subscribe()` et est écrit pendant le premier rendu de connexion suit pour que l'affichage corresponde. Une reconnexion ou un rendu ultérieur qui écrit un store qu'il lit suit une fois. Le plafond de 8 tours arrête toujours un `render()` ultérieur qui continue d'appeler `update()`.

:::

## Recettes

Celles-ci restent dans votre composant, pas dans `jods/element`.

### Planification `requestAnimationFrame`

Par défaut, les rendus sont regroupés dans une microtâche. Redéfinissez `update()` pour attendre la prochaine image, par exemple pour une interface liée au défilement. C'est une méthode publique, et l'appel à `super.update()` conserve le suivi et le nettoyage :

```js
// in a subclass
update() {
  this.frame ||= requestAnimationFrame(() => {
    this.frame = 0;
    super.update();
  });
}
```

### Nettoyage `AbortSignal`

`this.signal` est un `AbortSignal` limité à la connexion. `JodsElement` crée le controller paresseusement à la première lecture tant que l'élément est connecté, l'interrompt à la déconnexion, juste après `ondisconnect()`, et renvoie un signal neuf à la reconnexion. Passez-le à `addEventListener`, `fetch`, `scheduler.postTask` ou `signal.addEventListener("abort", cleanup)`.

```js
onconnect() {
  const { signal } = this;
  window.addEventListener("resize", () => this.update(), { signal });
  fetch("/api", { signal });
}
```

Lisez `this.signal` dans `onconnect()` ou un gestionnaire d'événement. Une lecture avant la connexion, dans `build()`, ou après la déconnexion renvoie un signal déjà interrompu et journalise un avertissement de développement (retiré des builds de production). Une clé `signal` dans `static props` le remplace, mais TypeScript ne permet plus à une sous-classe de déclarer un membre de ce nom. Affecter `this.signal = ...` lève une erreur, car il est en lecture seule. Gardez chaque classe `JodsElement` dans son propre fichier.

### `ElementInternals` (associé à un formulaire)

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

### Props via getters / setters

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

### Shadow DOM déclaratif (DSD)

Si l'hôte a déjà un `shadowRoot` (depuis SSR / `<template shadowrootmode="open">`), `JodsElement` le réutilise et n'appelle pas `attachShadow` à nouveau. Placez le markup dans ce template. `build(root)` s'exécute tout de même une fois pour câbler les écouteurs et mettre en cache les nœuds.

Définissez `static shadow = true` lorsque vous comptez rendre dans ce shadow root. En développement (`process.env.NODE_ENV !== "production"`), si `connectedCallback` trouve un `shadowRoot` ouvert et que `static shadow` n'est pas défini, `jods/element` avertit que `render()` cible le Light DOM tandis que le Shadow DOM déclaratif le masque. Les builds de production retirent l'avertissement.

### HTML venant d'un serveur {#static-hydrate}

**Le HTML est déjà correct et vous n'en changez que des parties ? Alors cette option est inutile.** Modifiez les éléments déjà présents. Ils gardent le focus et leurs écouteurs :

```js
class NavLinks extends JodsElement {
  render() {
    for (const link of this.querySelectorAll("a")) {
      link.ariaCurrent = link.getAttribute("href") === site.page ? "page" : null;
    }
  }
}
NavLinks.define("nav-links");
```

`static hydrate = true` sert à l'autre cas : `render()` renvoie une template `html` de `jods/html/hydrate` et le serveur a déjà écrit un markup correspondant. À la première connexion, jods adopte ces nœuds sur place, attache les gestionnaires `@event` et écrit les valeurs courantes dans les trous existants. Les mises à jour suivantes patchent les mêmes nœuds, donc le focus d'un bouton ou d'un champ reste. Importez `html` depuis `jods/html` quand l'app n'hydrate pas : cette entrée reste le défaut le plus petit.

Si le HTML du serveur ne correspond pas à la structure de la template, jods le remplace par un rendu neuf pour que les contrôles marchent encore. En développement, un avertissement dit que le HTML ne correspondait pas. Les éléments et les textes fixes sont comparés. Les espaces et les commentaires peuvent être différents : la page reçoit ceux de la template. Ce qu'un autre composant a dessiné en lui-même n'est pas comparé non plus. Les attributs fixes ne sont pas comparés. L'un d'eux peut être différent dans le navigateur ? Alors faites-en une valeur, comme `?disabled=${!ready}`.

Un `render()` qui renvoie un `Node` garde encore le HTML du serveur jusqu'au premier changement, car il n'y a pas de template à adopter.

Avec cette option, `onrender()` (à partir de la 4.6) s'exécute la première fois avant `onconnect()`. Après une adoption réussie, il voit le HTML hydraté.

**Les règles exactes.** À la première connexion, lorsque la racine de rendu a déjà un `firstElementChild` avant que `build()` ne s'exécute et que la connexion n'est pas sale, `render()` s'exécute pour que le suivi automatique enregistre les lectures du store. S'il renvoie un résultat `html`, jods essaie d'adopter les nœuds existants. Les coquilles vides ne contenant que des espaces s'affichent toujours immédiatement, même si `build()` ajoute un enfant. Les attributs du parseur et de `innerHTML` ne salissent pas l'hydratation. Les écritures de props avant la connexion, `setAttribute()` programmatique et toute reconnexion sautent l'adoption et valident un DOM frais. Un `onconnect()` limité aux écouteurs conserve l'arbre adopté. Les écritures de store, de prop ou `setAttribute()` dans `onconnect()` mettent à jour l'arbre adopté sur place. Sans `static hydrate = true`, la connexion remplace toujours immédiatement le markup statique.

Light DOM :

```html
<counter-el><b>0</b></counter-el>
```

```js
import { html } from "jods/html/hydrate";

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
import { html } from "jods/html/hydrate";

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

- L'adoption compare les noms de balise et les positions des trous. Des éléments en trop ou manquants comptent comme un écart et passent à un rendu neuf.
- Les attributs statiques de la template, comme `class="live"`, ne sont pas réécrits à l'adoption. Le HTML du serveur doit déjà utiliser les mêmes attributs statiques.
- Les valeurs saisies dans des champs de formulaire avant l'upgrade peuvent être écrasées quand l'hydratation écrit `.value` depuis le store. Gardez la saisie dans le store, ou lisez le champ vivant dans `render()`.
- L'adoption ne s'exécute qu'à la première connexion. Une reconnexion valide l'état courant. Si les nœuds adoptés sont encore dans la racine, ce commit les patche sur place.
- Un `onconnect()` limité aux écouteurs conserve le DOM SSR adopté.

## Interop Lit {#lit}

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

## Toujours à votre charge

- Lisez le store dans `render()`, par exemple `counter.count`. `subscribe()` ne passe pas d'arguments (à partir de la 5.0). Une fonction qui ne lit rien s'exécute après chaque changement.
- Les dépendances sont **re-suivies à chaque notification** (et à chaque paint `JodsElement`). Les clés que vous commencez à lire après qu'une condition bascule plus tard sont suivies à ce passage, et les clés que vous arrêtez de lire ne notifient plus cet abonné.
- Patchez les nœuds dans `render()`, renvoyez `html\`...\``, ou renvoyez un `Node` / `Node[]` depuis `h(...)`. Ne réassignez pas `innerHTML` (perd le focus / l'état des inputs). Préférez les mises à jour de listes avec clé plutôt que d'effacer les enfants. Renvoyer `undefined` conserve un rendu impératif. Renvoyer `null` / `false` vide `this.root`. Renvoyer `Node` / `Node[]` remplace les nœuds de style de `build(root)` ; utilisez `adoptedStyleSheets` ou renvoyez le nœud de style dans le tableau.
- Placez le texte utilisateur dans `textContent`, jamais en HTML.
- En shadow DOM, écoutez sur les nœuds dans `root`, pas sur l'hôte (`event.target` est retargeté).
- Appelez `this.update()` depuis les setters de propriétés personnalisées. Les setters `static props` et les attributs observés le font déjà.

Un `render()` qui lève est capturé et journalisé avec `console.error`. Corrigez le bug. S'il a levé avant toute lecture de store, appelez `update()` (ou changez un attribut observé) pour que l'élément puisse s'abonner et peindre à nouveau. Les cas limites de timing du rendu de connexion sont sous [Mises en garde du suivi automatique](#several-stores).

## `HTMLElement` brut {#html-element}

Recette minimale (~15 lignes). Vous gérez vous-même la garde de construction et le regroupement. Elle n'utilise pas `jods/element`.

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
