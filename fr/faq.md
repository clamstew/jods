# Questions et réponses

> Réponses courtes aux questions que se posent les personnes et les agents de code qui créent avec jods

# ❓ Questions et réponses

Chaque réponse se comprend seule : lisez seulement celle qu'il vous faut. Il manque quelque chose ? [Demandez ici](https://github.com/clamstew/jods/issues/426).

Dans les exemples, `form`, `todos` et les autres sont des stores créés avec `store({ ... })`. `html` vient de `jods/html`.

## Pourquoi ça ne marche pas ? {#why}

### Pourquoi mon élément n'affiche-t-il rien du tout ? {#nothing-shows}

- Le fichier n'est pas importé, `define()` manque, ou le nom n'a pas de tiret.
- `render()` ne renvoie rien : c'est le cas d'un `return` suivi d'un retour à la ligne.
- Il échoue car les données ne sont pas encore là, comme dans « Cannot read properties of null ». Affichez [autre chose en attendant](#load-data).

Regardez la console : en développement, jods y [nomme certaines erreurs](https://jods.run/fr/api-reference.md#development-hints). [Plus](https://jods.run/fr/guides/web-components.md#nothing-shows)

### J'ai ajouté un élément ou changé une valeur, et la page montre encore l'ancienne. Pourquoi ? {#no-update}

Soit vous avez changé autre chose que le store, soit `render()` ne lit pas le store :

- **Une valeur dans une variable hors de `render()`** ne change jamais. Lisez `app.count` dans `render()` ou `computed()`.
- **Une copie :** `json(store)`, `[...store.items]` et `store.items.filter(...)` renvoient de nouvelles listes. Changez `store.items` directement.
- **L'objet que vous avez mis dedans :** après `store.items.push(item)`, changez `store.items.at(-1).done`, pas `item.done`.
- **Une liste dans `static props` :** si elle vient d'un store, changez-la, `card.items.push(x)`. Avec `card.items = next`, seul l'enfant montre la nouvelle liste, et le parent garde l'ancienne. Pour la remplacer chez les deux, passez son propriétaire, `.cart=${cart}`, et écrivez `cart.items = next`. Si la liste ne vient pas d'un store, affectez-en une nouvelle.
- **Un objet à deux endroits,** comme après `list.selected = list.rows[0]` : après un rechargement ce sont deux objets, et un changement de l'un ne se voit pas dans l'autre. [Gardez l'id](#selected-item).
- **Un `Date`, `Map`, `Set` ou une instance de classe :** mettez-en un nouveau.
- **Dans React :** écrivez dans le store, pas dans ce que `useJods()` a renvoyé. [Plus](https://jods.run/fr/guides/framework-integrations.md#troubleshooting)

### Juste après un changement, mon code ou mon test voit encore l'ancienne page. Quand change-t-elle ? {#when-does-it-render}

Le store change tout de suite, les valeurs `computed()` aussi. Le reste suit une seule fois, juste après la fin du code en cours : d'abord les callbacks de `onUpdate()`, puis la page, avec un seul rendu pour tous les changements. Pour regarder la page à la ligne suivante, par exemple dans un test, appelez d'abord `flush()` de `jods`. [Plus](https://jods.run/fr/guides/state-update-flow.md)

### Mon effet ou mon rendu tourne sans fin. Qu'ai-je fait de travers ? {#runs-forever}

Il écrit une chose qu'il lit aussi, après un `await`. Cette écriture le relance :

```js
onUpdate(page, async () => {
  const id = page.userId; // la seule chose qu'il lit
  page.user = await loadUser(id); // bien : il ne lit pas page.user
});
```

Ne chargez pas de données dans `render()` : chaque réponse relance un rendu, qui charge à nouveau. Chargez dans `onconnect()`, dans un gestionnaire d'événement, ou dans `onUpdate()` comme ci-dessus. Une valeur qui dépend d'autres va dans `computed()`.

### La page affiche « [object Object] », ou mon composant reçoit du texte au lieu de mon objet. Pourquoi ? {#object-object}

- Vous avez passé un objet comme attribut : il arrive en texte, ou pas du tout. Mettez un point devant : `` <user-card .user=${user}></user-card> ``, et ajoutez `user` à `static props`.
- `render()` a renvoyé une liste. Mettez-la dans un template : `` return html`${rows}` ``.
- Vous avez écrit `${user}` au lieu de `${user.name}`.
- La page affiche le code d'une fonction : pour `const total = computed(...)`, écrivez `${total()}`. Sur un store, `${cart.total}` est correct.

En développement, la console [nomme certaines de ces erreurs](https://jods.run/fr/api-reference.md#development-hints).

### Mon HTML s'affiche comme du texte, avec les balises visibles. Et le texte des utilisateurs est-il sûr ? {#html-as-text}

Oui, il est sûr : le texte dans un template ne devient jamais du HTML. Pour du HTML de confiance, utilisez la propriété : `.innerHTML=${article.html}`. Nettoyez d'abord le HTML d'autres personnes, par exemple avec DOMPurify. Vérifiez aussi les liens, car `href=${url}` accepte aussi `javascript:...` : n'acceptez que des adresses qui commencent par `https://`.

### `aria-expanded=${false}` écrit-il le mot ? {#aria-false}

Oui. Un attribut `aria-` écrit `true` et `false` comme `"true"` et `"false"`. `null` et `undefined` le retirent encore. Les autres attributs gardent la règle HTML : `false` les retire, et `true` met un texte vide. [Toutes les sortes de valeurs](https://jods.run/fr/guides/web-components-reference.md#html)

### Mon champ d'édition affiche le texte de l'élément précédent, ou l'enregistre dans le mauvais. Pourquoi ? {#wrong-item}

Le même champ affiche maintenant un autre élément, et il a gardé ce qui a été tapé. Donnez une `key`, dans une liste et aussi quand un même endroit affiche d'abord un élément, puis un autre :

```js
html`<main><todo-edit key=${todo.id} .todo=${todo}></todo-edit></main>`;
```

Avant la 5.0, cette `key` ne fonctionne que dans son propre `` html`…` `` : `` <main>${html`<todo-edit key=…></todo-edit>`}</main> ``. [Plus](https://jods.run/fr/guides/web-components.md#props-or-state)

### Mon champ perd le focus, ou mes lignes se mélangent. Pourquoi ? {#focus-lost}

Donnez une clé à chaque ligne : `` html`<li key=${item.id}>...</li>` ``. Utilisez un id, pas la position ni le texte. Gardez aussi chaque template à un seul endroit : deux templates d'apparence identique sont différents, et passer de l'un à l'autre crée de nouveaux éléments. Avec `jods/h`, créez les champs dans `build()`. [Plus](https://jods.run/fr/guides/web-components.md#lists-and-inputs)

### Un bouton de mon formulaire, comme Supprimer, l'envoie ou recharge la page. Pourquoi ? {#page-reloads}

Tout bouton dans un formulaire l'envoie. Celui qui ne doit pas le faire, comme Supprimer, a besoin de `type="button"`. Pour les autres, mettez `@submit=${save}` sur le formulaire : jods empêche alors le rechargement, sauf si le formulaire a `action` ou `method`.

### Après une annulation ou un changement dans un autre onglet, mon code ne change rien. Pourquoi ? {#same-objects}

**Gardez un id, pas l'objet.** Un élément supprimé qui revient, par une annulation ou depuis un autre onglet, peut être un nouvel objet. Un changement de celui que vous avez pris avant est perdu. Retrouvez-le à chaque fois : `todos.items.find(item => item.id === selectedId)`.

### Est-ce que ça marche sur un serveur, ou dans des tests ? J'ai « HTMLElement is not defined ». {#not-defined-on-server}

Les stores, oui ; les composants ont besoin d'un navigateur. **Dans des tests,** définissez les variables globales de `linkedom` ou `jsdom` avant d'importer le composant, avec `await import()` : [exemple](https://jods.run/fr/guides/web-components.md#testing). Avec Vitest, `environment: "jsdom"` suffit. **Sur un serveur,** vous pouvez importer les stores, `jods/html` et `jods/live`, mais pas `jods/element`. Chargez le fichier de vos composants seulement dans le navigateur, par exemple dans un effet : `useEffect(() => { import("./user-card.js"); }, [])`. `window` et `localStorage` n'y existent pas non plus : `persist()` vérifie pour vous.

### Après un rendu sur le serveur, le store est vide dans le navigateur, ou React signale un problème d'hydratation. Pourquoi ? {#hydration-warning}

Le navigateur a sa propre copie du store, et son premier rendu doit montrer la même chose que le serveur. Pour les données du serveur, utilisez ce que votre framework apporte au navigateur, comme `useLoaderData()`. Pour des données enregistrées dans le navigateur, appelez `persist()` dans un effet. Une date ou un nombre aléatoire dans le premier rendu donne aussi l'avertissement. [React Router et Remix](https://jods.run/fr/guides/remix-react-router.md)

## Commencer {#start}

### Comment l'installer, avec un bundler, depuis un CDN ou avec une import map ? {#install}

Avec un bundler : `npm install jods`, puis suivez le [démarrage rapide](https://jods.run/fr/tutorials/quickstart.md). Il prend 5 à 10 minutes.

Sans bundler : les fichiers publiés sont des modules normaux du navigateur. Ajoutez une import map avec `jods`, `jods/element` et chaque autre partie utilisée, et écrivez votre code dans un `<script type="module">`. Copiez la [page HTML qui marche](https://jods.run/fr/tutorials/quickstart.md#no-build-html-note).

### Quels navigateurs et quelle version de Node faut-il ? {#browsers}

Chrome et Edge 93, Firefox 92, Safari 15.4, ou plus récents, et Node 18 ou plus récent. Les import maps et `static styles` demandent des navigateurs plus récents : Safari 16.4, et Firefox 108 ou 101. [Plus](https://jods.run/fr/intro.md)

### Quelles parties existe-t-il, et laquelle me faut-il, `jods/html` ou `jods/h` ? {#which-part}

Commencez par `store`, et ajoutez `jods/element` avec `jods/html` pour les composants. `jods/live` enregistre et partage, `jods/history` annule. `jods/h` ne sert que si la taille compte plus que le confort : [différences](https://jods.run/fr/guides/web-components.md#when-to-use-which). Vous ne téléchargez que ce que vous importez. [Un choix pour chaque tâche](https://jods.run/fr/guides/performance-best-practices.md)

### Puis-je l'utiliser avec React, Preact, Vue ou Svelte ? {#frameworks}

Oui. React et Preact ont un hook, `useJods(store)`. Dans Vue, Svelte et d'autres, utilisez un composant fait avec jods comme une balise HTML normale, ou `onUpdate()`. [Plus](https://jods.run/fr/guides/framework-integrations.md)

### Quelle différence avec Lit, Redux, Zustand, MobX ou les signals, et quand ne pas l'utiliser ? {#compare}

Vous changez un objet simple, comme dans Valtio et MobX, sans actions ni copies. Les composants suivent chaque store qu'ils lisent, et l'annulation, l'enregistrement et la synchronisation sont fournis. Lit, Zustand et Preact Signals sont plus petits. Vous pouvez [utiliser Lit et jods ensemble](https://jods.run/fr/guides/web-components-reference.md#lit). [Côte à côte](https://jods.run/fr/comparison.md)

**Pas pour :** beaucoup de personnes qui écrivent dans le même texte (utilisez Yjs ou Automerge), ni un seul petit widget, où le navigateur seul est plus léger et plus rapide. De plus, jods est jeune. [Plus](https://jods.run/fr/about.md)

### Quelle est sa taille, et est-il rapide ? {#size-and-speed}

Voyez [ce que chaque partie ajoute à votre app](https://jods.run/fr/bundle-size.md#adds) et les [benchmarks](https://jods.run/fr/benchmarks.md), y compris là où jods perd.

### Comment passer d'une ancienne version à la nouvelle ? {#upgrade}

Suivez [la page de mise à jour](https://jods.run/fr/upgrading.md). Elle dit quoi changer pour chaque version.

### Comment aider mon agent de code à écrire du jods ? {#agents}

Connectez le [serveur MCP](https://jods.run/fr/tutorials/llm-portal.md#jods-mcp), ou faites-lui lire `node_modules/jods/USAGE.md`, une page courte. Toute la documentation est dans [llms.txt](https://jods.run/llms.txt).

## Les données dans un store {#state}

### Comment changer des objets et des listes imbriqués ? Faut-il des copies ? {#nested}

Pas de copies. Changez-les directement : `cart.items.push(item)`, `cart.items[0].quantity++`, `delete cart.coupon`. En TypeScript, donnez son type à une liste vide, sinon `push()` est une erreur : `store({ items: [] as Item[] })`. [Plus](https://jods.run/fr/guides/state-update-flow.md)

### Comment obtenir un total, un nombre d'éléments, ou une liste filtrée ou triée ? {#derived}

Utilisez `computed()`. La valeur est toujours à jour, et n'est recalculée que si quelque chose qu'elle lit a changé :

```js
cart.total = computed(() =>
  cart.items.reduce((sum, item) => sum + item.price * item.quantity, 0)
);
```

Pour trier, triez une copie : `[...cart.items].sort(...)`. `sort()` seul change le store.

En TypeScript, mettez-la dans l'objet que vous donnez à `store()`, avec le type qu'elle renvoie : `total: computed((): number => ...)`.

### Comment retenir quel élément est sélectionné ou ouvert ? {#selected-item}

Gardez son id, pas l'objet :

```js
const list = store({
  rows: [{ id: 1, title: "Milk" }, { id: 2, title: "Bread" }],
  selectedId: 1,
});
const selected = computed(() => list.rows.find(row => row.id === list.selectedId));
```

Sélectionnez avec `list.selectedId = row.id`. Lisez-le et changez-le avec `selected()`, comme dans `selected().title = "Oat milk"`. C'est `undefined` quand l'élément n'existe plus.

Après `list.selected = list.rows[0]`, un objet est à deux endroits. Un changement de l'un se voit dans l'autre, mais seulement jusqu'à un rechargement : ce sont alors deux objets. Avec `jods/live`, ce sont deux objets dès le début.

### Comment exécuter du code quand quelque chose change, et l'arrêter ? {#on-change}

`const stop = onUpdate(app, () => document.title = app.title)`. Il s'exécute une fois maintenant, puis quand une chose qu'il a lue dans `app` a changé. Prendre une liste ou un objet sans lire les valeurs à l'intérieur n'entend pas ces écritures imbriquées. Il suit aussi les valeurs isolées qu'il lit dans d'autres stores, mais pas `json(autre)`. Appelez `stop()` pour y mettre fin. Pour envoyer des changements à un serveur, [sautez la première exécution](https://jods.run/fr/upgrading.md#skip-first), sinon chaque chargement de la page envoie une requête. [Plus](https://jods.run/fr/api-reference.md#onupdate)

### Comment faire compter plusieurs changements comme un seul ? {#batch}

C'est déjà le cas. Ceux qui écoutent sont prévenus une seule fois, quand votre code a fini, et tous les changements d'un tour sont une seule étape d'annulation. Sur plusieurs tours, utilisez `history(board, { throttleMs })`. [Plus](https://jods.run/fr/guides/state-update-flow.md)

### Comment tout remettre aux valeurs de départ avec un bouton ? {#reset}

Créez les valeurs de départ dans une fonction, pour en avoir de nouvelles à chaque fois :

```js
const start = () => ({ theme: "light", tags: [] });
const options = store(start());

const reset = () => Object.assign(options, start());
```

Sinon, les mêmes listes et objets seraient partagés, et leurs changements resteraient. Une clé qui ne fait pas partie des valeurs de départ reste telle quelle. Le tout est une seule mise à jour, et une seule étape d'annulation.

### Après un rechargement, ma date est un texte et ma Map est vide. Que peut contenir un store ? {#dates-and-maps}

Le mieux : du texte, des nombres, des listes et des objets simples. Après un enregistrement ou une synchronisation, une date est un texte, et un `Map` ou `Set` est un objet vide. L'annulation les conserve (depuis la version 4.8). Gardez donc une date en texte ou en nombre. De plus, un changement à l'intérieur d'une date, d'un `Map`, d'un `Set` ou d'une instance de classe ne met pas la page à jour, sauf si vous [en mettez un nouveau](https://jods.run/fr/api-reference.md#store).

### Comment obtenir une copie simple, à afficher dans la console ou à envoyer ? {#plain-copy}

`json(cart)` renvoie un objet normal, avec les valeurs `computed()`. Pour voir ce qui a changé entre deux copies, utilisez [`diff(before, after)`](https://jods.run/fr/api-reference.md#diff).

### Un grand store ou plusieurs ? {#how-many-stores}

Un par sujet, chacun dans son fichier. Séparez ce qui vit différemment : ce que l'on peut annuler, ce qui est enregistré, et ce qui n'appartient qu'à cet onglet. [Plus](https://jods.run/fr/guides/complex-state-patterns.md)

### Comment charger des données, montrer l'attente, et annuler si l'utilisateur part ou si l'id change ? {#load-data}

Commencez dans `onconnect()`, et affichez autre chose en attendant les données :

```js
class UserPage extends JodsElement {
  async onconnect() {
    const { signal } = this;
    try {
      const response = await fetch("/api/user", { signal });
      if (!response.ok) throw new Error("Could not load the user");
      page.user = await response.json();
    } catch (error) {
      if (!signal.aborted) page.error = error.message;
    }
  }
  render() {
    return page.user ? html`<b>${page.user.name}</b>` : html`<p>${page.error || "Loading…"}</p>`;
  }
}
```

`this.signal` arrête la requête quand l'élément est retiré. Si un id peut changer, chargez dans `onUpdate()` et arrêtez vous-même l'ancienne requête, pour qu'une ancienne réponse ne gagne pas : [exemple](https://jods.run/fr/guides/complex-state-patterns.md#load-data).

### Comment tester mon état et mes composants ? {#testing}

L'état ne demande rien de spécial : créez un nouveau store dans chaque test, et appelez `localStorage.clear()` si vous l'enregistrez. Les composants fonctionnent dans Node avec `linkedom` ou `jsdom`, dont les variables globales doivent exister avant l'import, ou dans un vrai navigateur. Après un clic, attendez avant de regarder la page, sinon vous voyez [l'ancienne](#when-does-it-render). [Plus](https://jods.run/fr/guides/web-components.md#testing)

## Composants {#components}

### Comment passer des données à un composant ? {#props}

Écrivez les entrées avec leurs valeurs par défaut : `static props = { user: null, size: 40 }`. Passez les objets, listes et fonctions avec un point, `.user=${user}`, et recevez-les dans `render({ user, size })`. Les textes et les nombres peuvent aussi être des attributs : `size="64"`. Un attribut booléen est vrai dès qu'il est présent, donc `disabled="false"` est vrai. [Plus](https://jods.run/fr/guides/web-components.md#props)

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

Si un autre code affecte les props, comme `view.card = card`, écrivez `extends JodsElement<typeof CardView.props>`. [Plus](https://jods.run/fr/guides/web-components-reference.md#static-props)

### Comment un enfant prévient-il son parent, ou change-t-il ses données ? Mon événement n'arrive jamais. {#events}

Si les données viennent d'un store, changez-les dans l'enfant. Passez l'objet, `.todo=${todo}`, et écrivez `todo.done = true` : [tout ce qui l'affiche suit](https://jods.run/fr/guides/web-components.md#props-or-state). Sinon, envoyez un événement :

```js
class ColorPick extends JodsElement {
  pick(color) {
    this.dispatchEvent(new CustomEvent("pick", { detail: color, bubbles: true, composed: true }));
  }
  render() {
    return html`<button @click=${() => this.pick("red")}>Red</button>`;
  }
}
```

Le parent écoute avec `@pick=${e => theme.color = e.detail}`. Sans `bubbles`, seul un écouteur sur l'enfant lui-même l'entend. Sans `composed`, il ne sort pas d'un shadow root. [Plus](https://jods.run/fr/guides/web-components.md#events)

### Comment donner à chaque élément son propre état ? {#own-state}

Faites du store un champ de la classe : `state = store({ open: false })`, et lisez-le avec `render({ state })`. Un store hors de la classe est partagé par tous les éléments.

Les champs de classe ordinaires tels que `open = false` ne sont pas réactifs. Mettez la valeur dans un store. Ou appelez `this.update()` après chaque modification d'un champ ordinaire. Pour la comptabilité qui ne doit pas re-render, utilisez `_field` ou `#field`.

Uniquement dans les builds de développement, si `render()` a lu le champ, que vous lui avez ensuite affecté une valeur et qu'aucun nouveau rendu n'a eu lieu, `jods/element` avertit une fois par classe et champ. Les modifications sur place comme `this.items.push(x)` ou `this.draft.text = "hi"` ne déclenchent aucun avertissement. L'avertissement ajoute 0 B en production. [Plus](https://jods.run/fr/guides/web-components.md#own-fields-not-reactive)

### Mon CSS ou Tailwind ne fait rien dans un composant. Y a-t-il un shadow root ? {#shadow-root}

Seulement si vous avez écrit `static shadow = true`. Le CSS de la page reste alors dehors, et `static styles` sert au vôtre : c'est bien pour des widgets sur les pages d'autres personnes. Sans cette ligne, le composant fait partie de la page : votre CSS et Tailwind y fonctionnent, et `document.querySelector()` trouve ce qu'il contient. Tailwind doit aussi lire les fichiers qui contiennent vos templates. [Plus](https://jods.run/fr/guides/web-components.md#styling)

### Comment afficher une liste où l'on peut ajouter, supprimer et réordonner, ou un texte si elle est vide ? {#lists}

Utilisez `.map()` avec une clé : `` ${todos.items.map(item => html`<li key=${item.id}>${item.text}</li>`)} ``. Pour une liste vide, écrivez `` ${todos.items.length ? rows : "Nothing yet"} ``. Pour la changer, utilisez `push()` et `splice()`, ou affectez une nouvelle liste. [Exemple complet](https://jods.run/fr/guides/web-components.md#lists-and-inputs)

### Comment réordonner des lignes par glisser-déposer ? {#drag-and-drop}

Retenez l'id au début du glissement, et déplacez l'élément quand il est déposé. C'est une seule étape d'annulation :

```js
let dragged;
function drop(index) {
  const [item] = todos.items.splice(todos.items.findIndex(i => i.id === dragged), 1);
  todos.items.splice(index, 0, item);
}

html`${todos.items.map((item, index) => html`
  <li key=${item.id} draggable="true" @dragstart=${() => dragged = item.id}
    @dragover=${e => e.preventDefault()} @drop=${() => drop(index)}>${item.text}</li>
`)}`;
```

Ce glisser-déposer ne fonctionne pas au clavier : ajoutez aussi des boutons pour monter et descendre. Une ligne qui passe dans une autre liste y est un nouvel élément : après le déplacement, [redonnez le focus à son bouton](#focus-new-field).

### Comment donner le focus à un champ qui vient d'apparaître ? {#focus-new-field}

Changez le store, dessinez, puis donnez le focus :

```js
import { flush } from "jods";

class NameField extends JodsElement {
  edit() {
    form.editing = true;
    flush(); // dessine le champ tout de suite
    this.querySelector("input").focus();
  }
  render() {
    return form.editing
      ? html`<input value=${form.name} />`
      : html`<button @click=${() => this.edit()}>${form.name}</button>`;
  }
}
```

Avec `static shadow`, utilisez `this.root.querySelector()`. Si le champ est dans un composant enfant, utilisez-y [`onrender()`](https://jods.run/fr/guides/web-components.md#after-render), et une seule fois : il s'exécute après chaque rendu. L'attribut `autofocus` ne suffit pas : les navigateurs l'ignorent quand quelque chose dans la page a déjà le focus.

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

Pour l'ouvrir depuis un autre code, avec un store, utilisez [`onrender()`](https://jods.run/fr/guides/web-components.md#after-render).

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

Avec plus de pages, [mettez les vues dans un objet](https://jods.run/fr/guides/complex-state-patterns.md#pages). Pour des adresses sans `#`, ou pour charger des données pour chaque page, utilisez un routeur, comme [React Router](https://jods.run/fr/guides/remix-react-router.md).

### Comment lancer et arrêter des minuteurs, des requêtes et des événements de la page ? {#timers}

Lancez-les dans `onconnect()`, et passez `{ signal: this.signal }` à `fetch` et `addEventListener`. Ils s'arrêtent quand l'élément est retiré. Pour un minuteur, gardez son numéro, `this.timer = setInterval(...)`, et appelez `clearInterval(this.timer)` dans `ondisconnect()`. [Quand chaque méthode s'exécute](https://jods.run/fr/guides/web-components-reference.md)

### Comment utiliser le HTML déjà créé par le serveur ? {#server-html}

Si seules quelques parties changent, trouvez ces éléments dans `render()` et changez-les. Vous n'avez alors pas besoin de template. [Les deux façons](https://jods.run/fr/guides/web-components-reference.md#static-hydrate)

### Ma liste ou ma page est lente. Que vérifier ? {#slow}

Cherchez d'abord les objets et listes copiés, car tout ce qui les lit refait un rendu. Ensuite, faites de chaque ligne son propre composant. [Plus](https://jods.run/fr/guides/performance-best-practices.md#rows)

## Formulaires {#forms}

### Comment faire un formulaire avec un bouton Enregistrer ? Ce que je tape disparaît, ou un select revient en arrière. {#forms}

`.value=${...}` définit le champ à chaque rendu. Tant qu'un input a le focus et que la valeur liée est un nombre, jods garde le texte tapé quand ce texte est encore le même nombre. Une valeur qui n'est pas un nombre définit encore le champ. Une autre valeur du store remplace en général le champ. Pour un formulaire avec un bouton Enregistrer, utilisez `value=` et lisez les champs à l'envoi. Le texte tapé reste alors, même quand un autre onglet change l'élément :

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

Après `reset()`, les champs suivent de nouveau le store : enregistrez-les donc tous avant. Un `<textarea>` accepte aussi `value=` (avant la 5.0, utilisez `.defaultValue=`), mais `${…}` entre ses balises n'affiche rien. Pour un select, utilisez `?selected=` sur ses options. Dans une liste, donnez une `key` à chaque ligne.

Sans bouton Enregistrer, écrivez chaque lettre dans le store : `` .value=${form.name} @input=${e => form.name = e.target.value} ``. [Plus](https://jods.run/fr/guides/web-components.md#form-fields)

### Comment vérifier un formulaire, afficher les erreurs et empêcher un double envoi ? {#form-errors}

Mettez les erreurs dans un `computed()` : elles suivent alors chaque lettre. [À la main](https://jods.run/fr/guides/complex-state-patterns.md), ou [avec Zod](https://jods.run/fr/zod-integration.md).

Contre un double envoi, mettez `form.busy = true` avant la requête et `false` dans `finally`, et écrivez `` <button ?disabled=${form.busy}>Send</button> ``. Entrée n'envoie alors rien non plus. Votre serveur doit quand même vérifier les doublons.

## Annuler {#undo}

### Comment ajouter annuler et rétablir ? Cela annule lettre par lettre, ou vide mes données. {#add-undo}

```js
import { history } from "jods/history";

const boardHistory = history(board);
```

Appelez ensuite `boardHistory.undo()` et `boardHistory.redo()`. Pour les boutons, utilisez `?disabled=${!boardHistory.canUndo}`, lu dans l'historique à chaque fois.

- **Lettre par lettre :** ce que quelqu'un tape dans un champ est une seule étape, jusqu'à une pause d'une seconde ou un autre changement. Il faut jods 4.7 ou plus récent.
- **Plusieurs changements en une étape :** un tour est déjà une étape. Sur plusieurs tours, `history(store, { throttleMs })`.

[Exemple](https://jods.run/fr/time-travel-debugging.md#undo)

### Jusqu'où va l'annulation, et défait-elle aussi les changements d'autres onglets ou personnes ? {#undo-limit}

50 étapes : 50 étapes d'annulation sont gardées par défaut. Pour en avoir plus, utilisez `history(board, { maxEntries: 200 })`. Après un rechargement, les étapes sont perdues.

`undo()` ne défait que ce qui a été fait sur cette page, même dans un store enregistré ou partagé : ce que d'autres onglets et personnes ont fait reste. Une annulation leur arrive comme tout changement. [Plus](https://jods.run/fr/guides/save-and-share.md#undo)

### Comment regarder des états passés, ou voir ce qui a changé, pendant le débogage ? {#debug-history}

Pour voir chaque changement, utilisez `onUpdate(cart, () => console.log(json(cart)))`. Pour annuler pendant le débogage, chargez `history(cart)` seulement en développement, et utilisez `cartHistory.undo()`, `cartHistory.travelTo(0)` ou `${cartHistory.currentIndex} / ${cartHistory.length}` dans la console. [Plus](https://jods.run/fr/time-travel-debugging.md#only-in-development)

## Enregistrer et onglets {#saving}

### Comment garder les données après un rechargement, seulement jusqu'à la fermeture de l'onglet, ou sur mon serveur ? {#keep-data}

`persist(settings, "settings")` de `jods/live`, une fois, à côté du store. Ce qui était enregistré est là à la ligne suivante, chaque changement est enregistré, et les autres onglets ouverts suivent.

- **Seulement jusqu'à la fermeture de l'onglet :** `persist(draft, "draft", sessionStorage)`
- **Sur votre serveur :** `sync(board, "/live")`, et là-bas `serve()`

[Enregistrer et partager](https://jods.run/fr/guides/save-and-share.md)

### Mes données changent de forme. Que devient ce qui est enregistré ? {#new-shape}

Une nouvelle clé reçoit sa valeur de départ. Pour d'autres changements, regardez les données après `persist()` et changez-les là : `if (typeof settings.size === "string") settings.size = parseInt(settings.size)`. [Plus](https://jods.run/fr/guides/save-and-share.md#on-this-device)

### J'ai changé une valeur de départ dans le code, et les gens voient encore l'ancienne. Pourquoi ? {#old-start-value}

Elle est enregistrée avec tout le reste, après le premier changement. Gardez dans le store ce que les gens peuvent changer, et laissez dehors les textes et les options de votre code. [Plus](https://jods.run/fr/guides/save-and-share.md#on-this-device)

### Le stockage est plein ou bloqué : erreur ou silence ? {#storage-full}

Dans la console, une fois. L'application continue, et le changement reste sur la page. jods réessaie au changement suivant, mais après un rechargement, ce qui n'a pas été enregistré est perdu. Pour le dire aux gens, lisez `open` de ce que `persist()` rend : [exemple](https://jods.run/fr/guides/save-and-share.md#on-this-device)

### Deux onglets écrivent en même temps : qui gagne ? {#two-tabs}

Les deux changements restent s'ils sont à des endroits différents, même dans une seule liste : quelqu'un tape dans un élément, et l'autre onglet en ajoute un. Si les deux changent le même champ, le dernier reste. [Ce que deux personnes peuvent faire en même temps](https://jods.run/fr/guides/save-and-share.md#two-people)

### Comment n'enregistrer que certains champs, ou garder les secrets à l'écart ? {#save-some}

Ce qui ne doit pas être enregistré va dans un store à part. N'enregistrez ni mots de passe ni jetons : chaque script de la page peut les lire. [Plus](https://jods.run/fr/guides/save-and-share.md#on-this-device)

### Comment enregistrer deux stores dans une seule entrée ? {#stores-together}

Donnez à chaque store son propre nom, `persist(user, "user")` et `persist(cart, "cart")`. Ou enregistrez un store qui contient les deux : `persist(store({ user, cart }), "app")`.

### Comment enregistrer moins souvent, par exemple pendant que quelqu'un fait glisser ? {#save-less-often}

Il ne faut rien pour cela. Ce qui change au même moment est enregistré une fois. `persist()` de `jods/live` enregistre chaque changement comme une petite ligne à part.

### Comment supprimer les données enregistrées, par exemple à la déconnexion ? {#delete-saved}

`localStorage.clear()`, puis `location.reload()`. Sans le rechargement, le changement suivant enregistrerait tout ce qui est encore dans le store. Le même clic change aussi des données, comme `app.user = null` ? Alors appelez `flush()` avant `clear()`.

## Données en direct {#live}

### Comment partager un store entre personnes, appareils ou onglets, aussi sans WebSockets ? {#share}

`sync(board, "/live")` de `jods/live` sur la page, et `serve(board, socket)` de `jods/live/server` sur votre serveur. Si seuls les onglets d'un navigateur doivent se suivre, `persist(board, "board")` de `jods/live` suffit.

D'autres fenêtres, iframes et workers marchent sans serveur, avec un `BroadcastChannel` ou un `MessagePort`. Toute autre chose qui transporte du texte marche aussi, si vous l'enveloppez : [ce que `sync()` accepte](https://jods.run/fr/api-reference.md#sync). [Plus](https://jods.run/fr/guides/save-and-share.md)

### Que peuvent changer les autres, et que se passe-t-il si deux personnes changent la même chose, ou si la connexion tombe ? {#sync-rules}

- **Ce que les autres peuvent changer :** `canWrite` de `serve()` en décide, pour chaque changement. [Plus](https://jods.run/fr/guides/save-and-share.md#who-may)
- **Deux personnes en même temps :** tout le monde finit avec les mêmes données. Pour le même champ, le dernier changement compte ; pour des champs différents, les deux. [Le tableau](https://jods.run/fr/guides/save-and-share.md#two-people)
- **Une coupure :** la page continue, et se reconnecte toute seule. Ce qui a changé entre-temps, ici et là-bas, arrive alors.

### Comment afficher une réponse d'IA ou des données rapides en direct, et permettre de les arrêter ? {#streaming}

`stream()` de `jods/stream` met chaque morceau dans le store. Un bouton Arrêter doit appeler la fonction renvoyée et aussi interrompre le `fetch`. Si les données arrivent trop vite, `throttleMs: 200` les rassemble et les applique ensemble. Rien n'est perdu, sauf ce qui est encore rassemblé quand quelqu'un appuie sur Arrêter. [Exemple](https://jods.run/fr/streaming.md)

## Langues, Remix et React Router {#more}

### Comment traduire mon app ? {#translate}

`jods/i18n` : la langue est dans un store, les textes sont dans des fichiers JSON, et vous appelez `t("hello")` pendant le rendu. Il met aussi en forme les dates, l'argent et les pluriels. Un texte qui manque vient de la première langue, ou montre sa clé. [Plus](https://jods.run/fr/i18n.md)

**Quand le navigateur traduit la page,** comme le propose Chrome, tout continue comme avant : les textes changent et le focus reste. Seule une liste de textes, `${s.tags}`, reste comme elle était : écrivez `${s.tags.join(", ")}`, ou un élément pour chacun. Pour un nom ou un code, utilisez `translate="no"`.

### Comment utiliser jods avec les loaders, les actions et les formulaires de React Router ou Remix ? {#loaders}

Ce qui est sur le serveur passe par le `loader` et l'`action` d'une route, sans jods. Un brouillon, ou ce qui est ouvert sur la page, va dans un `store()`, et `useJods()` de `jods/react` le lit. [Un formulaire avec brouillon, et un store pour plusieurs pages](https://jods.run/fr/guides/remix-react-router.md). À partir de la 5.0, `jods/react-router` et `jods/remix` n'existent plus : [quoi utiliser maintenant](https://jods.run/fr/guides/remix-react-router.md#from-version-4)

### Comment séparer les données des différents utilisateurs sur le serveur ? {#users-apart}

Un store dans un module sur un serveur est partagé par tous les visiteurs : n'y écrivez donc jamais là-bas. Gardez les données dans une base de données, et passez-les à la page avec votre framework, par exemple avec un `loader`. Tout ce qu'une page reçoit peut être lu dans le navigateur : laissez les secrets dehors. [Plus](https://jods.run/fr/guides/framework-integrations.md#on-a-server)
