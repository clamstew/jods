---
sidebar_position: 6
---

# Guía del mantenedor

Esta guía enumera todos los sitios que hay que actualizar al añadir una función nueva a jods.

## Lista de comprobación para añadir funciones nuevas

Cuando añadas una función nueva a jods, asegúrate de actualizar todos estos componentes:

### 1. Implementación núcleo

- [ ] Añadir la implementación de la función en `src/`
- [ ] Exportar la función en `src/index.ts`
- [ ] Añadir las definiciones de tipos de la función

### 2. Pruebas

- [ ] Añadir pruebas unitarias en `src/__tests__/`
- [ ] Actualizar las pruebas existentes si la función cambia el comportamiento actual

### 3. Documentación

- [ ] Actualizar README.md:

  - Añadir la función a la sección "Features"
  - Añadir la función a la sección "API"
  - Añadir un ejemplo si procede
  - Actualizar la sección Roadmap si la función estaba listada allí

- [ ] Actualizar o crear páginas de documentación:
  - Añadir una página de documentación dedicada para funciones significativas
  - Actualizar la página de referencia de la API
  - Añadir ejemplos que muestren la función en acción

### 4. Ejemplos

- [ ] Añadir un archivo de ejemplo en el directorio `examples/`
- [ ] Asegurarse de que el ejemplo esté bien comentado y muestre buenas prácticas

### 5. Integración con frameworks

Si la función interactúa con frameworks:

- [ ] Actualizar la integración con React en `src/frameworks/react/`
- [ ] Actualizar la integración con Preact en `src/frameworks/preact/`
- [ ] Añadir ejemplos que muestren la integración con frameworks

## Trampas habituales

- Al añadir una exportación nueva, asegúrate de que esté incluida tanto en las compilaciones ESM como CJS
- No olvides actualizar los tipos e interfaces de TypeScript
- Mantén el tamaño del bundle al mínimo; valora si la función debe vivir en el núcleo o en un módulo aparte

## Actualizaciones del sitio de documentación

Después de hacer cambios locales en la documentación:

1. Ejecuta el servidor de desarrollo para probar en local:

   ```bash
   pnpm run docs:dev
   ```

2. Las compilaciones de producción (`pnpm run docs:build`) regeneran `llms.txt` y `llms-full.txt` mediante `docusaurus-plugin-llms`, incluido un mapa compacto de importaciones de la API pública a partir de los exports del paquete. No hace falta editar esos archivos a mano.

3. La GitHub Action desplegará de forma automática la documentación actualizada cuando los cambios se envíen a la rama main.

## Subida de versión / Releases

Los releases se automatizan con Changesets. **No** edites a mano la versión de `package.json` ni publiques en local en un release normal.

1. En cada PR visible para usuarios, añade un changeset: `pnpm changeset` (patch / minor / major).
2. Tras el merge a `main`, el flujo **Release** abre o actualiza un PR **Version Packages** (changelog + subida de versión).
3. Fusiona el PR Version Packages. CI ejecuta lint, pruebas, `pnpm build` de producción (con `vite.strip-debug.js`) y `pnpm size`, luego `changeset publish` a npm y crea un GitHub Release/tag.
4. Después sigue la lista [After a release](https://github.com/clamstew/jods/blob/main/AGENTS.md#after-a-release) de `AGENTS.md`: las aplicaciones de ejemplo, las comprobaciones formales, los benchmarks y la documentación.

**Configuración única (npm + GitHub):**

- Prefiere [npm trusted publishing](https://docs.npmjs.com/trusted-publishers): en npmjs.com → paquete `jods` → Access → Trusted Publisher → GitHub Actions, con el repositorio `clamstew/jods` y el nombre de flujo `release.yml`.
- O añade un `NPM_TOKEN` de automatización clásico como secreto del repositorio (alternativa).
- GitHub → Settings → Actions → General → Workflow permissions: permite lectura y escritura (para que la action pueda abrir el PR Version Packages y crear releases).

# Regla de implementación de funciones de jods

Estás ayudando a añadir una función nueva a jods (JSON Dynamics System), una biblioteca de estado reactiva mínima. Cuando implementes una función nueva:

## Actualizaciones requeridas

1. Añadir la implementación núcleo en el directorio src/
2. Exportar la función desde src/index.ts
3. Añadir tipos e interfaces de TypeScript
4. Añadir pruebas en src/**tests**/
5. Actualizar README.md:
   - Sección Features
   - Sección API
   - Ejemplos (si procede)
   - Actualizar el roadmap
6. Añadir documentación:
   - Crear una página markdown dedicada para funciones significativas
   - Actualizar la referencia de la API
7. Añadir ejemplos en el directorio examples/
8. Para integración con frameworks:
   - Actualizar src/frameworks/ (si procede)

## Directrices de estilo

- Mantén la funcionalidad núcleo pequeña y enfocada
- Conserva cero dependencias
- Sigue los patrones existentes de reactividad
- Asegúrate de que los tipos sean exhaustivos
- Los ejemplos deben estar bien comentados
- Las pruebas deben cubrir casos límite

Consulta la maintainers-guide.md existente para ver todos los detalles.
