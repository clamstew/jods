---
title: Enregistrer et partager
description: Gardez un store sur l'appareil, travaillez hors ligne et montrez chaque changement à tout le monde
---

# 🔗 Enregistrer et Partager {#save-and-share}

`jods/live` tient un store à jour : sur cet appareil, dans les autres onglets et avec tous les autres par votre serveur. Vous changez vos données comme toujours, `todo.done = true`. Vous n'écrivez jamais de code qui charge, enregistre ou envoie.

```js
import { store } from "jods";
import { history } from "jods/history";
import { persist, sync } from "jods/live";

const list = store({ todos: [] });
const mine = history(list); // annuler, seulement ce qui a été fait sur cette page
persist(list, "list"); // sur cet appareil
const server = sync(list, "/live"); // tous les autres
```

Chaque ligne marche sans les autres.

## Sur cet appareil {#on-this-device}

```js
import { store } from "jods";
import { persist } from "jods/live";

const settings = store({ theme: "light", size: 16 });
persist(settings, "settings");

settings.theme = "dark"; // toujours sombre après un rechargement
```

- **La ligne suivante a déjà ce qui était enregistré.** Cela compte plus que ce qui est dans le code. Une clé qui est nouvelle dans le code reste.
- **Ce avec quoi le code commence est enregistré aussi, à la première visite.** Si vous changez plus tard `size: 16` dans le code, ceux qui sont déjà venus gardent 16. Les textes et les options qui appartiennent à votre code restent donc hors du store.
- **Les onglets avec le même nom se suivent tout de suite.** Si deux d'entre eux changent des choses différentes, [les deux changements restent](#two-people).
- Les valeurs de `computed()` et les fonctions ne sont pas enregistrées. Une date revient en texte.
- Il utilise `localStorage`, qui contient environ 5 Mo. Seulement jusqu'à la fermeture de l'onglet : `persist(draft, "draft", sessionStorage)`.
- `persist()` rend une fonction qui l'arrête. Ce que vous avez changé juste avant est encore enregistré.

**Ce qui ne doit pas être enregistré** va dans un store à part :

```js
const board = store({ cards: [] });
const view = store({ filter: "", openId: null }); // seulement ici, seulement maintenant
persist(board, "board");
```

N'enregistrez jamais un mot de passe ni un jeton : chaque script de la page peut les lire.

**Si le stockage est plein ou bloqué,** la page continue sans lui, et la console le dit. Pour le montrer, lisez `open` :

```js
const device = persist(board, "board");
// dans render() :
html`${!device.open && html`<p>Pas enregistré sur cet appareil</p>`}`;
```

**Quand votre code a besoin d'une autre forme,** changez les données après `persist()` :

```js
persist(settings, "settings");
// Avant, size était un texte comme "16px"
if (typeof settings.size === "string") settings.size = parseInt(settings.size);
```

**Se déconnecter :** `localStorage.clear()`, puis `location.reload()`.

**Sur un serveur,** `persist()` de `jods/live` ne fait rien. Si votre serveur produit le HTML, appelez-le après le premier rendu, dans React avec `useEffect(() => persist(draft, "draft"), [])`. Sinon, ce rendu montre autre chose que le serveur.

## Avec tous les autres {#with-everybody-else}

Le serveur, dans Node, avec `ws` de npm :

```js
import { WebSocketServer } from "ws";
import { store } from "jods";
import { persist, serve } from "jods/live/server";

const list = store({ todos: [] });
persist(list, "list.jsonl"); // avant que la première page se connecte

new WebSocketServer({ port: 3000 }).on("connection", socket => serve(list, socket));
```

La page : `sync(list, "ws://localhost:3000")`. Une adresse comme `/live` est sur le serveur d'où vient la page.

Le serveur a un store comme celui de la page. Quand il écrit `list.todos.push(…)`, tout le monde le voit.

**Hors ligne**, la page continue de marcher. Ce que vous y faites est envoyé quand la connexion revient, au plus tard 8 secondes après le serveur. Avec `persist()`, c'est vrai aussi après un rechargement.

`sync()` rend ce qu'il faut pour le montrer. Lisez les deux dans `render()` :

```js
class OnlineSign extends JodsElement {
  render() {
    return html`${server.open ? "En ligne" : "Hors ligne"}${server.waiting ? `, ${server.waiting} pas encore envoyés` : ""}`;
  }
}
```

`server()` y met fin.

## Annuler {#undo}

`history(list)` annule seulement ce qui a été fait sur cette page. Si quelqu'un d'autre a changé la même chose depuis, son changement reste. Si vous supprimez une ligne puis annulez, vous la retrouvez avec tout ce que les autres y ont fait entre-temps.

Un tour de votre code est une étape, et taper dans un champ sans pause aussi.

## Deux personnes à la fois {#two-people}

| Elles font | Tout le monde reçoit |
| --- | --- |
| Changer deux champs d'une ligne | Les deux |
| Changer le même champ | Le dernier, en entier. Deux textes ne sont pas fusionnés |
| Ajouter chacune une ligne | Les deux lignes |
| Déplacer une ligne, et la changer | Les deux |
| Supprimer une ligne, et la changer | La ligne n'est plus là. Annuler la ramène avec le changement |
| Ajouter chacune une étiquette, dans une liste de textes | Les deux étiquettes |

## Règles pour les données partagées {#rules}

1. **Chaque ligne a un `id` que personne d'autre ne peut créer :** `crypto.randomUUID()`. Pas `length + 1`. Les navigateurs l'ont avec `https` et sur `localhost`. Pour essayer un téléphone à `http://192.168.1.5`, utilisez `Math.random().toString(36).slice(2)`.
2. **Ne comptez pas avec `total++`.** Deux personnes qui le font en même temps comptent un. Donnez à chaque vote une ligne ou un nom dans une liste, et comptez-les avec `computed()`.
3. **Une carte qui change de colonne :** une seule liste, et un champ `column`. Pas une liste par colonne.
4. **Ce dont seule cette page a besoin est dans un autre store :** un filtre, la ligne ouverte. De cette ligne, gardez l'`id`.

## Qui peut voir et faire quoi {#who-may}

Qui se connecte reçoit tout le store. Utilisez donc un store par salle, et vérifiez de qui il s'agit avant d'appeler `serve()` :

```js
const rooms = new Map();
const room = name => {
  if (!rooms.has(name)) {
    const board = store({ tasks: [] });
    persist(board, `${name}.jsonl`);
    rooms.set(name, board);
  }
  return rooms.get(name);
};

server.on("connection", (socket, request) => {
  const user = whoIs(request); // à vous : lisez le cookie
  if (!user) return socket.close();
  serve(room(user.team), socket, {
    canWrite: (path, value) => user.isAdmin || path[0] === "tasks",
  });
});
```

`canWrite` reçoit chaque changement. Une ligne est dans `path` avec son `id` : `["tasks", "x7", "title"]`. Ce qui est supprimé a la valeur `undefined`, et une ligne nouvelle ou déplacée est là en entier. S'il dit non, le changement est repris sur la page qui l'a fait, et personne d'autre ne le voit. Il doit répondre tout de suite : une promesse ou une erreur compte comme non.

**Dites ce qui est permis, pas ce qui est interdit.** `path[2] !== "locked"` ne protège pas ce champ : quelqu'un peut aussi envoyer la ligne entière, et alors `path` s'arrête à son `id`.

```js
canWrite: path => path[0] === "tasks" && path[2] === "done" // peut cocher, rien d'autre
```

## Ce pour quoi il n'est pas fait {#limits}

- **De grandes données.** C'est pour un tableau, une liste, un formulaire d'équipe : jusqu'à 1 Mo environ. Chaque page reçoit tout.
- **Un texte que deux personnes écrivent ensemble.** Utilisez [Yjs](./yjs-crdt) pour cela.
- **Ouvrir la page elle-même sans connexion.** Il faut un service worker pour cela.
- **Être absent plus de 30 jours.** Quand il démarre, le serveur oublie ce qui a été supprimé depuis plus longtemps. Un onglet qui a dormi plus longtemps peut le ramener.
