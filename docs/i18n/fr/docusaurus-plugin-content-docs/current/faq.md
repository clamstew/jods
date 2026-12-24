---
title: Questions et réponses
description: Réponses courtes aux questions que se posent les personnes et les agents de code qui créent avec jods
---

# ❓ Questions et réponses

Chaque réponse se comprend seule : lisez seulement celle qu'il vous faut. Il manque quelque chose ? [Demandez ici](https://github.com/clamstew/jods/issues/426).

Dans les exemples, `form`, `todos` et les autres sont des stores créés avec `store({ ... })`. `html` vient de `jods/html`.

## Pourquoi ça ne marche pas ? {#why}

### Pourquoi mon élément n'affiche-t-il rien du tout ? {#nothing-shows}

Le plus souvent, le fichier n'est pas importé, `define()` manque ou son nom n'a pas de tiret, `render()` ne renvoie rien, ou il échoue car les données ne sont pas encore là. Vérifiez les [quatre causes](./guides/web-components#nothing-shows), et regardez la console : en développement, jods y [nomme certaines erreurs](./api-reference#development-hints).

### J'ai ajouté un élément ou changé une valeur, et la page n'a pas changé. Pourquoi ? {#no-update}

Vous avez sans doute changé autre chose que le store :

- **Une copie :** `json(store)`, `[...store.items]` et `store.items.filter(...)` renvoient de nouvelles listes. Changez `store.items` directement.
- **L'objet que vous avez mis dedans :** après `store.items.push(item)`, changez `store.items.at(-1).done`, pas `item.done`.
- **Une liste dans `static props` qui ne vient pas d'un store :** affectez-en une nouvelle, `card.items = [...card.items, x]`. Pour une liste d'un store, utilisez `card.items.push(x)`.
- **Un `Date`, `Map`, `Set` ou une instance de classe :** mettez-en un nouveau.
- **Dans React :** écrivez dans le store, pas dans ce que `useJods()` a renvoyé. [Plus](./guides/framework-integrations#troubleshooting)

### J'ai mis une valeur dans une variable, et elle ne change plus jamais. Pourquoi ? {#variable-never-changes}

Un texte, un nombre ou un booléen dans une variable est une copie. Lisez `app.count` là où il vous le faut, dans `render()` ou `computed()`. [Plus, aussi sur les objets](./fine-grained-reactivity)

### Mon composant ne suit pas le store. Pourquoi ? {#component-does-not-follow}

Un composant suit ce que `render()` lit dans un store. Il ne suit pas une valeur lue hors de `render()`, ni `json(store)` à l'intérieur. Lisez le store directement : `${app.items.length}`. [Plus](./guides/performance-best-practices)

### Mon effet ou mon rendu tourne sans fin. Qu'ai-je fait de travers ? {#runs-forever}

Il écrit une chose qu'il lit aussi, après un `await`. Cette écriture le relance :

```js
onUpdate(page, async () => {
  const id = page.userId; // la seule chose qu'il lit
  page.user = await loadUser(id); // bien : il ne lit pas page.user
});
```

Ne chargez pas de données dans `render()` : chaque réponse relance un rendu, qui charge à nouveau. Chargez dans `onconnect()`, dans un gestionnaire d'événement, ou dans `onUpdate()` comme ci-dessus. Une valeur qui dépend d'autres va dans `computed()`.

### Est-ce que ça marche sur un serveur (SSR) ? J'ai « HTMLElement is not defined ». {#not-defined-on-server}

Les stores, oui ; les composants ont besoin d'un navigateur. Sur un serveur, vous pouvez importer les stores, `jods/html` et `jods/persist/local`, mais pas `jods/element`. Chargez le fichier de vos composants seulement dans le navigateur, par exemple dans un effet : `useEffect(() => { import("./user-card.js"); }, [])`. `window` et `localStorage` n'y existent pas non plus : `jods/persist/local` vérifie pour vous, le `jods/persist` complet non. [Plus](./state-persistence#server-side-rendering-ssr)

### React signale un problème d'hydratation : serveur et navigateur ne correspondent pas. Pourquoi ? {#hydration-warning}

Le premier rendu dans le navigateur doit montrer la même chose que le serveur. Des données enregistrées, une date ou un nombre aléatoire le rendent différent. Pour des données enregistrées dans React, chargez-les après le premier rendu avec `usePersist`, sans ligne `if (isLoading)`. Dans React Router et Remix, remplissez les stores avec `rehydrateClient()` avant `hydrateRoot()`. [Données enregistrées](./state-persistence#server-side-rendering-ssr), [React Router](./react-router/index.md#hydration)

### Mon HTML s'affiche comme du texte, avec les balises visibles. Comment l'afficher en HTML ? {#html-as-text}

Un template affiche toujours le texte comme du texte. Pour du HTML de confiance, utilisez la propriété : `.innerHTML=${article.html}`. Nettoyez d'abord le texte d'autres personnes. [Exemple](./guides/web-components)

### La page affiche « [object Object] » ou le code d'une fonction. Pourquoi ? {#object-object}

- `render()` a renvoyé une liste. Mettez-la dans un template : `` return html`${rows}` ``.
- Vous avez écrit `${user}` au lieu de `${user.name}`.
- Pour `const total = computed(...)`, écrivez `${total()}`. Sur un store, `${cart.total}` est correct.

En développement, la console [nomme la première et la dernière erreur](./api-reference#development-hints).

### `aria-expanded=${false}` n'est pas dans la page. Pourquoi ? {#aria-false}

`false` retire un attribut, et `true` lui donne un texte vide. Un attribut `aria-` a besoin du mot : écrivez `` aria-expanded=${String(menu.open)} ``. [Toutes les sortes de valeurs](./guides/web-components-reference#html)

### Ce que j'ai tapé disparaît, ou un select revient en arrière. Pourquoi ? {#typed-text-gone}

`.value=${...}` remet la valeur du champ à chaque rendu. Deux solutions : écrivez chaque lettre dans le store, avec `` @input=${e => form.name = e.target.value} ``, ou ne donnez que la valeur de départ et lisez le champ à l'envoi. Pour cela, utilisez `value=` sur un input, `.defaultValue=` sur un textarea et `?selected=` sur les options d'un select. [Plus](./guides/web-components#form-fields)

### Mon champ d'édition affiche le texte de l'élément précédent, ou l'enregistre dans le mauvais. Pourquoi ? {#wrong-item}

Le même champ affiche maintenant un autre élément, et il a gardé ce qui a été tapé. Donnez une `key`, dans une liste et aussi quand un même endroit affiche d'abord un élément, puis un autre :

```js
html`<main>${html`<todo-edit key=${todo.id} .todo=${todo}></todo-edit>`}</main>`;
```

Ici, la `key` ne fonctionne que dans son propre `` html`…` `` à l'intérieur de `${…}`, comme ci-dessus. [Plus](./guides/web-components#props-or-state)

### Mon champ perd le focus, ou mes lignes se mélangent. Pourquoi ? {#focus-lost}

Donnez une clé à chaque ligne : `` html`<li key=${item.id}>...</li>` ``. Utilisez un id, pas la position. Gardez aussi chaque template à un seul endroit : deux templates d'apparence identique sont différents, et passer de l'un à l'autre crée de nouveaux éléments. Avec `jods/h`, créez les champs dans `build()`. [Plus](./guides/web-components#lists-and-inputs)

### Un bouton de mon formulaire, comme Supprimer, l'envoie ou recharge la page. Pourquoi ? {#page-reloads}

Tout bouton dans un formulaire l'envoie. Celui qui ne doit pas le faire, comme Supprimer, a besoin de `type="button"`. Pour les autres, mettez `@submit=${save}` sur le formulaire : jods empêche alors le rechargement, sauf si le formulaire a `action` ou `method`.

### Annuler ramène les valeurs de départ vides. Pourquoi ? {#undo-empty}

Le chargement des données enregistrées a compté comme un changement. Appelez d'abord `persist(todos, "todos")`, puis `history(todos)`.

## Commencer {#start}

### Comment l'installer et écrire un premier composant ? {#first-component}

`npm install jods`, puis suivez le [démarrage rapide](./tutorials/quickstart). Il prend 5 à 10 minutes.

### Est-ce que ça marche sans bundler, depuis un CDN ou avec une import map ? {#no-bundler}

Oui. Les fichiers publiés sont des modules normaux du navigateur. Ajoutez une import map avec `jods`, `jods/element` et chaque autre partie utilisée, et écrivez votre code dans un `<script type="module">`. Copiez la [page HTML qui marche](./tutorials/quickstart#no-build-html-note).

### Quels navigateurs et quelle version de Node faut-il ? {#browsers}

Chrome et Edge 93, Firefox 92, Safari 15.4, ou plus récents, et Node 18 ou plus récent. Les import maps et `static styles` demandent des navigateurs plus récents : Safari 16.4, et Firefox 108 ou 101. [Plus](./intro)

### Quelles parties existe-t-il, et laquelle me faut-il ? {#which-part}

Commencez par `store`, et ajoutez `jods/element` avec `jods/html` pour les composants. `jods/persist/local` enregistre, `jods/history` annule. Vous ne téléchargez que ce que vous importez. [Un choix pour chaque tâche](./guides/performance-best-practices)

### Puis-je l'utiliser avec React, Preact, Vue ou Svelte ? {#frameworks}

Oui. React et Preact ont un hook, `useJods(store)`. Dans Vue, Svelte et d'autres, utilisez un composant fait avec jods comme une balise HTML normale, ou `onUpdate()`. [Plus](./guides/framework-integrations)

### Quand ne pas utiliser jods ? {#when-not}

Quand beaucoup de personnes modifient le même texte ou la même liste, utilisez Yjs ou Automerge. Pour un seul petit widget, le navigateur seul est plus léger et plus rapide. De plus, jods est jeune. [Plus](./about)

### Quelle différence avec Lit ? {#lit}

Les templates se ressemblent. Lit est plus petit, et vous apportez votre propre store pour l'état partagé. Dans jods, les composants suivent chaque store qu'ils lisent, et l'annulation, l'enregistrement et la synchronisation sont fournis. Vous pouvez aussi [utiliser les deux ensemble](./guides/web-components-reference#lit). [Plus](./comparison#closest)

### Quelle différence avec Redux, Zustand, MobX, Valtio ou les signals ? {#other-stores}

Dans jods, vous changez un objet simple, comme dans Valtio et MobX, sans actions ni copies. Zustand et Preact Signals sont plus petits, et plus rapides pour les changements simples. [Côte à côte](./comparison)

### Quelle est sa taille, et est-il rapide ? {#size-and-speed}

Voyez [ce que chaque partie ajoute à votre app](./bundle-size#adds) et les [benchmarks](./benchmarks), y compris là où jods perd.

### Comment passer d'une ancienne version à la nouvelle ? {#upgrade}

Suivez [la page de mise à jour](./upgrading). Elle dit quoi changer pour chaque version.

### Comment aider mon agent de code à écrire du jods ? {#agents}

Connectez le [serveur MCP](./tutorials/llm-portal#jods-mcp), ou faites-lui lire `node_modules/jods/USAGE.md`, une page courte. Toute la documentation est dans [llms.txt](https://jods.run/llms.txt).

## Les données dans un store {#state}

### Comment changer des objets et des listes imbriqués ? Faut-il des copies ? {#nested}

Pas de copies. Changez-les directement : `cart.items.push(item)`, `cart.items[0].quantity++`, `delete cart.coupon`. En TypeScript, donnez son type à une liste vide, sinon `push()` est une erreur : `store({ items: [] as Item[] })`. [Plus](./guides/state-update-flow)

### Comment obtenir un total, un nombre d'éléments ou une liste filtrée ? {#derived}

Utilisez `computed()`. La valeur est toujours à jour, et n'est recalculée que si quelque chose qu'elle lit a changé :

```js
cart.total = computed(() =>
  cart.items.reduce((sum, item) => sum + item.price * item.quantity, 0)
);
```

En TypeScript, mettez-la dans l'objet que vous donnez à `store()`, avec le type qu'elle renvoie : `total: computed((): number => ...)`.

### Juste après un changement, mon code ou mon test voit encore l'ancienne page. Quand change-t-elle ? {#when-does-it-render}

Le store change tout de suite, les valeurs `computed()` aussi. La page suit juste après la fin du code en cours, avec un seul rendu pour tous les changements. Pour regarder la page depuis votre code, faites d'abord `await Promise.resolve()`. Si un composant reçoit de nouvelles props d'un autre, attendez un peu plus : `await new Promise(done => setTimeout(done))`. `onUpdate()` est différent : il s'exécute tout de suite, à chaque écriture. [Plus](./guides/state-update-flow)

### Comment exécuter du code quand quelque chose change, et l'arrêter ? {#on-change}

`const stop = onUpdate(app, () => document.title = app.title)`. Il s'exécute une fois maintenant, puis quand une chose qu'il a lue dans `app` a changé. Il ne suit pas les autres stores qu'il lit. Appelez `stop()` pour y mettre fin. Pour envoyer des changements à un serveur, sautez la première exécution, sinon chaque chargement de la page envoie une requête : `app.subscribe(send, { skipInitialCall: true })`. [Plus](./api-reference#onupdate)

### Comment faire compter plusieurs changements comme un seul ? {#batch}

Un composant ne fait de toute façon qu'un rendu. Pour `onUpdate()` et l'annulation, utilisez `batch(board, () => { ... })` de `jods/batch`. Le premier argument est le store. [Plus](./batch)

### Comment tout remettre aux valeurs de départ avec un bouton ? {#reset}

Créez les valeurs de départ dans une fonction, pour en avoir de nouvelles à chaque fois :

```js
const start = () => ({ theme: "light", tags: [] });
const options = store(start());

const reset = () => Object.assign(options, start());
```

Sinon, les mêmes listes et objets seraient partagés, et leurs changements resteraient. Une clé qui ne fait pas partie des valeurs de départ reste telle quelle. Pour une seule étape d'annulation, mettez-le dans `batch()`.

### Après un rechargement, ma date est un texte et ma Map est vide. Que peut contenir un store ? {#dates-and-maps}

Le mieux : du texte, des nombres, des listes et des objets simples. Après un enregistrement, une synchronisation ou une annulation, une date est un texte, et un `Map` ou `Set` est un objet vide. Gardez donc une date en texte ou en nombre. De plus, un changement à l'intérieur d'une date, d'un `Map`, d'un `Set` ou d'une instance de classe ne met pas la page à jour, sauf si vous [en mettez un nouveau](./api-reference#store). [Plus](./state-persistence#what-is-saved)

### Comment obtenir une copie simple, à afficher dans la console ou à envoyer ? {#plain-copy}

`json(cart)` renvoie un objet normal, avec les valeurs `computed()`. Pour voir ce qui a changé entre deux copies, utilisez [`diff(before, after)`](./api-reference#diff).

### Un grand store ou plusieurs ? {#how-many-stores}

Un par sujet, chacun dans son fichier. Séparez ce qui vit différemment : ce que l'on peut annuler, ce qui est enregistré, et ce qui n'appartient qu'à cet onglet. [Plus](./guides/complex-state-patterns)

### Comment charger des données avec un indicateur, et ignorer une ancienne réponse quand l'id change ? {#load-data}

Appelez la fonction de chargement dans `onUpdate()`, et arrêtez l'ancienne requête avec un `AbortController` avant d'en lancer une nouvelle. Copiez l'[exemple](./guides/complex-state-patterns#load-data), avec les états de chargement et d'erreur.

### Comment tester mon état et mes composants ? {#testing}

L'état ne demande rien de spécial : créez un nouveau store dans chaque test. Les composants fonctionnent dans Node avec `linkedom` ou `jsdom`, ou dans un vrai navigateur. Après un clic, attendez avant de regarder la page, sinon vous voyez [l'ancienne](#when-does-it-render). [Plus](./guides/web-components#testing)

## Composants {#components}

### Comment passer des données à un composant ? {#props}

Écrivez les entrées avec leurs valeurs par défaut : `static props = { user: null, size: 40 }`. Passez les objets, listes et fonctions avec un point, `.user=${user}`, et recevez-les dans `render({ user, size })`. Les textes et les nombres peuvent aussi être des attributs : `size="64"`. Un attribut booléen est vrai dès qu'il est présent, donc `disabled="false"` est vrai. [Plus](./guides/web-components#props)

### Quels sont les bons types TypeScript pour `static props` et `render({ card })` ? {#props-types}

Mettez le type dans les valeurs par défaut, et utilisez-le dans `render()`. Les gestionnaires d'événements n'ont pas besoin de types :

```ts
class CardView extends JodsElement {
  static props = { card: null as Card | null, onPick: (_id: number): void => {} };
  render({ card, onPick }: typeof CardView.props) {
    return html`<button @click=${() => card && onPick(card.id)}>${card?.title}</button>`;
  }
}
```

Si un autre code affecte les props, comme `view.card = card`, écrivez `extends JodsElement<typeof CardView.props>`. [Plus](./guides/web-components-reference#static-props)

### Comment un composant dit-il à son parent qu'il s'est passé quelque chose ? {#events}

Si les deux utilisent le même store, changez le store. Sinon, envoyez un événement avec `dispatchEvent()` et écoutez-le avec `@pick=${...}`. [Exemple](./guides/web-components#events)

### Un enfant peut-il changer les données de son parent ? {#child-changes-data}

Oui. Passez l'objet du store, `.todo=${todo}`, et changez-le dans l'enfant : `todo.done = !todo.done`. Tout ce qui l'affiche suit. [Plus](./guides/web-components#props-or-state)

### Comment donner à chaque élément son propre état ? {#own-state}

Faites du store un champ de la classe : `state = store({ open: false })`, et lisez-le avec `render({ state })`. Un store hors de la classe est partagé par tous les éléments.

### Mon CSS ou Tailwind ne fait rien dans un composant. Y a-t-il un shadow root ? {#shadow-root}

Seulement si vous avez écrit `static shadow = true`. Le CSS de la page reste alors dehors, et `static styles` sert au vôtre : c'est bien pour des widgets sur les pages d'autres personnes. Sans cette ligne, le composant fait partie de la page : votre CSS et Tailwind y fonctionnent, et `document.querySelector()` trouve ce qu'il contient. Tailwind doit aussi lire les fichiers qui contiennent vos templates. [Plus](./guides/web-components#styling)

### Comment afficher une liste où l'on peut ajouter, supprimer et réordonner ? {#lists}

Utilisez `.map()` avec une clé : `` ${todos.items.map(item => html`<li key=${item.id}>${item.text}</li>`)} ``. Ensuite, utilisez `push()` et `splice()`, ou affectez une nouvelle liste. [Exemple complet](./guides/web-components#lists-and-inputs)

### Comment réordonner des lignes par glisser-déposer ? {#drag-and-drop}

Retenez l'id au début du glissement, et déplacez l'élément quand il est déposé. Avec `batch()`, c'est une seule étape d'annulation :

```js
import { batch } from "jods/batch";

let dragged;
function drop(index) {
  batch(todos, () => {
    const [item] = todos.items.splice(todos.items.findIndex(i => i.id === dragged), 1);
    todos.items.splice(index, 0, item);
  });
}

html`${todos.items.map((item, index) => html`
  <li key=${item.id} draggable="true" @dragstart=${() => dragged = item.id}
    @dragover=${e => e.preventDefault()} @drop=${() => drop(index)}>${item.text}</li>
`)}`;
```

Ce glisser-déposer ne fonctionne pas au clavier : ajoutez aussi des boutons pour monter et descendre.

### Comment donner le focus à un champ qui vient d'apparaître ? {#focus-new-field}

Changez le store, puis donnez le focus une fois le rendu terminé :

```js
class NameField extends JodsElement {
  edit() {
    form.editing = true;
    queueMicrotask(() => this.querySelector("input").focus());
  }
  render() {
    return form.editing
      ? html`<input value=${form.name} />`
      : html`<button @click=${() => this.edit()}>${form.name}</button>`;
  }
}
```

Avec `static shadow`, utilisez `this.root.querySelector()`. Si le champ est dans un composant enfant, utilisez-y [`onrender()`](./guides/web-components#after-render), et une seule fois : il s'exécute après chaque rendu. L'attribut `autofocus` ne suffit pas : les navigateurs l'ignorent quand quelque chose dans la page a déjà le focus.

### Comment ouvrir une boîte de dialogue ou une modale ? {#dialog}

Utilisez le `<dialog>` du navigateur. Il gère le focus et Échap, et reste ouvert quand le composant refait un rendu :

```js
class HelpButton extends JodsElement {
  render() {
    return html`
      <button @click=${() => this.querySelector("dialog").showModal()}>Help</button>
      <dialog>
        <form method="dialog"><button>Close</button></form>
      </dialog>
    `;
  }
}
```

Pour l'ouvrir depuis un autre code, avec un store, utilisez [`onrender()`](./guides/web-components#after-render).

### Comment passer d'une page à l'autre ? Y a-t-il un routeur ? {#pages}

jods n'a pas de routeur. Pour quelques pages, gardez l'adresse dans un store. Les liens et le bouton Retour marchent alors :

```js
const nav = store({ page: location.hash });
addEventListener("hashchange", () => nav.page = location.hash);

class MyApp extends JodsElement {
  render() {
    return html`
      <a href="#">Home</a> <a href="#cart">Cart</a>
      ${nav.page === "#cart" ? html`<cart-page></cart-page>` : html`<home-page></home-page>`}
    `;
  }
}
```

Pour des adresses sans `#`, ou pour charger des données pour chaque page, utilisez un routeur, comme [React Router](./react-router/index.md).

### Est-il sûr d'afficher du texte tapé par des utilisateurs ? {#user-text}

Oui. Le texte dans un template ne devient jamais du HTML. Deux endroits sont à vérifier par vous : `.innerHTML=`, et les liens, car `href=${url}` accepte aussi `javascript:...`. N'acceptez que des adresses qui commencent par `https://`.

### Comment lancer et arrêter des minuteurs, des requêtes et des événements de la page ? {#timers}

Lancez-les dans `onconnect()`, et passez `{ signal: this.signal }` à `fetch` et `addEventListener`. Ils s'arrêtent quand l'élément est retiré. Arrêtez un minuteur dans `ondisconnect()`. [Quand chaque méthode s'exécute](./guides/web-components-reference)

### `jods/html`, `jods/h` ou des éléments simples : lequel choisir ? {#html-or-h}

`jods/html`, sauf si la taille compte plus pour vous que le confort. [Tailles et différences](./guides/web-components#when-to-use-which)

### Comment utiliser le HTML déjà créé par le serveur ? {#server-html}

Si seules quelques parties changent, trouvez ces éléments dans `render()` et changez-les. Vous n'avez alors pas besoin de template. [Les deux façons](./guides/web-components-reference#static-hydrate)

### Ma liste ou ma page est lente. Que vérifier ? {#slow}

Cherchez d'abord les objets et listes copiés, car tout ce qui les lit refait un rendu. Ensuite, faites de chaque ligne son propre composant. [Plus](./guides/performance-best-practices#rows)

## Formulaires {#forms}

### Comment faire un formulaire avec un bouton Enregistrer ? {#save-button}

Donnez les valeurs de départ avec `value=`, et lisez les champs à l'envoi. Le texte tapé reste, même quand le formulaire refait un rendu :

```js
function save(event) {
  settings.name = event.target.elements.name.value;
  event.target.reset();
}

html`<form @submit=${save}>
  <input name="name" value=${settings.name} />
  <button>Save</button>
</form>`;
```

Après `reset()`, le champ affiche de nouveau les changements suivants du store. Il réinitialise tous les champs du formulaire : enregistrez-les donc tous avant. Sur un `<textarea>`, utilisez `.defaultValue=`, car il n'a pas d'attribut `value`. [Aussi avec un select](./guides/web-components#form-fields)

### Comment vérifier un formulaire et afficher les erreurs ? {#form-errors}

Mettez les erreurs dans un `computed()` : elles suivent alors chaque lettre. [À la main](./guides/complex-state-patterns), ou [avec Zod](./zod-integration).

### Comment empêcher qu'un formulaire soit envoyé deux fois ? {#sent-twice}

Mettez `form.busy = true` avant la requête et `false` dans `finally`, et écrivez `` <button ?disabled=${form.busy}>Send</button> ``. Le bouton est désactivé avant l'arrivée du clic suivant, et Entrée n'envoie rien non plus. Votre serveur doit quand même vérifier les doublons.

## Annuler {#undo}

### Comment ajouter annuler et rétablir ? {#add-undo}

`const boardHistory = history(board)` de `jods/history`. Appelez ensuite `boardHistory.undo()` et `boardHistory.redo()`. Pour les boutons, utilisez `?disabled=${!boardHistory.canUndo}`. À partir de la 4.6, `const { undo, redo } = history(board)` marche aussi. Mais lisez `canUndo` et `canRedo` dans l'historique à chaque fois : une copie ne change jamais. [Exemple](./time-travel-debugging#undo)

### Comment faire d'une frappe rapide une seule étape d'annulation ? {#undo-typing}

`history(note, { throttleMs: 300 })`. Sinon, chaque lettre est une étape. Les 300 ms comptent depuis la première lettre, pas depuis une pause : un texte plus long fait donc quelques étapes. Appelez `noteHistory.flush()` quand le champ perd le focus. [Plus](./time-travel-debugging#steps)

### Y a-t-il une limite d'étapes d'annulation, et survivent-elles à un rechargement ? {#undo-limit}

Vous pouvez revenir de 49 étapes : 50 états sont gardés, et l'un d'eux est l'état actuel. Pour en avoir plus, utilisez `history(board, { maxEntries: 200 })`. Après un rechargement, les données sont là si vous les enregistrez, mais les étapes d'annulation sont perdues.

### Une annulation est-elle aussi enregistrée ? Un changement d'un autre onglet devient-il ici une étape d'annulation ? {#undo-and-tabs}

Oui aux deux. Une annulation est un changement comme un autre : `persist()` l'enregistre et les autres onglets la reçoivent. Un changement d'un autre onglet ou d'une autre personne devient ici une étape. **Donc `undo()` défait le dernier changement du store, même si quelqu'un d'autre l'a fait, et il disparaît pour tout le monde.** Séparez ce qui ne doit pas être annulé ensemble : mettez-le dans un autre store, avec sa propre clé.

### Les objets restent-ils les mêmes après une annulation, ou quand un autre onglet les change ? {#same-objects}

Pas toujours, donc **gardez un id, pas l'objet.** Après une annulation, les listes et les objets sont nouveaux : une écriture dans un objet pris avant est perdue. Quand un autre onglet change des données, les éléments d'une liste sont associés par position. S'il supprime le premier, l'objet que vous tenez montre maintenant le suivant, et vous changeriez le mauvais élément. Retrouvez-le à chaque fois : `todos.items.find(item => item.id === selectedId)`.

### Comment regarder les états passés pendant le débogage ? {#debug-history}

Chargez `history(cart)` seulement en développement, et utilisez `cartHistory.entries` et `cartHistory.travelTo(0)` dans la console. [Plus](./time-travel-debugging#only-in-development)

## Enregistrer et onglets {#saving}

### Comment garder les données après un rechargement ? {#keep-data}

`persist(settings, "app-settings")` de `jods/persist/local`, une fois, à côté du store. Il charge maintenant et enregistre après chaque changement. [Toutes les façons d'enregistrer](./state-persistence#which-one)

### `validate` refuse les données enregistrées. Que deviennent-elles, et mes valeurs de départ ? {#validate-says-no}

Vos valeurs de départ restent. Les données enregistrées aussi, jusqu'à ce que votre app change quelque chose. jods les copie alors dans `<key>.backup`, et vos valeurs les remplacent. Une copie qui existe déjà n'est jamais écrasée. Cela vaut pour `jods/persist/local`. [Plus](./state-persistence#validate-local)

### Mes données changent de forme. Que deviennent celles déjà enregistrées ? {#new-shape}

Les nouvelles clés de premier niveau, et les nouvelles clés dans des objets enregistrés, reçoivent leur valeur de départ. Pour d'autres changements, augmentez `version` et convertissez les anciennes données dans `migrate(old)`. Avec une nouvelle `version` sans `migrate`, les données enregistrées sont abandonnées. [Plus](./state-persistence#lean-local-and-session-helpers)

### Le stockage est plein ou bloqué : erreur ou silence ? {#storage-full}

Silence avec `jods/persist/local`. L'app continue de fonctionner, et le changement reste dans la page. jods réessaie au changement suivant, mais après un rechargement, ce qui n'a pas été enregistré est perdu. Pour prévenir les gens, utilisez le `jods/persist` complet : il appelle `onError(error, "save")`. Sans `onError`, il se tait aussi. [Plus](./state-persistence#error-handling)

### Deux onglets écrivent en même temps : qui gagne ? {#two-tabs}

Avec `jods/persist/local`, les deux changements restent s'ils sont dans des clés de premier niveau différentes. Dans la même clé, le dernier enregistrement gagne pour toute la clé : si les deux ajoutent à `items` en environ 100 ms, l'un des deux est perdu. Si un onglet a enregistré avant que l'autre change quelque chose, les deux restent. Le `jods/persist` complet ne fusionne pas : le dernier enregistrement y gagne pour tout. [Plus](./state-persistence#which-one)

### Un autre onglet change quelque chose pendant que je tape dans un formulaire : mon texte est-il perdu ? {#typing-and-tabs}

Non, si vous donnez la valeur de départ avec `value=` et lisez le champ à l'envoi. Votre texte reste alors, même quand l'autre onglet change, déplace ou supprime d'autres éléments, ou change le même. Donnez une `key` à chaque ligne. Si l'élément lui-même est supprimé, sa ligne disparaît avec votre texte. Avec `.value=`, le texte peut être remplacé à chaque rendu. [Plus](./guides/web-components#form-fields)

### Comment n'enregistrer que certains champs, ou laisser les secrets dehors ? {#save-some}

`persist(settings, "app-settings", { exclude: ["token"] })`, ou `include`. N'enregistrez jamais de mots de passe ni de tokens : tout script de la page peut les lire. [Clés imbriquées](./state-persistence#selective-persistence)

### Comment enregistrer beaucoup de données, ou sur mon serveur ? {#save-elsewhere}

Pour beaucoup de données, `await persist(notes, "notes")` de [`jods/persist/indexeddb`](./state-persistence#lean-indexeddb-helper). Pour un serveur, le `jods/persist` complet avec un [adaptateur](./storage-adapters#web-api-storage-adapter).

### Comment supprimer les données enregistrées, par exemple à la déconnexion ? {#delete-saved}

Appelez d'abord la fonction que `persist()` a renvoyée, puis `clearPersisted(localStorage, "app-settings")` de `jods/persist`. Dans l'autre ordre, un changement en attente est enregistré de nouveau. [Plus](./state-persistence#helper-functions)

## Données en direct {#live}

### Comment partager un store entre personnes, appareils ou onglets ? {#share}

`sync(socket, board)` de `jods/sync` envoie les changements et applique ceux qui arrivent. Si seuls les onglets d'un même navigateur doivent se suivre, `jods/persist/local` suffit. **N'utilisez pas les deux sur un même store :** avec deux onglets ouverts, le dernier changement peut être perdu. Avec `jods/sync`, enregistrez avec le `jods/persist` complet. [Plus](./sync/framework-integration)

### Que peuvent voir et changer les autres, et si deux personnes changent la même chose ? {#sync-rules}

Écrivez ce qui est partagé : `allowKeys: ["tasks"]`. Vérifiez ce qui arrive avec `validateSchema`, et aussi sur votre serveur. Si deux personnes changent la même valeur ou la même liste au même moment, **elles peuvent finir avec des données différentes.** Donnez à chaque personne sa propre clé, ou rangez les éléments par id dans un objet. [Plus](./sync/api-reference#guarantees)

### Que se passe-t-il quand la connexion est coupée ? {#connection-drops}

Les changements attendent, et partent quand le socket s'ouvre de nouveau. Un `WebSocket` du navigateur ne se rouvre pas tout seul : utilisez-en un qui le fait. Ce que les autres ont envoyé entre-temps n'arrive plus : chargez l'état actuel après une coupure. [Plus](./sync/api-reference#guarantees)

### Comment utiliser autre chose que les WebSockets ? {#other-transports}

Les Server-Sent Events avec `fetch`, Socket.io, les workers et les iframes fonctionnent. [Exemples](./sync/api-reference#transports)

### Comment afficher une réponse d'IA pendant qu'elle arrive, et permettre de l'arrêter ? {#streaming}

`stream()` de `jods/stream` met chaque morceau dans le store. Un bouton Arrêter doit appeler la fonction renvoyée et aussi interrompre le `fetch`. [Exemple](./streaming)

### Les données en direct arrivent trop vite. Que faire ? {#too-fast}

`throttleMs: 200` dans `stream()` rassemble ce qui arrive et l'applique ensemble. Rien n'est perdu. [Plus](./streaming)

## Langues, Remix et React Router {#more}

### Comment traduire mon app ? {#translate}

`jods/i18n` : gardez la langue et les textes dans un store, et appelez `t("hello")` pendant le rendu. Il met aussi en forme les dates, l'argent et les pluriels. Un texte manquant vient de la langue `fallback`, ou affiche sa clé. [Plus](./i18n)

### Comment utiliser jods avec des loaders et des actions ? {#loaders}

`defineStore()` de `jods/react-router` ou `jods/remix` contient les valeurs de départ, le loader et les gestionnaires de formulaires. [React Router](./react-router/index.md), [Remix](./remix/index.md). Sans loaders, `jods/react` suffit.

### Comment séparer les données des différents utilisateurs sur le serveur ? {#users-apart}

Un store dans un module sur un serveur est partagé par tous les visiteurs. Utilisez `defineStore()`, qui en crée un nouveau pour chaque requête, et enregistrez dans une base de données. Tout ce que contient un tel store va au navigateur : laissez les secrets dehors. [Plus](./guides/framework-integrations#on-a-server)

### Pourquoi le store est-il vide dans le navigateur après un rendu sur le serveur ? {#empty-after-ssr}

Le navigateur a sa propre copie. Remplissez-la avec `rehydrateClient()`, une fois avant le démarrage de la page, puis après chaque formulaire. [React Router](./react-router/index.md#hydration), [Remix](./remix/index.md#hydration)

### Comment gérer les erreurs de formulaire et les états d'attente avec Remix ? {#remix-forms}

Renvoyez les erreurs depuis le gestionnaire, et lisez-les dans la page. [Erreurs](./remix/common-patterns#-form-validation), [attente](./remix/common-patterns#-tracking-loadingsubmission-state), [montrer le résultat plus tôt](./remix/common-patterns#-optimistic-ui-updates)
