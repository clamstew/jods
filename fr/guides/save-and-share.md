# Enregistrer et partager

> Gardez un store sur l'appareil, travaillez hors ligne et montrez chaque changement à tout le monde

# 🔗 Enregistrer et Partager {#save-and-share}

Une ligne garde un store sur cet appareil et dans chaque onglet ouvert. Une ligne de plus le partage avec tous les autres par votre serveur. Vous changez vos données comme toujours, `todo.done = true`. Vous n'écrivez jamais de code qui charge, enregistre ou envoie.

| Le store est pour | Vous importez | Vous écrivez |
| --- | --- | --- |
| Cet appareil | `persist` de `jods/live` | `persist(settings, "settings")` |
| Tout le monde | `persist` et `sync` de `jods/live` | `persist(list, "list")` et `sync(list, "/live")` |

## Sur cet appareil {#on-this-device}

```js
import { store } from "jods";
import { persist } from "jods/live";

const settings = store({ theme: "light", size: 16 });
persist(settings, "settings");

settings.theme = "dark"; // toujours sombre après un rechargement
```

- **La ligne suivante a déjà ce qui était enregistré.** Cela compte plus que ce qui est dans le code. Une clé qui est nouvelle dans le code reste, et une clé que quelqu'un a supprimée ne revient pas. Un changement fait pendant la lecture de ces lignes enregistrées, y compris quand la page revient du cache, est gardé.
- **Dès le premier changement, chaque changement est enregistré.** Si vous changez plus tard `size: 16` dans le code, ceux qui ont déjà changé quelque chose gardent 16. Les textes et les options qui appartiennent à votre code restent donc hors du store.
- **Les onglets avec le même nom se suivent tout de suite.** Si deux d'entre eux changent des choses différentes, [les deux changements restent](#two-people).
- **Chaque changement est enregistré à part,** sous des clés qui commencent par `jods:`. Ce que la version 6 a enregistré en JSON sous la même clé n'est pas chargé. [Reprenez-le](https://jods.run/fr/upgrading.md#saved-data) une fois si vous en avez besoin.
- Les fonctions ne sont pas enregistrées. Un `computed()` que votre code met dans le store est de nouveau là après un rechargement, mais pas celui d'une ligne que quelqu'un a ajoutée. Pour une valeur de chaque ligne, écrivez une fonction, `const total = line => line.price * line.count`, et affichez `total(line)`.
- Une date revient en texte.
- Il utilise `localStorage`, qui contient environ 5 Mo. Seulement jusqu'à la fermeture de l'onglet : `persist(draft, "draft", sessionStorage)`.
- `persist()` rend une fonction qui l'arrête. Ce que vous avez changé juste avant est encore enregistré. Un changement fait juste avant que la page soit masquée est enregistré aussi.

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

Ce qu'une version plus ancienne de votre application a enregistré est chargé tel quel. Si votre page ne peut pas marcher sans une liste, dites-le au même endroit : `if (!Array.isArray(board.cards)) board.cards = [];`. Si les données enregistrées par jods/live sont abîmées, `persist()` copie d'abord cette ligne sous `<key>.backup`, puis la signale par `onError`. La clé de la copie est la clé de persist plus `.backup`, sans le préfixe `jods:`. Pour `persist(todos, "todos")` cette clé est `todos.backup`. Seule la première copie est gardée. Cela couvre le JSON mauvais, et le JSON qui n'est pas une ligne enregistrée, y compris `{}`, une liste `ops` mauvaise, un `done` qui n'est pas une liste, et `{"of":123}`. Une ligne abîmée est copiée dès que l'appliquer échoue, y compris une ligne comme `{"all":1,"ops":0}`. `persist()` n'écrit pas par-dessus la ligne abîmée tant que rien n'a changé. Si la copie elle-même ne peut pas être écrite, `onError` reçoit d'abord cet `Error` d'écriture, puis l'`Error` de la ligne abîmée, et la ligne abîmée reste. Les changements suivants sont encore enregistrés. Si `onError` lève une erreur, les autres lignes enregistrées se chargent quand même.

```js
localStorage.getItem("todos.backup")
```

**Se déconnecter :** retirez les clés qui commencent par `jods:` et finissent par `/settings`, retirez aussi `settings.backup`, écrivez une clé que seule la déconnexion change, puis `location.reload()`. Le même clic change aussi des données, comme `app.user = null` ? Alors appelez d'abord `flush()`, sinon ce changement enregistre tout de nouveau. Les autres onglets ouverts ont encore les données. Avec cette ligne, une fois dans votre application, ils partent aussi. N'écoutez pas une clé `jods:` retirée : un enregistrement normal retire les anciennes clés quand il les réunit.

```js
for (const key of Object.keys(localStorage)) {
  if (key.startsWith("jods:") && key.endsWith("/settings")) localStorage.removeItem(key);
}
localStorage.removeItem("settings.backup");
localStorage.setItem("signed-out", String(Date.now()) + Math.random());
location.reload();
```

```js
addEventListener("storage", e => e.key === "signed-out" && location.reload());
```

**Sur un serveur,** il ne fait rien. Si votre serveur produit le HTML, appelez-le après le premier rendu, dans React avec `useEffect(() => persist(draft, "draft"), [])`. Sinon, ce rendu montre autre chose que le serveur.

## Avec tous les autres {#with-everybody-else}

```js
import { store } from "jods";
import { history } from "jods/history";
import { persist, sync } from "jods/live";

const list = store({ todos: [] });
const mine = history(list); // annuler, seulement ce qui a été fait sur cette page
persist(list, "list"); // sur cet appareil, aussi ce que le serveur n'a pas encore
const server = sync(list, "/live"); // tous les autres
```

Chaque ligne marche sans les autres. Ici, `persist()` vient aussi de `jods/live` : il enregistre chaque changement à part, pour pouvoir l'envoyer plus tard. Il enregistre aussi le premier contenu du store, avant que quelqu'un change quelque chose.

Le serveur, dans Node. Lancez `npm install ws`, enregistrez ceci sous `server.mjs`, et démarrez-le avec `node server.mjs` :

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

`server()` y met fin. Si le réseau disparaît sans prévenir, `server.open` s'en aperçoit en 30 secondes au plus.

**Votre application enregistrait avant en JSON sous la même clé ?** `jods/live` ne le lit pas tout seul. [Ces lignes](https://jods.run/fr/upgrading.md#saved-data) le reprennent une fois.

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
| Supprimer une ligne, et annuler un changement dedans | Le changement reste dans la ligne supprimée. Annuler passe à ce qui est visible |
| Ajouter chacune une étiquette, dans une liste de textes | Les deux étiquettes |

« Le dernier », c'est ce qui a été écrit le plus tard, pas ce qui est arrivé le plus tard : un téléphone qui était hors connexion envoie ses changements avec leur heure. C'est l'horloge du serveur qui compte, donc un appareil mal réglé n'y change rien.

## Règles pour les données partagées {#rules}

1. **Chaque ligne a un `id` que personne d'autre ne peut créer :** `crypto.randomUUID()`. Pas `length + 1`. Les navigateurs l'ont avec `https` et sur `localhost`. Pour essayer un téléphone à `http://192.168.1.5`, utilisez `Math.random().toString(36).slice(2)`.
2. **Ne comptez pas avec `total++`.** Deux personnes qui le font en même temps comptent un. Donnez à chaque vote une ligne ou un nom dans une liste, et comptez-les avec `computed()`.
3. **Une carte qui change de colonne :** une seule liste, et un champ `column`. Pas une liste par colonne.
4. **Ce dont seule cette page a besoin est dans un autre store :** un filtre, la ligne ouverte. De cette ligne, gardez l'`id`.

## Qui peut voir et faire quoi {#who-may}

Qui se connecte reçoit tout le store, aussi ce qui a été changé ou supprimé depuis le démarrage du serveur. Utilisez donc un store par salle, et vérifiez de qui il s'agit avant d'appeler `serve()` :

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

new WebSocketServer({ port: 3000 }).on("connection", (socket, request) => {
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

## Où tourne le serveur {#where-it-runs}

Le serveur garde le store dans sa mémoire et dans un fichier. Il faut donc un programme qui reste allumé. Un service qui démarre votre code à chaque requête ne peut pas le faire.

- **Node, Bun et Deno** exécutent le serveur ci-dessus tel quel. Un petit serveur suffit pour quelques centaines de personnes dans une salle, ou pour mille salles.
- **Une nouvelle version** peut démarrer pendant que l'ancienne tourne encore. Rien ne se perd : l'ancienne s'arrête à son prochain changement, et ses pages passent à la nouvelle. Mais deux serveurs qui restent allumés ne peuvent pas partager un fichier.
- **Si le fichier ne peut pas être écrit,** par exemple parce que le disque est plein, le serveur s'arrête avec une erreur, et aucune page ne croit que son changement est arrivé. Laissez donc quelque chose le redémarrer : systemd, pm2, Docker ou votre hébergeur.
- **Beaucoup d'hébergeurs donnent un disque vide à chaque nouvelle version.** Mettez le fichier sur un disque qui reste, souvent appelé volume.
- Arrêtez le serveur avant de changer le fichier à la main.

Bun et Deno ont leurs propres WebSockets, donc pas besoin de `ws`. Dans Bun :

```js
Bun.serve({
  port: 3000,
  fetch: (request, server) => (server.upgrade(request, { data: new EventTarget() }) ? undefined : new Response("A WebSocket, please", { status: 400 })),
  websocket: {
    closeOnBackpressureLimit: true, // une page qui s'est arrêtée revient plus tard
    open(socket) {
      socket.data.send = text => socket.send(text);
      socket.data.close = () => socket.close();
      serve(list, socket.data);
    },
    message: (socket, data) => socket.data.dispatchEvent(new MessageEvent("message", { data })),
    close: socket => socket.data.dispatchEvent(new Event("close")),
  },
});
```

Dans Deno :

```js
Deno.serve({ port: 3000 }, request => {
  const { socket, response } = Deno.upgradeWebSocket(request);
  serve(list, socket);
  return response;
});
```

**Cloudflare** n'a pas de fichiers. Là, une salle est un Durable Object, et sa petite base de données garde le store :

```js
const inDatabase = sql => {
  sql.exec("CREATE TABLE IF NOT EXISTS lines (data TEXT)");
  let hear, lines = 0;
  return {
    postMessage(data) {
      if (data.slice(0, 20).includes('"all":1,')) sql.exec("DELETE FROM lines"), (lines = 0); // cette ligne a tout
      sql.exec("INSERT INTO lines VALUES (?)", data);
      if (++lines > 5000) hear({ data: '{"hi":1}' }); // demande tout en une seule ligne
    },
    addEventListener(type, fn) {
      if (type !== "message") return;
      hear = fn;
      sql.exec("SELECT data FROM lines ORDER BY rowid").toArray().forEach(fn);
    },
  };
};

export class Room {
  constructor({ storage }) {
    this.list = store({ todos: [] });
    persist(this.list, inDatabase(storage.sql));
  }
  fetch() {
    const { 0: page, 1: socket } = new WebSocketPair();
    socket.accept();
    serve(this.list, socket);
    return new Response(null, { status: 101, webSocket: page });
  }
}
```

## Ce pour quoi il n'est pas fait {#limits}

- **De grandes données.** C'est pour un tableau, une liste, un formulaire d'équipe : jusqu'à 1 Mo environ. Chaque page reçoit tout.
- **Des onglets qui écrivent tous plusieurs fois par seconde,** chacun avec un minuteur. `jods/live` garde l'ordre exact.
- **Un texte que deux personnes écrivent ensemble.** Utilisez [Yjs](https://jods.run/fr/guides/yjs-crdt.md) pour cela.
- **Ouvrir la page elle-même sans connexion.** Il faut un service worker pour cela.
- **Être absent plus de 30 jours.** Quand il démarre, le serveur oublie ce qui a été supprimé depuis plus longtemps. Un onglet qui a dormi plus longtemps peut le ramener.
