/**
 * Inicialización del mapa Leaflet, trazado de ruta y simulación por horario.
 */
(function initMap() {
    if (typeof L === 'undefined') {
        console.error('Leaflet (L) no está cargado.');
        return;
    }

    const mapContainer = document.getElementById('map');
    if (!mapContainer) {
        console.warn('Contenedor #map no encontrado en el DOM.');
        return;
    }

    const TECATE = [32.55837733324173, -116.62748688360031];
    const DEFAULT_ZOOM = 15;
    const ROUTE_COLOR = '#d90429';
    const SIMULATION_TICK_MS = 1000;
    const ONE_WAY_MINUTES = 40;
    const ONE_WAY_MS = ONE_WAY_MINUTES * 60 * 1000;
    const ROUND_TRIP_MS = ONE_WAY_MS * 2;

    const map = L.map('map', {
        center: TECATE,
        zoom: DEFAULT_ZOOM,
        zoomControl: true
    });

    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
        maxZoom: 19,
        attribution:
            '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a> colaboradores'
    }).addTo(map);

    const iconoCamion = L.divIcon({
        className: 'icono-personalizado',
        html: `<img src="assets/camion.svg" id="camion-rotacion" alt="Camión" style="width: 38px; height: 38px; display: block; transform-origin: center center; transition: transform 0.3s linear; filter: drop-shadow(0 3px 4px rgba(0,0,0,0.4));">`,
        iconSize: [38, 38],
        iconAnchor: [19, 19]
    });

    function crearIconoParada(rutaIcono) {
        const srcFinal = rutaIcono || 'assets/parada.svg';
        return L.divIcon({
            className: 'icono-personalizado',
            html: `<img src="${srcFinal}" alt="Parada" style="width: 50px; height: 50px; filter: drop-shadow(0 2px 3px rgba(0,0,0,0.35));">`,
            iconSize: [50, 50],
            iconAnchor: [15, 30],
            popupAnchor: [0, -30]
        });
    }

    /**
     * Crea un elemento seguro para el popup evitando inyección HTML.
     */
    function createPopupTitle(text) {
        const title = document.createElement('strong');
        title.textContent = text;
        return title;
    }

    /**
     * Precalcula los segmentos con distancia positiva y la distancia total de la ruta.
     */
    function buildRouteMetrics(points) {
        const segments = [];
        let totalDistance = 0;

        for (let i = 0; i < points.length - 1; i++) {
            const p1 = L.latLng(points[i]);
            const p2 = L.latLng(points[i + 1]);
            const dist = p1.distanceTo(p2);
            if (dist > 0) {
                segments.push({ p1, p2, dist });
                totalDistance += dist;
            }
        }

        return { segments, totalDistance };
    }

    let routePoints = [];
    const stopNames = [];

    if (typeof datosRuta !== 'undefined' && Array.isArray(datosRuta.features)) {
        L.geoJSON(datosRuta, {
            style: function (feature) {
                if (feature?.geometry?.type === 'LineString') {
                    return { color: ROUTE_COLOR, weight: 5, opacity: 0.85 };
                }
                return {};
            },
            pointToLayer: function (feature, latlng) {
                const nombreParada = feature.properties?.nombre || 'Parada';
                const rutaIcono = feature.properties?.icono;
                if (feature.properties?.tipo === 'parada') {
                    stopNames.push(nombreParada);
                }
                return L.marker(latlng, { icon: crearIconoParada(rutaIcono) })
                    .bindPopup(createPopupTitle(nombreParada));
            },
            onEachFeature: function (feature, layer) {
                if (feature?.geometry?.type === 'LineString' && routePoints.length === 0) {
                    routePoints = layer.getLatLngs();
                }
            }
        }).addTo(map);
    } else {
        console.warn('datosRuta no está definido o no es válido. Verifica que js/rutaData.js se cargue antes.');
    }

    const paradaInicio = stopNames[0] || 'Punto A';
    const paradaFin = stopNames[stopNames.length - 1] || 'Punto H';

    const routeMetrics = buildRouteMetrics(routePoints);

    window.mapInstance = map;
    window.puntosParaSimulacion = routePoints;

    const initialPosition = routePoints[0] || TECATE;
    const truckMarker = L.marker(initialPosition, {
        icon: iconoCamion,
        title: 'Unidad en ruta',
        zIndexOffset: 1000
    })
        .addTo(map)
        .bindPopup('<b>La Ruta</b><br>Unidad de transporte');

    let intervalId = null;

    /**
     * Convierte una cadena "HH:MM" (o "HH:MM:SS") en milisegundos para la fecha actual.
     */
    function parseTimeToTodayMs(timeStr) {
        if (typeof timeStr !== 'string') return null;
        const match = /^(\d{1,2}):(\d{2})(?::(\d{2}))?$/.exec(timeStr.trim());
        if (!match) return null;

        const hours = Number(match[1]);
        const minutes = Number(match[2]);
        const seconds = match[3] ? Number(match[3]) : 0;
        const isMidnightEnd = hours === 24 && minutes === 0 && seconds === 0;
        if (!isMidnightEnd && (hours < 0 || hours > 23 || minutes < 0 || minutes > 59 || seconds < 0 || seconds > 59)) {
            return null;
        }

        const now = new Date();
        return new Date(now.getFullYear(), now.getMonth(), now.getDate(), hours, minutes, seconds, 0).getTime();
    }

    /**
     * Calcula la posición interpolada y el segmento activo sobre la ruta
     * para un progreso entre 0 y 1.
     */
    function getPositionAndSegmentAtProgress(points, metrics, progress) {
        if (!points || points.length === 0) {
            return { position: TECATE, segment: null };
        }
        const firstSeg = metrics.segments[0] || null;
        const lastSeg = metrics.segments[metrics.segments.length - 1] || null;

        if (progress <= 0 || metrics.totalDistance <= 0) {
            return { position: points[0], segment: firstSeg };
        }
        if (progress >= 1) {
            return { position: points[points.length - 1], segment: lastSeg };
        }

        const targetDistance = metrics.totalDistance * progress;
        let accumulated = 0;

        for (const seg of metrics.segments) {
            if (accumulated + seg.dist >= targetDistance) {
                const ratio = (targetDistance - accumulated) / seg.dist;
                const lat = seg.p1.lat + (seg.p2.lat - seg.p1.lat) * ratio;
                const lng = seg.p1.lng + (seg.p2.lng - seg.p1.lng) * ratio;
                return { position: [lat, lng], segment: seg };
            }
            accumulated += seg.dist;
        }

        return { position: points[points.length - 1], segment: lastSeg };
    }

    /**
     * Calcula la transformación CSS para orientar el camión hacia el punto destino.
     * La imagen original apunta hacia la derecha (Este); al ir hacia la izquierda (Oeste)
     * se voltea horizontalmente (scaleX(-1)) para evitar que quede de cabeza.
     */
    function getTruckTransform(from, to) {
        if (!from || !to) return 'scaleX(1) rotate(0deg)';

        const cosLat = Math.cos(((from.lat + to.lat) / 2) * (Math.PI / 180));
        const dx = (to.lng - from.lng) * cosLat; // +x = derecha (Este)
        const dy = -(to.lat - from.lat);         // +y = abajo (Sur), -y = arriba (Norte)

        if (dx === 0 && dy === 0) return 'scaleX(1) rotate(0deg)';

        const flipX = dx < 0 ? -1 : 1;
        const angleDeg = (Math.atan2(dy, Math.abs(dx)) * 180) / Math.PI;
        return `scaleX(${flipX}) rotate(${angleDeg.toFixed(1)}deg)`;
    }

    /**
     * Aplica la rotación al icono del camión según el segmento y sentido actual.
     */
    function updateTruckOrientation(segment, sentido) {
        if (!segment) return;
        const iconEl =
            (typeof truckMarker.getElement === 'function'
                ? truckMarker.getElement()?.querySelector('#camion-rotacion')
                : null) || document.getElementById('camion-rotacion');

        if (!iconEl) return;

        const from = sentido === 'vuelta' ? segment.p2 : segment.p1;
        const to = sentido === 'vuelta' ? segment.p1 : segment.p2;
        iconEl.style.transform = getTruckTransform(from, to);
    }

    if (routeMetrics.segments.length > 0) {
        updateTruckOrientation(routeMetrics.segments[0], 'ida');
    }

    function createTruckPopup(detalle) {
        const container = document.createElement('div');
        const title = document.createElement('strong');
        title.textContent = 'La Ruta';
        const br = document.createElement('br');
        const text = document.createTextNode(detalle || 'Unidad de transporte');
        container.append(title, br, text);
        return container;
    }

    /**
     * Calcula el estado y progreso del camión en ciclos continuos de ida y vuelta:
     * 40 min de A -> H (progresoRuta: 0 -> 1) y 40 min de H -> A (progresoRuta: 1 -> 0).
     */
    function calcularEstadoRecorrido(ahoraMs, inicioMs, finMs) {
        if (ahoraMs < inicioMs) {
            return {
                estado: 'espera',
                sentido: 'ida',
                progresoRuta: 0,
                progresoTramo: 0,
                minutosRestantesTramo: ONE_WAY_MINUTES
            };
        }

        if (ahoraMs >= finMs) {
            const duracionTotalMs = finMs - inicioMs;
            const tiempoEnCicloFin = duracionTotalMs % ROUND_TRIP_MS;
            const terminoEnIda = tiempoEnCicloFin <= ONE_WAY_MS;
            const progresoRutaFin = terminoEnIda
                ? tiempoEnCicloFin / ONE_WAY_MS
                : 1 - (tiempoEnCicloFin - ONE_WAY_MS) / ONE_WAY_MS;

            return {
                estado: 'finalizado',
                sentido: terminoEnIda ? 'ida' : 'vuelta',
                progresoRuta: progresoRutaFin,
                progresoTramo: 1,
                minutosRestantesTramo: 0
            };
        }

        const transcurridoMs = ahoraMs - inicioMs;
        const tiempoEnCicloMs = transcurridoMs % ROUND_TRIP_MS;
        const esIda = tiempoEnCicloMs < ONE_WAY_MS;

        if (esIda) {
            const progresoTramo = tiempoEnCicloMs / ONE_WAY_MS;
            const minutosRestantesTramo = Math.max(1, Math.ceil((ONE_WAY_MS - tiempoEnCicloMs) / 60000));
            return {
                estado: 'en_ruta',
                sentido: 'ida',
                progresoRuta: progresoTramo,
                progresoTramo,
                minutosRestantesTramo
            };
        }

        const tiempoEnVueltaMs = tiempoEnCicloMs - ONE_WAY_MS;
        const progresoTramo = tiempoEnVueltaMs / ONE_WAY_MS;
        const minutosRestantesTramo = Math.max(1, Math.ceil((ONE_WAY_MS - tiempoEnVueltaMs) / 60000));
        return {
            estado: 'en_ruta',
            sentido: 'vuelta',
            progresoRuta: 1 - progresoTramo,
            progresoTramo,
            minutosRestantesTramo
        };
    }

    function stopSimulation() {
        if (intervalId !== null) {
            clearInterval(intervalId);
            intervalId = null;
        }
    }

    function iniciarSimulacionHorario(options = {}) {
        const { panToTruck = true } = options;
        const inputInicio = document.getElementById('horaInicio');
        const inputFin = document.getElementById('horaFin');
        const estadoEl = document.getElementById('estadoRuta');

        if (routePoints.length < 2 || routeMetrics.totalDistance <= 0) {
            stopSimulation();
            if (estadoEl) estadoEl.textContent = 'No hay datos válidos de ruta cargados.';
            return;
        }

        const horaInicioStr = inputInicio?.value || '';
        const horaFinStr = inputFin?.value || '';
        const inicioMs = parseTimeToTodayMs(horaInicioStr);
        const finMs = parseTimeToTodayMs(horaFinStr);

        if (inicioMs === null || finMs === null || finMs <= inicioMs) {
            stopSimulation();
            if (estadoEl) estadoEl.textContent = 'Revisa que la hora de fin sea mayor a la de inicio.';
            return;
        }

        stopSimulation();

        const tick = (shouldPan = false) => {
            const ahoraMs = Date.now();
            const recorrido = calcularEstadoRecorrido(ahoraMs, inicioMs, finMs);
            const { position: pos, segment } = getPositionAndSegmentAtProgress(
                routePoints,
                routeMetrics,
                recorrido.progresoRuta
            );
            truckMarker.setLatLng(pos);
            updateTruckOrientation(segment, recorrido.sentido);

            if (shouldPan) {
                map.panTo(pos, { animate: true });
            }

            if (recorrido.estado === 'espera') {
                const msg = `En espera de inicio (${horaInicioStr} - ${horaFinStr})`;
                if (estadoEl) estadoEl.textContent = msg;
                truckMarker.setPopupContent(createTruckPopup(`Inicia a las ${horaInicioStr}`));
            } else if (recorrido.estado === 'finalizado') {
                const msg = `Horario finalizado (${horaInicioStr} - ${horaFinStr})`;
                if (estadoEl) estadoEl.textContent = msg;
                truckMarker.setPopupContent(createTruckPopup('Fuera de horario de servicio'));
                stopSimulation();
            } else {
                const porcentaje = Math.round(recorrido.progresoTramo * 100);
                const tramoTexto = recorrido.sentido === 'ida'
                    ? `Ida: ${paradaInicio} → ${paradaFin}`
                    : `Vuelta: ${paradaFin} → ${paradaInicio}`;
                if (estadoEl) {
                    estadoEl.textContent = `${tramoTexto} (${porcentaje}%) · ~${recorrido.minutosRestantesTramo} min restantes`;
                }
                truckMarker.setPopupContent(createTruckPopup(`${tramoTexto} (${porcentaje}%)`));
            }
        };

        tick(panToTruck);
        if (Date.now() < finMs) {
            intervalId = setInterval(() => tick(false), SIMULATION_TICK_MS);
        }
    }

    window.iniciarSimulacionHorario = iniciarSimulacionHorario;
    window.calcularEstadoRecorrido = calcularEstadoRecorrido;
    window.getTruckTransform = getTruckTransform;

    // Delegación de eventos porque sidebar.html se carga de forma asíncrona
    const sidebarContainer = document.getElementById('sidebar-container') || document;
    sidebarContainer.addEventListener('submit', (event) => {
        if (event.target.matches('#formHorario')) {
            event.preventDefault();
            iniciarSimulacionHorario({ panToTruck: true });
        }
    });
})();