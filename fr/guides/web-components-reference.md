# Référence des Web Components

> Règles, détails et cas limites de jods/element, jods/html et jods/h

Les détails. Vous débutez ? Commencez par [Créer des Web Components](https://jods.run/fr/guides/web-components.md).

## Idiomes partagés {#shared-idioms}

Ils valent pour chaque composant :

- **Fichiers dédiés.** Gardez chaque classe `JodsElement` dans son propre fichier.
- **Ordre de définition.** Préférez `MyEl.define("x-tag")` après le corps de la classe (zéro piège d'ordre). `define("x-tag", MyEl)` fonctionne aussi. Si vous enregistrez dans le corps de la classe, placez `static { this.define("x-tag"); }` **sous** `static props` et `static shadow`. Inverser cet ordre casse les props réactives (et peut ignorer le shadow pour des nœuds DOM déjà dans le document). Dans la version de développement, `jods/element` journalise un avertissement. `MyEl.define(tag)` et `static { this.define(tag); }` renvoient le constructeur de la sous-classe et ne font rien lorsque la balise est déjà enregistrée.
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

Le choix par défaut : du HTML dans un template. Voir [Quand utiliser quoi](https://jods.run/fr/guides/web-components.md#when-to-use-which) pour les tailles.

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
| `` .value=${v} `` / `` .checked=${v} `` | Propriété DOM, appliquée après les enfants (`<select .value=${v}>`). `.value=` définit le champ à chaque rendu. Tant que le champ a le focus, le texte qui donne le même nombre (`1.`, `1.0`) reste, et aussi une saisie inachevée comme `-` quand le store vaut NaN. Un autre nombre, ou toute valeur qui n'est pas un nombre, est écrit comme d'habitude. Annule les modifications utilisateur rejetées au re-rendu tout en conservant le focus, et garde le curseur derrière la même lettre quand le texte change. Un curseur à la fin reste à la fin. Les formes d'attribut (`value=${v}`) laissent les modifications utilisateur intactes. |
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

Plus petit que `jods/html`, et plus de travail à écrire : vous créez les éléments dans `build()` et les modifiez dans `render()`. Voir [Quand utiliser quoi](https://jods.run/fr/guides/web-components.md#when-to-use-which) pour les tailles. Gardez les classes dans leurs propres fichiers ([Idiomes partagés](#shared-idioms)).

```ts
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

`jods/h` crée **uniquement des éléments HTML**. Pour le SVG, utilisez `jods/html` ou `document.createElementNS`. Dans un template, écrivez `href` en SVG, pas l'ancien `xlink:href`. Ne passez pas de chaînes non fiables à `onclick` ou à `.innerHTML`. Placez le texte utilisateur dans les enfants / `textContent`.

## `jods/element` brut {#element}

Le même compteur avec du DOM brut et sans aide de markup. `build(root)` s'exécute **une fois** par instance ; les écouteurs vivent sur les boutons ; mettez en cache le `<b>`. Enregistrement : [Idiomes partagés](#shared-idioms).

```js
// counter-card.js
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

## `static props` {#static-props}

Déclarez les props par instance avec un objet simple de valeurs par défaut. Les types viennent de `typeof` sur chaque défaut. Les clés primitives deviennent des propriétés d'instance réactives et des attributs observés en kebab-case. Les clés objet, `null`, `undefined` et fonction restent en JS uniquement. Utilisez cela pour le passage de props parent-enfant. L'élément lui-même se rend de nouveau quand une prop change. Un autre élément qui la lit, par exemple avec `ancestor()`, non : ce dont les deux ont besoin va dans un store.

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

```ts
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
XItems.define("x-items");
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

Voir [Créer des Web Components](https://jods.run/fr/guides/web-components.md#own-fields-not-reactive) et [Conseils en développement](https://jods.run/fr/api-reference.md#development-hints).

## Cycle de vie

```
first connect:  build(root) → onconnect → render
store change:   render, once, when your code is done
disconnect:     ondisconnect → abort this.signal
reconnect:      onconnect → render   // no build
```

`onrender()` s'exécute juste après chaque rendu, avant que le navigateur n'affiche la page. Elle est ignorée si `render()` lève une erreur, et une erreur dans cette méthode est affichée dans la console. Si elle change ce que `render()` lit, l'élément se rend de nouveau, deux fois de plus au maximum. [Exemple](https://jods.run/fr/guides/web-components.md#after-render).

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

`render()` suit chaque store qu'il lit, et dans chacun seulement les valeurs qu'il a lues. Quand plusieurs changent, il s'exécute une seule fois.

- **`json(store)` dans `render()` lit tout,** donc l'élément se rend après chaque changement de ce store.
- **Ne changez pas dans `render()` ce qu'il lit,** comme dans `telemetry.renders += 1`. Il s'exécute de nouveau pour cela, deux fois de plus au maximum. Changez les stores dans des gestionnaires d'événements.
- **Un `render()` qui écrit une clé du store qu'il a lue, pose un attribut observé, ou appelle `this.update()` peint au plus 3 fois.** En version 6, il peignait une fois. En développement, une clé du store que `render()` écrit affiche `[jods] render() changes "n", which it also reads, each time it runs. It ran twice and then stopped, so it has not seen its last change. Write it only when it has to change.`
- **Un `render()` qui continue de demander à dessiner peint au plus 3 fois.** En version 6, il s'arrêtait après 8 peintures, et la console affichait `[jods/element] render spin cap`. La version 7 n'avertit pas en production. En développement, la console affiche `[jods] render() asks for a new drawing each time it runs: with this.update(), or by setting an attribute of observedAttributes. It ran twice and then stopped.`
- **Il ne suit rien avant d'avoir lu quelque chose.** Si le premier `render()` lève une erreur avant cela, ou s'arrête sur une variable ordinaire, comme dans `if (!ready) return null`, appelez `this.update()` quand il doit s'exécuter de nouveau. Mieux : mettez `ready` dans un store.
- **Un store d'une autre bibliothèque n'est pas suivi.** [Écoutez-le vous-même](https://jods.run/fr/upgrading.md#other-store).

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

Définissez `static shadow = true` lorsque vous comptez rendre dans ce shadow root. Dans la version de développement, si `connectedCallback` trouve un `shadowRoot` ouvert et que `static shadow` n'est pas défini, `jods/element` avertit que `render()` cible le Light DOM tandis que le Shadow DOM déclaratif le masque. Les builds de production retirent l'avertissement.

### HTML venant d'un serveur {#static-hydrate}

**Le HTML est déjà correct et vous n'en changez que des parties ?** Alors modifiez les éléments déjà présents. Ils gardent le focus et leurs écouteurs :

```js
import { store } from "jods";
import { JodsElement } from "jods/element";

const site = store({ page: "/a" });

class NavLinks extends JodsElement {
  render() {
    for (const link of this.querySelectorAll("a")) {
      link.ariaCurrent = link.getAttribute("href") === site.page ? "page" : null;
    }
  }
}
NavLinks.define("nav-links");
```

**Le serveur écrit ce que dessine une template ?** Prenez `html` de `jods/html/hydrate`. Le premier dessin garde les éléments déjà présents : un champ ne perd ni le focus ni ce que quelqu'un a tapé, et le bouton marche tout de suite :

```html
<like-button><button>3 likes</button></like-button>
```

```js
import { store } from "jods";
import { JodsElement } from "jods/element";
import { html } from "jods/html/hydrate";

const post = store({ likes: 3 });

class LikeButton extends JodsElement {
  render() {
    return html`<button @click=${() => post.likes++}>${post.likes} likes</button>`;
  }
}
LikeButton.define("like-button");
```

Avec un shadow root, c'est pareil. Ajoutez `static shadow = true` et laissez le serveur écrire `<template shadowrootmode="open">` autour du contenu.

| Dans le HTML du serveur | |
| --- | --- |
| Espaces, sauts de ligne, commentaires | Ils peuvent être différents. La page reçoit ceux de la template |
| Éléments et textes fixes | Ce doivent être ceux de la template. Sinon, tout est redessiné, et en développement un avertissement le dit |
| Valeurs | Elles peuvent être différentes. La page montre les vôtres |
| Attributs fixes, comme `class="live"` | Personne ne les regarde, donc ceux du serveur restent. L'un d'eux peut être différent dans le navigateur ? Faites-en une valeur : `?disabled=${!ready}` |
| Ce qu'un autre composant dessine en lui-même | Il le reprend lui-même |

**Un champ avec `.value=${form.name}` montre ce que dit le store,** même si quelqu'un a tapé avant l'arrivée de votre script. Mettez-le donc d'abord dans le store. `onconnect()` s'exécute avant le premier dessin :

```js
import { store } from "jods";
import { JodsElement } from "jods/element";
import { html } from "jods/html/hydrate";

const form = store({ name: "" });

class NameField extends JodsElement {
  onconnect() {
    const field = this.querySelector("input"); // du serveur
    if (field) form.name = field.value;
  }
  render() {
    return html`<input .value=${form.name} @input=${(event) => (form.name = event.target.value)}>`;
  }
}
```

**Chargez le script sans `async` :** `<script type="module" src="/app.js"></script>` s'exécute quand tout le HTML est là. Avec `async`, il peut s'exécuter au milieu, et quelque chose se retrouve alors deux fois sur la page.

Sans HTML venant d'un serveur, `jods/html` fait la même chose avec moins de code. Un `Node` que renvoie `render()` remplace ce que le serveur a envoyé.

## Interop Lit {#lit}

```js
import { onUpdate } from "jods";
import { LitElement, html } from "lit";

class LitCounter extends LitElement {
  connectedCallback() {
    super.connectedCallback();
    this.stop = onUpdate(counter, () => this.requestUpdate()); // ne lit rien : s'exécute à chaque changement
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

- Lisez le store dans `render()`, par exemple `counter.count`. Un callback de `onUpdate()` ne reçoit pas d'arguments. S'il ne lit rien, il s'exécute quand quelque chose a changé, aussi dans un store où celui-ci a été mis.
- Ce qui est lu est **noté de nouveau à chaque exécution**. Ce que vous ne lisez qu'après le changement d'une condition est suivi à partir de là, et ce que vous ne lisez plus n'est plus suivi.
- Patchez les nœuds dans `render()`, renvoyez `` html`...` ``, ou renvoyez un `Node` / `Node[]` depuis `h(...)`. Ne réassignez pas `innerHTML` (perd le focus / l'état des inputs). Préférez les mises à jour de listes avec clé plutôt que d'effacer les enfants. Renvoyer `undefined` conserve un rendu impératif. Renvoyer `null` / `false` vide `this.root`. Renvoyer `Node` / `Node[]` remplace les nœuds de style de `build(root)` ; utilisez `adoptedStyleSheets` ou renvoyez le nœud de style dans le tableau.
- Placez le texte utilisateur dans `textContent`, jamais en HTML.
- En shadow DOM, écoutez sur les nœuds dans `root`, pas sur l'hôte (`event.target` est retargeté).
- Appelez `this.update()` depuis les setters de propriétés personnalisées. Les setters `static props` et les attributs observés le font déjà.

Un `render()` qui lève est capturé et journalisé avec `console.error`. Corrigez le bug. S'il a lu quelque chose avant, il s'exécute de nouveau quand cela change. Sinon, appelez `update()`. [Ce qu'il suit](#several-stores)

## `HTMLElement` brut {#html-element}

Recette minimale (~15 lignes). Vous veillez à ne construire qu'une seule fois. Elle n'utilise pas `jods/element`.

```js
import { onUpdate } from "jods";

class XCounter extends HTMLElement {
  connectedCallback() {
    if (!this.built) {
      this.built = true;
      this.innerHTML = `<button id="dec">-</button><b></b><button id="inc">+</button>`;
      this.querySelector("#inc").onclick = () => counter.count++;
      this.querySelector("#dec").onclick = () => counter.count--;
    }
    this.stop = onUpdate(counter, () => this.render());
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

`onUpdate()` exécute son callback tout de suite pour le premier rendu, puis une fois pour tous les changements d'un événement.
