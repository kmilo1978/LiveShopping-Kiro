---
name: "Mi tienda — Sistema monocromático de Live Shopping"
description: "Sistema de diseño monocromático de alta claridad inspirado en herramientas administrativas limpias para comercio en video."
---

## Overview

Este sistema de diseño define la identidad visual monocromática de **Mi tienda**, una aplicación web adaptable de venta en video (*live shopping*) para una tienda de ropa colombiana. Su personalidad es sobria, editorial y funcional: prioriza la claridad operativa para el vendedor y una experiencia sin distracciones para el comprador móvil.

Se adopta un estilo **Minimalista de Alto Contraste** sobre tema claro: superficies blancas definidas por bordes finos de 1 px sobre un lienzo gris neutro, tipografía geométrica limpia y ausencia total de colores de acento. La fotografía editorial de prendas en escala de grises protagoniza el catálogo y la sala de video.

## Colors

La paleta es estrictamente monocromática, sin colores de acento. Los estados y la jerarquía se comunican mediante contraste tonal, bordes, peso tipográfico e iconos lineales acompañados de texto.

- **Canvas (`#F6F6F6`):** Fondo general del panel administrativo.
- **Surface (`#FFFFFF`):** Tarjetas, tablas, barra superior, barra lateral y hojas inferiores.
- **Primary / On-Surface (`#141414`):** Acción principal negra dominante y texto principal.
- **On-Surface-Variant (`#565656`):** Metadatos, etiquetas secundarias y texto de apoyo.
- **Secondary / Surface-Container (`#EBEBEB`):** Fondo de elementos seleccionados y estados activos en navegación.
- **Outline (`#E3E3E3`):** Divisores horizontales y bordes de 1 px.
- **Video Scrim & On-Video:** Controles blancos (`#FFFFFF`) sobre fondo negro translúcido (`#141414` con opacidad) para asegurar legibilidad sobre video vertical.

```yaml
colors:
  canvas: "#F6F6F6"
  surface: "#FFFFFF"
  on-surface: "#141414"
  on-surface-variant: "#565656"
  primary: "#141414"
  on-primary: "#FFFFFF"
  secondary: "#EBEBEB"
  on-secondary: "#141414"
  surface-container: "#EBEBEB"
  outline: "#E3E3E3"
  outline-strong: "#141414"
  video-scrim: "#141414"
  on-video: "#FFFFFF"
```

## Typography

Se utiliza **Inter** en toda la aplicación para garantizar legibilidad en tablas administrativas y controles móviles. Se prohíben las mayúsculas sostenidas y los pesos ultrafinos (menores a 400). Todos los precios en pesos colombianos (COP) y las marcas de tiempo deben usar cifras tabulares (`tabular-nums`).

```yaml
typography:
  headline-lg:
    fontFamily: "Inter"
    fontSize: 26px
    fontWeight: 600
    lineHeight: 32px
    letterSpacing: -0.02em
  title-md:
    fontFamily: "Inter"
    fontSize: 18px
    fontWeight: 600
    lineHeight: 24px
    letterSpacing: -0.01em
  body-md:
    fontFamily: "Inter"
    fontSize: 14px
    fontWeight: 400
    lineHeight: 20px
  body-md-mobile:
    fontFamily: "Inter"
    fontSize: 16px
    fontWeight: 400
    lineHeight: 24px
  label-lg:
    fontFamily: "Inter"
    fontSize: 14px
    fontWeight: 500
    lineHeight: 20px
  label-md:
    fontFamily: "Inter"
    fontSize: 13px
    fontWeight: 500
    lineHeight: 18px
  label-sm:
    fontFamily: "Inter"
    fontSize: 13px
    fontWeight: 400
    lineHeight: 18px
```

## Layout & Spacing

El panel de escritorio utiliza una estructura fija de barra lateral de 224 px, cabecera de 60 px y área de contenido centrada hasta 1120 px de ancho con márgenes de 32 px. En móvil, las tablas se transforman en listas compactas sin desplazamiento horizontal y los controles táctiles miden al menos 44 × 44 px. La sala de compra móvil ocupa el alto completo de pantalla sin menús administrativos.

```yaml
spacing:
  xs: 4px
  sm: 8px
  md: 12px
  lg: 16px
  xl: 24px
  2xl: 32px
```

## Elevation & Depth

Se utiliza un enfoque plano con **bordes finos de 1 px** (`#E3E3E3`) para delimitar contenedores y filas de tabla sobre el lienzo `#F6F6F6`. Las sombras tenues se reservan exclusivamente para capas flotantes (hojas inferiores, menús desplegables o diálogos). El foco de teclado se indica con un contorno negro de 2 px y separación blanca de 2 px (`ring-2 ring-outline-strong ring-offset-2 ring-offset-surface`).

## Shapes

Radios consistentes según la jerarquía del componente: 8 px para botones e insumos, 12 px para tarjetas y tablas, y 20 px únicamente en las esquinas superiores de paneles u hojas inferiores.

```yaml
rounded:
  DEFAULT: 8px
  button: 8px
  card: 12px
  sheet: 20px
  full: 9999px
```

## Motion & Micro-interaction

Las transiciones son sobrias y breves, animando únicamente `opacity`, `transform` y color. Se respeta `prefers-reduced-motion` en toda la interfaz.

```yaml
motion:
  state-change:
    duration: 100ms
    delay: 0ms
    timingFunction: ease-out
  surface-enter:
    duration: 200ms
    delay: 0ms
    timingFunction: cubic-bezier(0.2, 0, 0, 1)
  surface-exit:
    duration: 150ms
    delay: 0ms
    timingFunction: cubic-bezier(0.3, 0, 1, 1)
```

## Voice & Content Strategy

- **Idioma y tono:** Español claro, directo y cercano, propio de comercio colombiano. Sin anglicismos innecesarios ni jerga técnica.
- **Capitalización:** Tipo oración (*sentence case*) en títulos, botones, pestañas y encabezados de tabla. Nunca todo en mayúsculas.
- **Estados con icono y texto:** «En vivo» con ondas, «Programada» con reloj, «Finalizada» con verificación, «Borrador» con edición/nota, «Error» con triángulo y explicación.
- **Precios y horas:** Pesos colombianos con punto de miles y sin decimales (`$69.900`, `$99.900`, `$39.900`). Horas en formato local (`7:00 p. m.`).
- **Acciones:** Una sola acción negra dominante por contexto; acciones secundarias con borde o enlace. Todas las acciones importantes permanecen visibles sin depender de *hover* ni menús ocultos.

## Components

Component implementations live as individual HTML sticker sheet files in
`components/`. Each file contains the canonical, styled HTML components with
`<!-- COMPONENT: name -->` comment markers. Read each file before use.

- **Badge** → `@components/badge.html` — `badge-numeric`, `badge-dot`
- **Button** → `@components/button.html` — `button-primary`, `button-icon`, `button-with-icon`
- **Card** → `@components/card.html` — `card-elevated`, `card-action`, `card-interactive`, `card-interactive-2`
- **Table** → `@components/table.html` — `table-standard`, `table-interactive`, `table-selectable`
- **Tabs** → `@components/tabs.html` — `tabs-horizontal`, `tabs-with-icon`
