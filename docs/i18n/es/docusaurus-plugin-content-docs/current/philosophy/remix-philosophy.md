---
title: La filosofía detrás de Remixing Remix
description: Cómo jods aporta convenciones al estilo Rails a Remix para una experiencia full-stack más fluida
sidebar_position: 3
---

# La filosofía detrás de Remixing Remix

## Una breve historia de los patrones de desarrollo web

La evolución del desarrollo web nos ha llevado por varios paradigmas:

1. **Renderizado tradicional en el servidor** - PHP, Rails, Django (años 2000)

   - El servidor generaba todo el HTML
   - Los formularios se enviaban a endpoints que devolvían páginas nuevas
   - Modelo mental simple con un flujo de datos claro

2. **Revolución SPA del lado del cliente** (años 2010)

   - Los frameworks de JavaScript asumieron el renderizado
   - Obtención de datos basada en APIs
   - UX potente, pero gestión de estado compleja
   - A menudo desconectada de la lógica del servidor

3. **El retorno de Remix a los principios del servidor** (años 2020)
   - Recuperó los formularios y la mejora progresiva
   - Renderizado del lado del servidor con hidratación en el cliente
   - Enrutamiento anidado con carga de datos
   - Modelo mental simplificado con límites claros

## Dónde encaja jods: Remixing the Remix

Remix reintrodujo muchos de los beneficios del renderizado tradicional del lado del servidor sin perder las capacidades modernas del frontend. Pero vimos la oportunidad de ir más lejos al añadir principios al estilo Rails de "convención sobre configuración":

### La filosofía de Rails aplicada a Remix

[Ruby on Rails](https://rubyonrails.org/) revolucionó el desarrollo web con su enfoque opinado y su énfasis en la felicidad del desarrollador. Entre sus principios clave estaban:

- **Convención sobre configuración** - Valores por defecto sensatos que "simplemente funcionan"
- **No te repitas (DRY)** - Minimiza la redundancia en tu código
- **Patrón Active Record** - Modelos que saben cómo persistirse

jods lleva estos principios a Remix a través de:

1. **Objetos duraderos y reutilizables**

   - El estado del servidor y del cliente unificado en un solo modelo
   - Objetos que saben hidratarse, persistirse y validarse
   - Sincronizados automáticamente en todo el stack

2. **Capa de datos declarativa**

   - Define tu modelo de datos una vez y úsalo en todas partes
   - Seguro en tipos en toda la aplicación
   - Acciones implícitas que no requieren manejadores manuales

3. **Manejo de formularios basado en convenciones**
   - Formularios que despachan automáticamente a las acciones correctas
   - Validación integrada con esquemas de Zod
   - Mejora progresiva que funciona con o sin JavaScript

## Lo mejor de todos los mundos

jods busca combinar:

- El enfoque server-first de Remix y el enrutamiento anidado
- La filosofía de convención sobre configuración de Rails
- El tipado fuerte y la experiencia de desarrollo de TypeScript moderno
- El modelo de componentes de React y las capacidades del lado del cliente

El resultado es una experiencia de desarrollo que resulta familiar a quienes recuerdan la simplicidad del desarrollo con Rails/PHP, y a la vez está plenamente equipada para los requisitos de las aplicaciones modernas.

## Primeros pasos con Remix sobre jods

Si estás listo para probar este enfoque unificado:

- [Guía de integración con Remix](/remix)
- [Visión general de la integración con Remix](/remix)
- [Patrones habituales de Remix](/remix/common-patterns)
