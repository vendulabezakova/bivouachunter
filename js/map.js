const map = L.map('map', { zoomControl: true });

// Výchozí pohled, když geolokace selže nebo ji uživatel odmítne: Beskydy
const FALLBACK_VIEW = { center: [49.50, 18.30], zoom: 11 };

L.tileLayer(`https://api.mapy.cz/v1/maptiles/outdoor/256/{z}/{x}/{y}?apikey=${MAPY_CZ_API_KEY}`, {
    attribution: '<a href="https://api.mapy.cz/copyright" target="_blank">© Mapy.cz</a>',
    minZoom: 0,
    maxZoom: 19,
}).addTo(map);

// Místa (přístřešky, voda, kempy, horská služba) pocházejí z OpenStreetMap
map.attributionControl.addAttribution(
    '<a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">© přispěvatelé OpenStreetMap</a> (ODbL)'
);

// =====================
// HELPERS
// =====================

function isMobile() {
    return window.innerWidth <= 768;
}

// Bezpečné přidání/odebrání třídy — element nemusí existovat
function setClass(id, cls, add) {
    const el = document.getElementById(id);
    if (el) el.classList[add ? 'add' : 'remove'](cls);
}

// Krátká nenápadná hláška dole uprostřed mapy
function showToast(html) {
    const msg = document.createElement('div');
    msg.className = 'toast';
    msg.setAttribute('role', 'status');
    msg.innerHTML = html;
    document.body.appendChild(msg);
    setTimeout(() => msg.remove(), 3500);
}

// =====================
// VRSTVY
// =====================

function toggleLayers() {
    const dropdown = document.getElementById('layersDropdown');
    if (!dropdown) return;
    if (dropdown.classList.contains('open')) {
        closeLayers();
    } else {
        if (typeof closePlacesPanel === 'function') closePlacesPanel();
        dropdown.classList.add('open');
        setClass('overlay', 'open', true);
        document.querySelectorAll('[data-layers-btn]').forEach(b => b.setAttribute('aria-expanded', 'true'));
    }
}

function closeLayers() {
    setClass('layersDropdown', 'open', false);
    setClass('overlay', 'open', false);
    document.querySelectorAll('[data-layers-btn]').forEach(b => b.setAttribute('aria-expanded', 'false'));
}

const topoLayer = L.tileLayer('https://{s}.tile.opentopomap.org/{z}/{x}/{y}.png', {
    attribution: '© OpenTopoMap (CC-BY-SA)',
    maxZoom: 17,
    opacity: 0.6
});

function toggleLayer(name) {
    if (name === 'topo') {
        map.hasLayer(topoLayer) ? map.removeLayer(topoLayer) : map.addLayer(topoLayer);
    }
    if (name === 'mine' && typeof setMyPlacesVisible === 'function') {
        setMyPlacesVisible(!map.hasLayer(myPlacesLayer));
    }
    if (name === 'rescue') {
        // Stejný přepínač jako chip „Horská služba“ (js/explore.js)
        setTypeEnabled('rescue', !enabledTypes.has('rescue'));
    }
}

// =====================
// GEOLOKACE
// =====================

let userLatLng = null;   // poloha uživatele, pokud ji prohlížeč dal
let userMarker = null;

function setUserLocation(latlng) {
    userLatLng = latlng;
    if (!userMarker) {
        userMarker = L.circleMarker(latlng, {
            radius: 10,
            fillColor: '#c1603a',
            color: '#faeee8',
            weight: 2,
            opacity: 1,
            fillOpacity: 0.9
        }).addTo(map);
        userMarker.bindPopup(`${icon('current-location', 'icon-inline')} Jsi tady`);
    } else {
        userMarker.setLatLng(latlng);
    }
    if (typeof updatePoiList === 'function') updatePoiList();
}

// Tlačítko „Moje poloha“: přesune mapu na polohu, chybu ukáže nenápadně (bez alertu)
function locateUser() {
    if (!navigator.geolocation) {
        showToast('Tvůj prohlížeč nepodporuje zjištění polohy.');
        return;
    }
    navigator.geolocation.getCurrentPosition(
        function(position) {
            const latlng = L.latLng(position.coords.latitude, position.coords.longitude);
            setUserLocation(latlng);
            map.setView(latlng, 13);
            userMarker.openPopup();
        },
        function() {
            showToast('Nepodařilo se zjistit tvou polohu. Zkontroluj nastavení prohlížeče.');
        }
    );
}

// =====================
// ZNAČKY A SHLUKY
// =====================

const OPEN_METEO_URL = 'https://api.open-meteo.com/v1/forecast';

const POI_TYPES = {
    water:   { label: 'Zdroj vody',            short: 'Voda',          color: '#3b8de0', icon: 'droplet' },
    shelter: { label: 'Přístřešek',            short: 'Přístřešek',    color: '#e0a030', icon: 'home' },
    camp:    { label: 'Kemp',                  short: 'Kemp',          color: '#4cb36e', icon: 'tent' },
    rescue:  { label: 'Stanice horské služby', short: 'Horská služba', color: '#e05a4e', icon: 'first-aid-kit' },
};
const MARKER_SIZE = 28;
const MARKER_SIZE_SELECTED = 36;
const CLUSTER_MIXED_COLOR = '#1f6f58';

// Barevný kruh s bílým okrajem a ikonou. Vnitřní role="img" dává značce
// (Leaflet z ní dělá tlačítko) přístupný název.
function poiIcon(category, selected) {
    const t = POI_TYPES[category];
    const size = selected ? MARKER_SIZE_SELECTED : MARKER_SIZE;
    return L.divIcon({
        className: 'poi-marker' + (selected ? ' is-selected' : ''),
        html: `<div class="poi-marker-dot" style="background:${t.color}" role="img" aria-label="${t.label}">${icon(t.icon)}</div>`,
        iconSize: [size, size],
        iconAnchor: [size / 2, size / 2],
        popupAnchor: [0, -size / 2],
    });
}

function createPoiMarker(lat, lng, category, name) {
    const t = POI_TYPES[category];
    return L.marker([lat, lng], {
        icon: poiIcon(category, false),
        title: name && name !== t.label ? `${t.label}: ${name}` : t.label,
        bhCategory: category,
    });
}

// Vybraná značka (otevřený detail) je větší, leží mimo shluky přímo na mapě
// a je vidět i tehdy, když je její typ vypnutý. Po zavření detailu se vrátí
// do shluků (jen pokud je typ zapnutý).
let selectedPoi = null;

function selectPoiMarker(p) {
    const prev = selectedPoi;
    if (prev === p) return;
    selectedPoi = p;
    if (prev) {
        map.removeLayer(prev.marker);
        prev.marker.setIcon(poiIcon(prev.category, false));
        prev.marker.setZIndexOffset(0);
        if (enabledTypes.has(prev.category)) poiCluster.addLayer(prev.marker);
    }
    if (p) {
        poiCluster.removeLayer(p.marker);
        p.marker.setIcon(poiIcon(p.category, true));
        p.marker.setZIndexOffset(1000);
        p.marker.addTo(map);
    }
}

// Shluk: kruh s počtem; jeden typ → barva typu, jinak tmavě zelená.
function clusterIcon(cluster) {
    const categories = new Set(cluster.getAllChildMarkers().map(m => m.options.bhCategory));
    const single = categories.size === 1 ? POI_TYPES[[...categories][0]] : null;
    const count = cluster.getChildCount();
    const size = count < 10 ? 34 : count < 100 ? 40 : 46;
    const label = single ? `${single.label}: ${count}` : `Skupina ${count} míst`;
    return L.divIcon({
        className: 'poi-cluster',
        html: `<div class="poi-cluster-dot" style="background:${single ? single.color : CLUSTER_MIXED_COLOR}" role="img" aria-label="${label}">${count}</div>`,
        iconSize: [size, size],
    });
}

const poiCluster = L.markerClusterGroup({
    showCoverageOnHover: false,
    zoomToBoundsOnClick: true,
    spiderfyOnMaxZoom: true,
    iconCreateFunction: clusterIcon,
}).addTo(map);

// =====================
// MÍSTA Z LOKÁLNÍCH DAT (data/beskydy-poi.geojson, viz scripts/fetch_poi.py)
// =====================

const POI_DATA_URL = 'data/beskydy-poi.geojson';
// typ v datech → kategorie značky
const DATA_TYPE_TO_CATEGORY = { voda: 'water', pristresek: 'shelter', kemp: 'camp', horska_sluzba: 'rescue' };

let allPoi = [];        // { marker, category, latlng, props }
// Zapnuté typy (chipy v js/explore.js); horská služba je ve výchozím stavu vypnutá
const enabledTypes = new Set(['water', 'shelter', 'camp']);
let dataBounds = null;  // oblast, kterou data pokrývají (bbox z metadat)
let poiDataLoaded = false;

// Překreslí shluky podle zapnutých typů.
function refreshPoi() {
    poiCluster.clearLayers();
    // vybrané místo zůstává mimo shluky (viz selectPoiMarker)
    poiCluster.addLayers(allPoi.filter(p => p !== selectedPoi && enabledTypes.has(p.category)).map(p => p.marker));
}

function createPoiFromFeature(feature) {
    const props = feature.properties || {};
    const category = DATA_TYPE_TO_CATEGORY[props.type];
    if (!category || !feature.geometry || feature.geometry.type !== 'Point') return null;
    const [lng, lat] = feature.geometry.coordinates;
    const p = { marker: createPoiMarker(lat, lng, category, props.name), category, latlng: L.latLng(lat, lng), props };
    // Klik na značku otevře detail ve spodním panelu (js/explore.js)
    p.marker.on('click', () => openPoiDetail(p, { pan: false }));
    p.marker.on('keypress', e => { if (e.originalEvent.key === 'Enter') openPoiDetail(p, { pan: false }); });
    return p;
}

function loadPoiData() {
    return fetch(POI_DATA_URL)
        .then(r => {
            if (!r.ok) throw new Error(`HTTP ${r.status}`);
            return r.json();
        })
        .then(geojson => {
            allPoi = (geojson.features || []).map(createPoiFromFeature).filter(Boolean);
            poiDataLoaded = true;
            const bbox = geojson.metadata && geojson.metadata.bbox;
            if (bbox) dataBounds = L.latLngBounds([bbox.south, bbox.west], [bbox.north, bbox.east]);
            refreshPoi();
            updateCoverageHint();
            if (typeof updatePoiList === 'function') updatePoiList();
        })
        .catch(err => {
            console.error('Načtení míst (data/beskydy-poi.geojson) se nepovedlo:', err);
            if (typeof showPoiLoadError === 'function') showPoiLoadError();
        });
}

// =====================
// POKRYTÍ DAT
// =====================

function isOutsideData() {
    return Boolean(dataBounds) && !dataBounds.contains(map.getCenter());
}

function updateCoverageHint() {
    const hint = document.getElementById('coverageHint');
    if (hint) hint.hidden = !isOutsideData();
}

function goToBeskydy() {
    map.setView(FALLBACK_VIEW.center, FALLBACK_VIEW.zoom);
}

map.on('moveend', updateCoverageHint);

// =====================
// POČASÍ
// =====================

function degreesToDirection(deg) {
    const dirs = ['S', 'SSV', 'SV', 'VSV', 'V', 'VJV', 'JV', 'JJV', 'J', 'JJZ', 'JZ', 'ZJZ', 'Z', 'ZSZ', 'SZ', 'SSZ'];
    return dirs[Math.round(deg / 22.5) % 16];
}

function weatherCodeToIcon(code) {
    if (code === 0) return '☀️';
    if (code <= 2) return '🌤️';
    if (code <= 3) return '☁️';
    if (code <= 48) return '🌫️';
    if (code <= 67) return '🌧️';
    if (code <= 77) return '❄️';
    if (code <= 82) return '🌧️';
    if (code <= 86) return '❄️';
    if (code <= 99) return '⛈️';
    return '🌡️';
}

function getTypeName(type) {
    const names = {
        lean_to: 'Přístřešek',
        wilderness_hut: 'Horská chata',
        alpine_hut: 'Alpská chata',
        shelter: 'Přístřešek',
        spring: 'Pramen',
        drinking_water: 'Pitná voda',
        camp_site: 'Kemp',
        mountain_rescue: 'Horská služba',
        rescue_station: 'Záchranná stanice',
    };
    return names[type] || type;
}

function fetchWeather(lat, lng, popupElement) {
    const params = new URLSearchParams({
        latitude: lat,
        longitude: lng,
        hourly: 'temperature_2m,precipitation,windspeed_10m,winddirection_10m,weathercode',
        forecast_days: 1,
        timezone: 'Europe/Prague',
    });
    return fetch(`${OPEN_METEO_URL}?${params}`)
        .then(r => r.json())
        .then(data => {
            if (!data.hourly) throw new Error(data.reason || 'chybí hodinová předpověď');
            const now = new Date();
            const hours = data.hourly;
            const times = hours.time;
            let currentIdx = 0;
            for (let i = 0; i < times.length; i++) {
                if (new Date(times[i]) <= now) currentIdx = i;
            }
            const offsets = [0, 3, 6, 12];
            let weatherHtml = `<div style="margin-top:10px; border-top:0.5px solid #2e4a42; padding-top:8px; min-width:220px;">`;
            offsets.forEach(offset => {
                const idx = Math.min(currentIdx + offset, times.length - 1);
                const temp = Math.round(hours.temperature_2m[idx]);
                const precip = hours.precipitation[idx];
                const wind = Math.round(hours.windspeed_10m[idx]);
                const windDir = degreesToDirection(hours.winddirection_10m[idx]);
                const icon = weatherCodeToIcon(hours.weathercode[idx]);
                const realTime = new Date(now.getTime() + offset * 3600000);
                const timeLabel = offset === 0
                    ? 'Teď'
                    : realTime.toLocaleTimeString('cs-CZ', { hour: '2-digit', minute: '2-digit' });
                weatherHtml += `
                    <div style="display:grid; grid-template-columns: 48px 1fr; gap:4px; margin-bottom:8px; font-size:13px; font-variant-numeric:tabular-nums; align-items:center; white-space:nowrap;">
                        <span style="color:#7aada0; font-weight:600;">${timeLabel}</span>
                        <div>
                            <span>${icon} ${temp}°C</span>
                            <span style="margin-left:8px;">💨 ${wind} km/h od ${windDir}</span>
                            <span style="margin-left:8px;">🌧 ${precip} mm</span>
                        </div>
                    </div>
                `;
            });
            weatherHtml += '</div>';
            popupElement.innerHTML = weatherHtml;
        })
        .catch(err => console.error('Weather error:', err));
}

// =====================
// LOADING
// =====================

function hideLoading() {
    const screen = document.getElementById('loading-screen');
    if (!screen) return;
    screen.classList.add('hidden');
    document.getElementById('map').style.opacity = '1';
    setTimeout(() => screen.remove(), 400);
}

// Místa načíst, až má mapa výřez (po geolokaci nebo záložním pohledu)
map.whenReady(loadPoiData);

// Při startu jedna tichá geolokace: když vyjde, mapa se přesune na polohu,
// jinak ukáže Beskydy (bez chybové hlášky).
if (navigator.geolocation) {
    navigator.geolocation.getCurrentPosition(
        function(position) {
            const latlng = L.latLng(position.coords.latitude, position.coords.longitude);
            map.setView(latlng, 13);
            setUserLocation(latlng);
            hideLoading();
        },
        function() {
            map.setView(FALLBACK_VIEW.center, FALLBACK_VIEW.zoom);
            hideLoading();
        }
    );
} else {
    map.setView(FALLBACK_VIEW.center, FALLBACK_VIEW.zoom);
    hideLoading();
}
