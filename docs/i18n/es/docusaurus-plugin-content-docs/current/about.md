---
sidebar_position: 1
title: Acerca de jods
description: Historia y motivación detrás de la biblioteca jods
---

# ✨ Acerca de jods

**jods (JavaScript Object Dynamics System)** es una biblioteca de estado reactiva, divertida e intuitiva que da vida a los objetos JavaScript. Prioriza la simplicidad y la composabilidad, y ofrece potentes capacidades de gestión de estado.
    10|
🤔 ¿Qué es un [sistema de dinámicas](./dynamics-system)?

## 🧭 Filosofía central

jods se construyó sobre unas pocas creencias fundamentales:

1. **🔍 La simplicidad importa**: la gestión de estado no debería exigir modelos mentales complejos
2. **🖋️ Manipulación directa**: mutar el estado de forma directa es intuitivo y sencillo
3. **🌐 Independiente de frameworks**: la reactividad del núcleo debería funcionar sin dependencias de framework
4. **🧩 Composición frente a configuración**: combina piezas pequeñas y enfocadas en lugar de patrones monolíticos
5. **☁️ Cero dependencias**: mantener la biblioteca pequeña y enfocada

## 🐧 Filosofía Unix

jods se inspira en la filosofía clásica de Unix: **"hacer una cosa y hacerla bien."** Cada función de la biblioteca tiene un único propósito, bien definido:

- **`store()`** - Crea un store reactivo, nada más
- **`onUpdate()`** - Se suscribe a los cambios, nada más
- **`computed()`** - Deriva valores de forma reactiva, nada más
- **`json()`** - Serializa una instantánea, nada más
- **`diff()`** - Compara dos estados, nada más

Como los comandos Unix que se pueden encadenar para construir flujos de trabajo potentes, las funciones mínimas de jods se componen con elegancia y permiten soluciones de gestión de estado sofisticadas sin abstracciones innecesarias.

Este enfoque hace que jods sea a la vez ligero y potente: puedes construir exactamente lo que necesitas sin cargar con funciones que no quieres. También suaviza mucho la curva de aprendizaje, porque cada función es fácil de entender por sí sola.

Esto es también lo que hace tan potentes todas nuestras integraciones con frameworks. Cada integración (React, Preact, Remix) usa solo lo que necesita de la biblioteca núcleo, y nada más. Así se logran implementaciones ligeras y enfocadas que encajan con los patrones y paradigmas de cada framework.

## 📜 Historia

jods fue creado por [clamstew](https://github.com/clamstew) a principios de 2025. Lo que empezó como el registro de un nombre en npm (😅) se convirtió enseguida en una biblioteca de estado reactiva con todas las funciones, que incorpora ideas de varios enfoques de gestión de estado (🤯):

- 🔄 La reactividad basada en proxies de Vue
- 🧠 La simplicidad de la API de Zustand
- ⚡ Las actualizaciones de grano fino de los sistemas basados en señales
- 🚀 Las capacidades de integración con el servidor de Remix

El proyecto pasó del concepto a la implementación en menos de dos semanas. La incorporación de las integraciones con React, Preact y Remix mostró la versatilidad del sistema reactivo núcleo. El desarrollo se aceleró con un uso reflexivo de herramientas de IA como los LLM y Cursor, manteniendo al mismo tiempo altos estándares de calidad del código y de experiencia de desarrollo.

## 🤔 ¿Por qué otra biblioteca de estado?

Con tantas opciones de gestión de estado disponibles, quizá te preguntes por qué hacía falta jods. La respuesta está en su combinación única de funciones:

- 📷 **Instantáneas JSON**: soporte de primera clase para obtener instantáneas serializables
- 🧮 **Valores calculados**: soporte integrado para propiedades calculadas reactivas
- ✏️ **Mutaciones directas**: no hace falta acciones, reductores ni patrones inmutables
- 🔌 **Integración con frameworks**: integraciones profundas con React, Preact y Remix
- ⚡ **Reactividad de grano fino**: seguimiento basado en señales para un rendimiento óptimo
- 🌉 **Servidor + cliente**: cierra la brecha entre el estado del servidor y el del cliente

Para quienes usan Remix en particular, jods ofrece un enfoque orientado a modelos que combina validación de esquema, carga de datos en el servidor, manejo de formularios y reactividad en el cliente en un paquete cohesivo.

[Mira cómo se compara jods con otras bibliotecas de gestión de estado →](/comparison)

## 🤝 Contribuir

¡jods está abierto a contribuciones! Consulta nuestras [directrices de contribución](https://github.com/clamstew/jods/blob/main/CONTRIBUTING.md) para empezar.

## 👨‍💻 Creador

**clamstew** es un desarrollador de software apasionado por crear experiencias de desarrollo intuitivas.

<div className="social-links">
  <a href="https://github.com/clamstew" target="_blank" rel="noopener noreferrer" className="social-link github-link">
    <span className="social-icon github-icon">
      <svg xmlns="http://www.w3.org/2000/svg" width="1em" height="1em" viewBox="0 0 256 250" preserveAspectRatio="xMidYMid" style={{color: 'var(--ifm-color-primary)'}}><path fill="currentColor" d="M128.001 0C57.317 0 0 57.307 0 128.001c0 56.554 36.676 104.535 87.535 121.46 6.397 1.185 8.746-2.777 8.746-6.158 0-3.052-.12-13.135-.174-23.83-35.61 7.742-43.124-15.103-43.124-15.103-5.823-14.795-14.213-18.73-14.213-18.73-11.613-7.944.876-7.78.876-7.78 12.853.902 19.621 13.19 19.621 13.19 11.417 19.568 29.945 13.911 37.249 10.64 1.149-8.272 4.466-13.92 8.127-17.116-28.431-3.236-58.318-14.212-58.318-63.258 0-13.975 5-25.394 13.188-34.358-1.329-3.224-5.71-16.242 1.24-33.874 0 0 10.749-3.44 35.21 13.121 10.21-2.836 21.16-4.258 32.038-4.307 10.878.049 21.837 1.47 32.066 4.307 24.431-16.56 35.165-13.12 35.165-13.12 6.967 17.63 2.584 30.65 1.255 33.873 8.207 8.964 13.173 20.383 13.173 34.358 0 49.163-29.944 59.988-58.447 63.157 4.591 3.972 8.682 11.762 8.682 23.704 0 17.126-.148 30.91-.148 35.126 0 3.407 2.304 7.398 8.792 6.14C219.37 232.5 256 184.537 256 128.002 256 57.307 198.691 0 128.001 0Zm-80.06 182.34c-.282.636-1.283.827-2.194.39-.929-.417-1.45-1.284-1.15-1.922.276-.655 1.279-.838 2.205-.399.93.418 1.46 1.293 1.139 1.931Zm6.296 5.618c-.61.566-1.804.303-2.614-.591-.837-.892-.994-2.086-.375-2.66.63-.566 1.787-.301 2.626.591.838.903 1 2.088.363 2.66Zm4.32 7.188c-.785.545-2.067.034-2.86-1.104-.784-1.138-.784-2.503.017-3.05.795-.547 2.058-.055 2.861 1.075.782 1.157.782 2.522-.019 3.08Zm7.304 8.325c-.701.774-2.196.566-3.29-.49-1.119-1.032-1.43-2.496-.726-3.27.71-.776 2.213-.558 3.315.49 1.11 1.03 1.45 2.505.701 3.27Zm9.442 2.81c-.31 1.003-1.75 1.459-3.199 1.033-1.448-.439-2.395-1.613-2.103-2.626.301-1.01 1.747-1.484 3.207-1.028 1.446.436 2.396 1.602 2.095 2.622Zm10.744 1.193c.036 1.055-1.193 1.93-2.715 1.95-1.53.034-2.769-.82-2.786-1.86 0-1.065 1.202-1.932 2.733-1.958 1.522-.03 2.768.818 2.768 1.868Zm10.555-.405c.182 1.03-.875 2.088-2.387 2.37-1.485.271-2.861-.365-3.05-1.386-.184-1.056.893-2.114 2.376-2.387 1.514-.263 2.868.356 3.061 1.403Z"></path></svg>
    </span>
    <span>GitHub</span>
  </a>
  
  <a href="https://x.com/clay_stewart" target="_blank" rel="noopener noreferrer" className="social-link">
    <span className="social-icon">𝕏</span>
    <span>X / Twitter</span>
  </a>
  
  <a href="https://www.linkedin.com/in/claystewart/" target="_blank" rel="noopener noreferrer" className="social-link">
    <span className="social-icon">🔗</span>
    <span>LinkedIn</span>
  </a>
</div>

<style jsx>{`
  .social-links {
    display: flex;
    flex-wrap: wrap;
    gap: 16px;
    margin-top: 20px;
  }
  
  .social-link {
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 8px 16px;
    border-radius: 8px;
    text-decoration: none !important;
    transition: all 0.3s ease;
    font-weight: 500;
    color: var(--ifm-font-color-base);
    background-color: var(--ifm-color-emphasis-100);
  }
  
  .social-link:hover {
    transform: translateY(-2px);
    box-shadow: 0 4px 8px rgba(0, 0, 0, 0.1);
  }

  html[data-theme='dark'] .social-link {
    background-color: var(--ifm-color-emphasis-200);
  }
  
  html[data-theme='dark'] .social-link:hover {
    background-color: var(--ifm-color-emphasis-300);
  }
  
  .social-icon {
    font-size: 1.5rem;
    display: flex;
    align-items: center;
  }
  
  .github-icon svg {
    color: var(--ifm-color-primary);
  }
  
  .github-link:hover .github-icon svg {
    color: #333;
  }
  
  html[data-theme='dark'] .github-link:hover .github-icon svg {
    color: #fff;
  }
`}</style>
