# La Ruta

Aplicación web interactiva para la visualización de rutas de transporte público en Tecate, B.C., desarrollada con una arquitectura modular y diseño responsivo para dispositivos móviles y de escritorio.

## Características

- **Diseño Responsivo**: Cabecera fluida con ajuste tipográfico mediante `clamp()` y barra lateral deslizable (`sidebar.html`) que se colapsa por completo en escritorio y se despliega como menú lateral en dispositivos móviles.
- **Visualizador Cartográfico Funcional (Leaflet)**: Integración con [Leaflet 1.9.4](https://leafletjs.com/) utilizando teselas libres de OpenStreetMap (sin claves de API), centrado en Tecate, B.C. (zoom `15`), con trazado de ruta y marcadores interactivos en cada parada.
- **Trazado y Paradas en GeoJSON**: Definición de la ruta (`LineString` de 59 puntos) y sus 8 paradas con nombre (`Clinica No 39`, `Oxxo Bondad`, `Juarez`, `Soriana`, `CFE`, `Plaza las Ventas`, `Walmart` y `Valle Verde`) en `js/rutaData.js`.
- **Simulación en Tiempo Real (Ida y Vuelta)**: Seguimiento continuo sincronizado con la hora actual dentro del horario operativo configurado en `sidebar.html` mediante campos de hora exacta (`input[type="time"]`, `06:00`–`20:00` por defecto, permitiendo minutos exactos como `06:15`). El camión recorre ciclos de **80 minutos** (**40 min de ida** `Clinica No 39 → Valle Verde` y **40 min de vuelta** `Valle Verde → Clinica No 39`), inicia automáticamente al cargar la aplicación, centra el mapa suavemente (`map.panTo`) al aplicar un nuevo horario y muestra en `#estadoRuta` y en su popup el sentido, porcentaje del tramo y tiempo restante estimado.
- **Orientación Dinámica del Camión**: Rotación automática del icono (`assets/camion.svg`) alineada con el ángulo geográfico real del segmento activo tanto de ida como de vuelta, combinando inversión horizontal (`scaleX`) y rotación (`rotate`) para mantener el vehículo siempre derecho (con las llantas hacia abajo).
- **Recursos Gráficos Vectoriales**: Logotipo de cabecera (`assets/la-calabaza.svg`), icono de camión (`assets/camion.svg`) e ilustraciones SVG individuales para cada parada en `assets/`.
- **Arquitectura Modular**: Separación de componentes con HTML5 semántico, Bootstrap 5.3.8, Bootstrap Icons 1.11.3, CSS personalizado con variables y JavaScript vanilla.
- **Sincronización Dinámica**: Redimensionamiento automático del lienzo del mapa (`map.invalidateSize()`) al expandir o colapsar el panel lateral.

## Estructura del Proyecto

```text
La-Ruta/
├── index.html               # Estructura principal de la aplicación (HTML5 semántico)
├── sidebar.html             # Panel lateral modular con campos de hora exacta (06:00–20:00 por defecto)
├── README.md                # Documentación del proyecto
├── assets/                  # Recursos gráficos vectoriales (SVG)
│   ├── la-calabaza.svg      # Logotipo de la cabecera
│   ├── camion.svg           # Icono vectorial de la unidad de transporte
│   ├── bondad.svg           # Imagen de parada: Oxxo Bondad
│   ├── cfe.svg              # Imagen de parada: CFE
│   ├── clinica39.svg        # Imagen de parada: Clinica No 39
│   ├── juarez.svg           # Imagen de parada: Juarez
│   ├── plaza_ventas.svg     # Imagen de parada: Plaza las Ventas
│   ├── soriana.svg          # Imagen de parada: Soriana
│   ├── valle_verde.svg      # Imagen de parada: Valle Verde
│   └── walmart.svg          # Imagen de parada: Walmart
├── css/
│   ├── bootstrap.min.css    # Framework Bootstrap 5.3.8
│   └── styles.css           # Estilos personalizados, variables y diseño responsivo
└── js/
    ├── map.js               # Mapa Leaflet, ciclos de 40 min (ida/vuelta) y rotación dinámica del camión
    ├── rutaData.js          # Datos GeoJSON de la ruta (LineString) y paradas (Point)
    └── script.js            # Carga asíncrona del sidebar, arranque automático y eventos UI
```

## Ejecución Local

Para probar la aplicación en tu entorno local con soporte completo para carga asíncrona de componentes (`fetch`):

1. **Con extensión Live Server (VS Code / Antigravity IDE)**:
   - Haz clic derecho en `index.html` y selecciona **Open with Live Server**.

2. **Con Python**:
   ```bash
   python -m http.server 8000
   ```
   Luego abre tu navegador en `http://localhost:8000`.
