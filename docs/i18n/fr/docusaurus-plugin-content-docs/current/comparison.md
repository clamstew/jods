---
title: Comparaison
description: Comment jods se compare aux autres bibliothèques de gestion d'état et de réactivité
---

# 🧠 Comparaison des bibliothèques de gestion d'état

Ce document compare jods à un éventail de bibliothèques de gestion d'état et de réactivité de l'écosystème React et du JS au sens large. Chaque entrée comprend une brève description, des liens vers son dépôt GitHub, sa documentation officielle et son paquet npm, ainsi qu'une analyse de la façon dont elle s'aligne ou s'écarte des objectifs de jods :

- 🪄 Stores réactifs déclaratifs et portables
- 🧵 Réactivité fine pilotée par proxies (proxies + signaux)
- 🧱 Cœur indépendant des frameworks, capable d'alimenter React, Preact, Remix ou des web components
- 🌐 Instantanés JSON adaptés au SSR et prise en charge de l'hydratation
- 📡 Primitives de streaming et de sync pour les flux de données du monde réel
- 🛠️ Ergonomie développeur et DX

La surface cœur de jods aujourd'hui comprend `store`, `computed`, `json`, `diff`, les mises à jour fines basées sur les signaux, plus `jods/batch` optionnel, `jods/history` pour le débogage par voyage dans le temps, et des aides de transport comme `jods/stream` (et `sync` / `persist` quand vous en avez besoin).

---

## 🟥 Redux

- GitHub : [reduxjs/redux](https://github.com/reduxjs/redux)
- Docs : [redux.js.org](https://redux.js.org)
- npm : [redux](https://www.npmjs.com/package/redux)

**Description :** Conteneur d'état prévisible pour les apps JavaScript. Un store global, des mises à jour via actions et reducers. Populaire, puissant, riche en boilerplate. 💼

**Analyse concurrentielle :**
Redux est éprouvé et capable de SSR, mais il n'est pas réactif (pas de proxies), n'a pas d'intégration de formulaires intégrée, et exige beaucoup de colle manuelle. jods vise à faire plus avec moins : stores proxy mutables, `json()` / `diff()` / `computed()` intégrés, et moins de cérémonie.

---

## 🧰 Redux Toolkit

- GitHub : [reduxjs/redux-toolkit](https://github.com/reduxjs/redux-toolkit)
- Docs : [redux-toolkit.js.org](https://redux-toolkit.js.org)
- npm : [@reduxjs/toolkit](https://www.npmjs.com/package/@reduxjs/toolkit)

**Description :** La façon officielle et recommandée d'utiliser Redux. Inclut `createSlice`, Immer, les thunks, et plus. 🚀

**Analyse concurrentielle :**
Meilleure DX que Redux vanilla, mais toujours pas réactif par proxies ni piloté par signaux. L'état est fait de données simples, et vous le changez dans des reducers. jods vous laisse changer le store de partout, et il a `diff()`.

---

## 🚦 Relay

- GitHub : [facebook/relay](https://github.com/facebook/relay)
- Docs : [relay.dev](https://relay.dev)
- npm : [react-relay](https://www.npmjs.com/package/react-relay)

**Description :** Couche de données GraphQL-first pour React. Déclarative, très axée cache, et étroitement liée à GraphQL. 🧬

**Analyse concurrentielle :**
Relay est excellent pour GraphQL, mais ne gère pas l'état local général, la synchro de formulaires, ni les loaders/actions hors GraphQL. jods est plus généraliste : un store réactif que vous pouvez brancher sur la couche de données que vous avez déjà.

---

## 🦋 Zustand

- GitHub : [pmndrs/zustand](https://github.com/pmndrs/zustand)
- Docs : [Premiers pas](https://docs.pmnd.rs/zustand/getting-started/introduction)
- npm : [zustand](https://www.npmjs.com/package/zustand)

**Description :** État global minimal avec des hooks. Très simple, sans boilerplate. 🪶

**Analyse concurrentielle :**
Excellente DX, re-rendus efficaces, et il marche aussi sans React. `getState()` donne des données simples, et le middleware `devtools` ajoute le voyage dans le temps avec l'extension Redux DevTools. Non inclus : diff, annulation dans votre application et streaming. jods les a, et il est plus gros.

---

## 🔮 MobX

- GitHub : [mobxjs/mobx](https://github.com/mobxjs/mobx)
- Docs : [mobx.js.org](https://mobx.js.org)
- npm : [mobx](https://www.npmjs.com/package/mobx)

**Description :** État réactif via observables et valeurs calculées. Réactivité transparente. 🧼

**Analyse concurrentielle :**
Basé sur des proxies comme jods, mais plus lourd et plus « magique ». jods garde une API plus petite (`store`, `computed`, `json`, `diff`, plus `jods/batch` optionnel) et associe les proxies à un runtime de signaux explicite pour les mises à jour fines.

---

## 🎭 XState

- GitHub : [statelyai/xstate](https://github.com/statelyai/xstate)
- Docs : [xstate.js.org/docs](https://xstate.js.org/docs)
- npm : [xstate](https://www.npmjs.com/package/xstate)

**Description :** Machines à états et acteurs pilotés par événements. Idéal pour les flux de travail et la logique de longue durée. 🎬

**Analyse concurrentielle :**
Résout un problème différent. Pas de store mutable généraliste, pas de réactivité par proxies, pas d'histoire JSON/diff/history comme jods. Toujours intéressant.

---

## ⚛️ React Hooks (`useState` / `useReducer`)

- GitHub : [facebook/react](https://github.com/facebook/react)
- Docs : [react.dev](https://react.dev)
- npm : [react](https://www.npmjs.com/package/react)

**Description :** L'original. État local dans les composants fonctions. Parfois, on saupoudre du context par-dessus. 🧂

**Analyse concurrentielle :**
Convient aux besoins locaux, mais ne passe pas à l'échelle pour un état d'application partagé, réactif et sérialisable. Trop DIY pour les problèmes que jods résout avec `store` + `json` + abonnements.

---

## 🧩 Preact Signals

- GitHub : [preactjs/signals](https://github.com/preactjs/signals)
- Docs : [Guide](https://preactjs.com/guide/v10/signals/)
- npm : [@preact/signals](https://www.npmjs.com/package/@preact/signals)

**Description :** Réactivité UI fine avec `.value`. Étonnamment puissant. ⚡

**Analyse concurrentielle :**
Le plus proche en esprit de la couche de signaux de jods, mais orienté UI, et `.value` est maladroit pour les graphes d'objets. jods enveloppe des proxies autour des signaux pour que vous mutiez des objets simples, puis pose des hooks React/Preact (ou des web components) par-dessus.

---

## 🔥 Svelte Stores / Runes

- GitHub : [sveltejs/svelte](https://github.com/sveltejs/svelte)
- Docs : [Déclarations réactives](https://svelte.dev/docs/svelte/stores)
- npm : [svelte](https://www.npmjs.com/package/svelte)

**Description :** Réactivité pilotée par le compilateur. Pas de virtual DOM. `store.subscribe()` ou `$:` fonctionne tout simplement. 🧙

**Analyse concurrentielle :**
Formidable dans Svelte, peu portable. jods apporte une ergonomie similaire au JS simple (et aux frameworks qui s'appuient dessus) sans changer d'écosystème.

---

## 🌌 Recoil

- GitHub : [facebookexperimental/Recoil](https://github.com/facebookexperimental/Recoil)
- Docs : [recoiljs.org](https://recoiljs.org)
- npm : [recoil](https://www.npmjs.com/package/recoil)

**Description :** Atomes et sélecteurs pour un état global borné. Bonne DX, bon pour React. 🌱

**Analyse concurrentielle :**
Client uniquement. Pas réactif en interne (pas de proxies/signaux). jods est plus large : signaux + proxies, instantanés, diff, history et streaming.

---

## 🧪 Jotai

- GitHub : [pmndrs/jotai](https://github.com/pmndrs/jotai)
- Docs : [jotai.org](https://jotai.org)
- npm : [jotai](https://www.npmjs.com/package/jotai)

**Description :** Petit état atomique pour React. Hooks + atomes = bonheur. 🧬

**Analyse concurrentielle :**
Élégant, simple, favorable à React, mais toujours centré sur les atomes React. jods est indépendant des frameworks au cœur et ajoute `json()`, `diff()`, `jods/batch`, `jods/history` et `jods/stream`.

---

## 🧭 Effector

- GitHub : [effector/effector](https://github.com/effector/effector)
- Docs : [effector.dev](https://effector.dev)
- npm : [effector](https://www.npmjs.com/package/effector)

**Description :** Système d'état FP réactif qui utilise événements et stores. Idéal pour une logique métier complexe. 🧠

**Analyse concurrentielle :**
Composable et puissant, mais avec un modèle mental plus lourd (événements, effets, stores). Moins accueillant pour les débutants que l'API de jods « mutez l'objet ».

---

## 👁️‍🗨️ Valtio

- GitHub : [pmndrs/valtio](https://github.com/pmndrs/valtio)
- Docs : [valtio.dev](https://valtio.dev)
- npm : [valtio](https://www.npmjs.com/package/valtio)

**Description :** État réactif via proxies + `useSnapshot`. Suivi automatique et API minimale. 🪞

**Analyse concurrentielle :**
Le plus proche de jods en interne au premier regard : les deux utilisent des proxies et des API d'apparence mutable. Les architectures divergent d'une façon importante :

Valtio a construit des proxies **sans** système interne de signaux. Il accroche une couche Proxy au modèle traditionnel de re-rendu de React via des **instantanés** (`useSnapshot` / `useSyncExternalStore`). À chaque mutation, Valtio parcourt l'arbre pour produire un nouvel instantané immuable par partage structurel, puis React re-rend quand les propriétés que vous avez lues ont changé. Cela fonctionne bien, mais chaque retouche peut allouer des objets d'instantané intermédiaires, un coût particulièrement élevé pour des arbres très imbriqués ou mis à jour rapidement.

jods associe **proxies et signaux** : une mutation notifie les abonnés via un runtime réactif fin, sans régénérer un instantané immuable complet à chaque changement. Vous avez toujours `json()` quand vous *voulez* un instantané (sérialisation, SSR, débogage), plus `diff()`, `jods/batch`, `jods/history` et `jods/stream` pour le transport. En bref : Valtio est un traducteur malin d'immuabilité pour React ; jods vise à être un vrai runtime réactif sur lequel vous pouvez poser des hooks React, Preact, des intégrations Remix ou des web components.

Note sur la durée de vie provider/ref (issue de la [discussion Valtio dans #47](https://github.com/clamstew/jods/issues/47)) : si l'état Valtio vit dans un ref React sous un provider, il survit au démontage des enfants, mais est détruit quand ce provider se démonte. Une vraie persistance globale implique encore de déclarer le proxy hors de l'arbre. Les stores jods sont par défaut des objets simples au niveau du module (ou autrement possédés), donc leur durée de vie n'est pas liée à un provider React sauf si vous le choisissez.

---

## 🧵 Hookstate

- GitHub : [avkonst/hookstate](https://github.com/avkonst/hookstate)
- Docs : [hookstate.js.org](https://hookstate.js.org)
- npm : [@hookstate/core](https://www.npmjs.com/package/@hookstate/core)

**Description :** `useState` étendu avec réactivité, plugins et prise en charge globale. 🛠️

**Analyse concurrentielle :**
Réactivité locale à React puissante ; le support de plugins est appréciable. Mais c'est centré sur React. jods garde le cœur réactif indépendant des frameworks et ajoute instantanés, diff, history et streaming comme pièces de premier rang.

---

## 🔁 RxJS

- GitHub : [ReactiveX/rxjs](https://github.com/ReactiveX/rxjs)
- Docs : [rxjs.dev](https://rxjs.dev)
- npm : [rxjs](https://www.npmjs.com/package/rxjs)

**Description :** Observables pour l'async et les flux de données. Outil puissant pour les événements. 🧪

**Analyse concurrentielle :**
Ce n'est pas un store. Ce n'est pas réactif par proxies. Excellent pour les streams. jods ne recoupe que légèrement via `jods/stream`, qui injecte des événements externes dans un store mutable : une histoire de streaming plus étroite et centrée sur le store, plutôt qu'une boîte à outils d'observables complète.

---

## 🧠 Résumé

jods occupe un point d'équilibre :

- Réactivité par proxies appuyée sur des signaux
- Stores déclaratifs et mutables (`store`, `computed`, plus `jods/batch` optionnel)
- Instantanés et outils de changement de premier rang (`json`, `diff`, `history`)
- Primitives de transport (`jods/stream`, plus sync/persist)
- Un petit cœur que vous pouvez piloter depuis React, Preact, Remix ou des [web components](./guides/web-components)

Aucune autre bibliothèque ne combine tout cela de la même façon. D'autres font bien certaines parties. jods vise à les faire ensemble, de façon intuitive.

✨ jods n'est pas seulement un autre enrobage de signaux ou une autre lib de store. C'est un petit runtime réactif à l'ergonomie native JSON, conçu pour que vous composiez la couche UI (hooks, frameworks ou web components) par-dessus sans réécrire votre modèle d'état.
