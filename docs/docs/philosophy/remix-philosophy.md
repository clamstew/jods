---
title: The Philosophy Behind Remixing Remix
description: What a jods store adds to loaders, actions and forms
sidebar_position: 3
---

# The Philosophy Behind Remixing Remix

Remix brought back what worked on the early web: the server sends a page, and a form changes data. Rails showed how much code you can leave out when the usual case has a fixed place.

`jods/remix` puts the two together. Everything about one kind of data has its place in `defineStore()`:

| Question | In `defineStore()` |
| --- | --- |
| What does it look like? | `schema` and `defaults` |
| Where does it come from? | `loader` |
| How can it change? | `handlers` |

A route then exports the loader and the action, and the component shows the state.

## What it is not

**It is not one state in two places.** The server sends a copy, and the browser has its own store from then on. The server hears about a change only when a form is sent. Your database stays the one place that is right.

For state that only the page needs, a plain [`store()`](../api-reference) is simpler.

## Next

- [Remix](/remix) and [React Router](/react-router)
- [Common patterns](/remix/common-patterns)
