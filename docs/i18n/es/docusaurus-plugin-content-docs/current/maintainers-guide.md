---
sidebar_position: 6
---

# Guía del mantenedor

Cómo trabajar en jods. Tres archivos del repositorio lo explican todo, así que esta página solo apunta a ellos:

- [CONTRIBUTING.md](https://github.com/clamstew/jods/blob/main/CONTRIBUTING.md): cómo proponer, probar y revisar un cambio
- [AGENTS.md](https://github.com/clamstew/jods/blob/main/AGENTS.md): las carpetas, los comandos y las listas de comprobación para una función nueva y [después de una versión](https://github.com/clamstew/jods/blob/main/AGENTS.md#after-a-release)
- [CONSTITUTION.md](https://github.com/clamstew/jods/blob/main/CONSTITUTION.md): para qué es jods, y qué va primero

## Versiones

Nadie cambia la versión a mano. Lo hace [Changesets](https://github.com/changesets/changesets):

1. Un pull request que cambia el paquete añade un changeset con `pnpm changeset`.
2. Después del merge, el workflow **Release** abre un pull request **Version Packages**.
3. Cuando el mantenedor lo fusiona, la CI prueba, compila y publica en npm.

npm confía en el archivo `release.yml` del workflow mediante [trusted publishing](https://docs.npmjs.com/trusted-publishers), y como alternativa se usa el secreto `NPM_TOKEN`. En los ajustes de GitHub, los workflows necesitan permiso de lectura y escritura.

## Sitio de la documentación

```bash
pnpm docs:dev   # míralo mientras escribes
pnpm docs:build # la misma comprobación que en la CI
```

La compilación también escribe `llms.txt` y `llms-full.txt`. Un merge en `main` publica el sitio.
