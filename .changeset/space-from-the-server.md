---
"jods": patch
---

`jods/html/hydrate`: HTML from a server keeps the space next to a value. `<p>${first} ${last}</p>` showed "AdaLovelace" after the first render, and `<b>${name}</b> ${age}` lost its space too. What someone typed before the script arrived now also stays when the server writes a text on a line of its own, when it filled a `<textarea>` or another component in the same template, and more often when a value is not the one that the server had. An element of your own among the values is no longer taken for one of the template.
