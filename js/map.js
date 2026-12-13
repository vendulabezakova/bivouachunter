const map = L.map('map', { zoomControl: true });

// Výchozí pohled, když geolokace selže nebo ji uživatel odmítne: Beskydy
const FALLBACK_VIEW = { center: [49.50, 18.30], zoom: 11 };

L.tileLayer(`https://api.mapy.cz/v1/maptiles/outdoor/256/{z}/{x}/{y}?apikey=${MAPY_CZ_API_KEY}`, {
    attribution: '<a href="https://api.mapy.cz/copyright" target="_blank">© Mapy.cz</a>',
    minZoom: 0,
    maxZoom: 19,
}).addTo(map);

// Místa (přístřešky, voda, horská služba) pocházejí z OpenStreetMap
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

// =====================
// FILTER
// =====================

function toggleFilter() {
    const dropdown = document.getElementById('filterDropdown');
    if (!dropdown) return;
    const isOpen = dropdown.classList.contains('open');
    if (isOpen) {
        closeFilter();
    } else {
        if (searchBtn) { searchBtn.remove(); searchBtn = null; }
        closeLayers();
        setClass('filterBtn', 'active', true);
        dropdown.classList.add('open');
        setClass('overlay', 'open', true);
        // Schovat floating tlačítka pod filtrem
        setClass('mapFloatingBtns', 'hidden', true);
        // Schovat aktivní filtr lištu — obsah je vidět přímo ve filtru
        setClass('activeFilterBar', 'hidden', true);
    }
}

function closeFilter() {
    setClass('filterBtn', 'active', false);
    setClass('filterDropdown', 'open', false);
    setClass('overlay', 'open', false);
    // Vrátit floating tlačítka
    setClass('mapFloatingBtns', 'hidden', false);
    // Vrátit aktivní filtr lištu (updateActiveFilterBar rozhodne jestli je vidět)
    setClass('activeFilterBar', 'hidden', false);
}

function resetFilters() {
    ['f-water', 'f-shelter', 'f-camp', 'f-trail', 'f-slope', 'f-bivakreg'].forEach(id => {
        const el = document.getElementById(id);
        if (el) el.value = '';
    });
    updateFilterBtn(0);
    updateActiveFilterBar();
    closeFilter();
    poiFilter = null;
    refreshPoi();
}

// Filtr typů míst: zúžení nad načtenými daty. Když je vybraný aspoň jeden typ,
// ukážou se jen vybrané typy v okruhu kolem středu mapy (okruh podle výřezu).
function selectedPoiTypes() {
    const types = new Set();
    if (document.getElementById('f-water').value) types.add('water');
    if (document.getElementById('f-shelter').value) types.add('shelter');
    if (document.getElementById('f-camp').value) types.add('camp');
    return types;
}

function viewRadiusM() {
    const bounds = map.getBounds();
    const ne = bounds.getNorthEast();
    const sw = bounds.getSouthWest();
    return Math.max(Math.abs(ne.lat - sw.lat), Math.abs(ne.lng - sw.lng)) * 55000;
}

// Nastaví filtr podle formuláře a aktuálního výřezu mapy a překreslí místa.
function filterPoiAroundCenter() {
    const types = selectedPoiTypes();
    poiFilter = types.size > 0
        ? { types, center: map.getCenter(), radiusM: viewRadiusM() }
        : null;
    const shown = refreshPoi();
    if (poiFilter && shown === 0) showNoResults();
}

function applyFilters() {
    updateFilterBtn(selectedPoiTypes().size);
    closeFilter();
    filterPoiAroundCenter();
    updateActiveFilterBar();
}

function updateFilterBtn(count) {
    const btn = document.getElementById('filterBtn');
    if (!btn) return;
    if (count > 0) {
        btn.innerHTML = `${icon('search', 'icon-inline')} Filtrovat <span class="active-count">${count}</span> <span class="arrow">▾</span>`;
    } else {
        btn.innerHTML = 'Filtrovat <span class="arrow">▾</span>';
    }
}

// =====================
// LAYERS
// =====================

function toggleLayers() {
    const dropdown = document.getElementById('layersDropdown');
    if (!dropdown) return;
    const isOpen = dropdown.classList.contains('open');
    if (isOpen) {
        closeLayers();
    } else {
        setClass('filterBtn', 'active', false);
        setClass('filterDropdown', 'open', false);
        setClass('layersBtn', 'active', true);
        dropdown.classList.add('open');
        setClass('overlay', 'open', true);
    }
}

function closeLayers() {
    setClass('layersBtn', 'active', false);
    setClass('layersDropdown', 'open', false);
    setClass('overlay', 'open', false);
}

// =====================
// GEOLOKACE
// =====================

function locateUser() {
    if (!navigator.geolocation) {
        alert('Tvůj prohlížeč nepodporuje geolokaci.');
        return;
    }
    navigator.geolocation.getCurrentPosition(
        function(position) {
            const lat = position.coords.latitude;
            const lng = position.coords.longitude;
            map.setView([lat, lng], 13);
            const userMarker = L.circleMarker([lat, lng], {
                radius: 10,
                fillColor: '#c1603a',
                color: '#faeee8',
                weight: 2,
                opacity: 1,
                fillOpacity: 0.9
            }).addTo(map);
            userMarker.bindPopup(`${icon('current-location', 'icon-inline')} Jsi tady`).openPopup();
        },
        function() {
            alert('Nepodařilo se zjistit tvou polohu. Zkontroluj nastavení prohlížeče.');
        }
    );
}

const locateBtnEl = document.getElementById('locateBtn');
if (locateBtnEl) locateBtnEl.addEventListener('click', locateUser);

// =====================
// OVERPASS API
// =====================


const OPEN_METEO_URL = 'https://api.open-meteo.com/v1/forecast';

// =====================
// ZNAČKY A SHLUKY
// =====================

const POI_TYPES = {
    water:   { label: 'Zdroj vody',            color: '#3b8de0', icon: 'droplet' },
    shelter: { label: 'Přístřešek',            color: '#e0a030', icon: 'home' },
    camp:    { label: 'Kemp',                  color: '#4cb36e', icon: 'tent' },
    rescue:  { label: 'Stanice horské služby', color: '#e05a4e', icon: 'first-aid-kit' },
};
const MARKER_SIZE = 28;
const MARKER_SIZE_SELECTED = 36;
const CLUSTER_MIXED_COLOR = '#1f6f58';

// Typ z OSM tagu → kategorie značky
function poiCategory(type) {
    if (type === 'spring' || type === 'drinking_water') return 'water';
    if (type === 'camp_site') return 'camp';
    if (type === 'mountain_rescue' || type === 'rescue_station') return 'rescue';
    return 'shelter';
}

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
    const marker = L.marker([lat, lng], {
        icon: poiIcon(category, false),
        title: name && name !== t.label ? `${t.label}: ${name}` : t.label,
        bhCategory: category,
    });
    // Vybraná (otevřená) značka je větší
    marker.on('popupopen', () => marker.setIcon(poiIcon(category, true)));
    marker.on('popupclose', () => marker.setIcon(poiIcon(category, false)));
    return marker;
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

let allPoi = [];        // { marker, category, latlng }
let poiFilter = null;   // null = vše, jinak { types, center, radiusM }
let rescueVisible = false;
let dataBounds = null;  // oblast, kterou data pokrývají (bbox z metadat)

function poiMatchesFilter(p) {
    if (p.category === 'rescue') return rescueVisible; // vrstva, ne filtr
    if (!poiFilter) return true;
    return poiFilter.types.has(p.category) && map.distance(poiFilter.center, p.latlng) <= poiFilter.radiusM;
}

// Překreslí shluky podle filtru a vrstvy horské služby. Vrací počet
// zobrazených míst (bez horské služby).
function refreshPoi() {
    const visible = allPoi.filter(poiMatchesFilter);
    poiCluster.clearLayers();
    poiCluster.addLayers(visible.map(p => p.marker));
    return visible.filter(p => p.category !== 'rescue').length;
}

function poiPopupContent(props, category, lat, lng) {
    const t = POI_TYPES[category];
    const osmType = props.tourism || props.amenity || props.natural || props.emergency;
    const el = document.createElement('div');
    el.style.minWidth = '260px';
    el.innerHTML = `
        <strong><span style="color:${t.color}">${icon(t.icon, 'icon-inline')}</span> ${escapeHtml(props.name || t.label)}</strong><br>
        <span style="font-size:12px; color:#7aada0;">${escapeHtml(getTypeName(osmType))}</span>
        <div class="popup-weather"><div style="font-size:11px; color:#4a7a6e; margin-top:4px;">⏳ Načítám počasí...</div></div>
        <div class="popup-save"></div>
    `;
    return el;
}

function createPoiFromFeature(feature) {
    const props = feature.properties || {};
    const category = DATA_TYPE_TO_CATEGORY[props.type];
    if (!category || !feature.geometry || feature.geometry.type !== 'Point') return null;
    const [lng, lat] = feature.geometry.coordinates;
    const marker = createPoiMarker(lat, lng, category, props.name);

    // Obsah popupu se vytvoří až při prvním otevření (míst je přes tisíc)
    let weatherSlot = null;
    let saveSlot = null;
    // Nahoře nechat místo pro tlačítko „Hledat v této oblasti“ a účet
    marker.bindPopup(L.popup({ autoPanPaddingTopLeft: [10, 84] }));
    marker.on('popupopen', function() {
        const popup = marker.getPopup();
        if (!weatherSlot) {
            const content = poiPopupContent(props, category, lat, lng);
            weatherSlot = content.querySelector('.popup-weather');
            saveSlot = content.querySelector('.popup-save');
            popup.setContent(content);
        }
        // Počasí popup zvětší → přepočítat polohu a případně posunout mapu
        fetchWeather(lat, lng, weatherSlot).then(() => {
            if (popup.isOpen()) popup.update();
        });
        // „Uložit místo“ jen pro přihlášené (js/places.js)
        if (typeof renderSaveForm === 'function' && category !== 'rescue') {
            renderSaveForm(saveSlot, lat, lng, props.name || '');
            popup.update();
        }
    });
    return { marker, category, latlng: L.latLng(lat, lng) };
}

function loadPoiData() {
    return fetch(POI_DATA_URL)
        .then(r => {
            if (!r.ok) throw new Error(`HTTP ${r.status}`);
            return r.json();
        })
        .then(geojson => {
            allPoi = (geojson.features || []).map(createPoiFromFeature).filter(Boolean);
            const bbox = geojson.metadata && geojson.metadata.bbox;
            if (bbox) dataBounds = L.latLngBounds([bbox.south, bbox.west], [bbox.north, bbox.east]);
            refreshPoi();
            updateCoverageHint();
        })
        .catch(err => console.error('Načtení míst (data/beskydy-poi.geojson) se nepovedlo:', err));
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
                    <div style="display:grid; grid-template-columns: 48px 1fr; gap:4px; margin-bottom:8px; font-size:12px; align-items:center; white-space:nowrap;">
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
// NO RESULTS TOAST
// =====================

function showNoResults() {
    if (isOutsideData()) return;
    const msg = document.createElement('div');
    msg.innerHTML = `${icon('search', 'icon-inline')} V okolí nic nenalezeno`;
    // Na mobilu tab bar má 64px, přidáme rezervu
    const bar = document.getElementById('activeFilterBar');
    const barHeight = bar && bar.style.display !== 'none' ? bar.offsetHeight : 0;
    const bottomOffset = isMobile() ? `${80 + barHeight}px` : '32px';
    msg.style.cssText = `
        position: fixed;
        bottom: ${bottomOffset};
        left: 50%;
        transform: translateX(-50%);
        z-index: 1100;
        padding: 10px 20px;
        background: #1c2b27;
        color: #c8e8e2;
        border: 0.5px solid #4a7a6e;
        border-radius: 20px;
        font-size: 14px;
        font-family: 'Nunito', sans-serif;
        box-shadow: 0 2px 8px rgba(0,0,0,0.3);
        white-space: nowrap;
    `;
    document.body.appendChild(msg);
    setTimeout(() => msg.remove(), 3000);
}

// =====================
// HLEDAT V TÉTO OBLASTI
// =====================

let searchBtn = null;

map.on('moveend', function() {
    const dropdown = document.getElementById('filterDropdown');
    if (dropdown && dropdown.classList.contains('open')) return;
    if (searchBtn) return;

    searchBtn = document.createElement('button');
    searchBtn.innerHTML = `${icon('search', 'icon-inline')} Hledat v této oblasti`;
    // Na mobilu není navbar → dej tlačítko úplně nahoře s malým offsetem
    const topOffset = isMobile() ? '16px' : '80px';
    searchBtn.style.cssText = `
        position: fixed;
        top: ${topOffset};
        left: 50%;
        transform: translateX(-50%);
        z-index: 1100;
        padding: 8px 20px;
        background: #1c2b27;
        color: #c8e8e2;
        border: 0.5px solid #4a7a6e;
        border-radius: 20px;
        font-size: 14px;
        font-family: 'Nunito', sans-serif;
        font-weight: 500;
        cursor: pointer;
        box-shadow: 0 2px 8px rgba(0,0,0,0.3);
    `;
    document.body.appendChild(searchBtn);

    searchBtn.addEventListener('click', function() {
        // S aktivním filtrem přepočítat okruh kolem nového středu
        if (selectedPoiTypes().size > 0) filterPoiAroundCenter();
        searchBtn.remove();
        searchBtn = null;
    });
});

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

window.addEventListener('load', function() { locateUser(); });

// Místa načíst, až má mapa výřez (po geolokaci nebo záložním pohledu)
map.whenReady(loadPoiData);

if (navigator.geolocation) {
    navigator.geolocation.getCurrentPosition(
        function(position) {
            map.setView([position.coords.latitude, position.coords.longitude], 13);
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

// =====================
// LAYER PICKER
// =====================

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
        // Stanice horské služby jsou v datech; vrstva je jen zobrazí/schová
        rescueVisible = !rescueVisible;
        refreshPoi();
    }
}

// =====================
// AKTIVNÍ FILTRY LIŠTA
// =====================

function updateActiveFilterBar() {
    const bar = document.getElementById('activeFilterBar');
    const row = document.getElementById('filterTagsRow');
    if (!bar || !row) return;
    const get = (id) => { const el = document.getElementById(id); return el ? el.value : ''; };
    const water = get('f-water');
    const shelter = get('f-shelter');
    const camp = get('f-camp');
    const trail = get('f-trail');
    const slope = get('f-slope');
    const bivakreg = get('f-bivakreg');

    const tags = [];
    if (slope) tags.push(`sklon <${slope}°`);
    if (trail) tags.push(`od pěšiny do ${trail} m`);
    if (water) tags.push(`pramen do ${water} m`);
    if (shelter) tags.push(`přístřešek do ${shelter} m`);
    if (camp) tags.push(`kemp do ${camp} m`);
    if (bivakreg === 'allowed') tags.push('bivak povolen');
    if (bivakreg === 'restricted') tags.push('bivak s omezením');

    // Plovoucí tlačítka na mobilu se posunou nad lištu, ať ji nepřekrývají
    document.body.classList.toggle('has-filter-bar', tags.length > 0);

    if (tags.length > 0) {
        bar.style.display = 'flex';
        row.innerHTML = tags.map(t => `<span class="filter-tag">${t}</span>`).join('');
    } else {
        bar.style.display = 'none';
        row.innerHTML = '';
    }
}

// =====================
// TAB BAR
// =====================

function switchTab(tab) {
    document.querySelectorAll('.tab-item').forEach(t => t.classList.remove('active'));
    const activeTab = document.getElementById('tab-' + tab);
    if (activeTab) activeTab.classList.add('active');

    closeLayers();
    if (tab !== 'saved' && typeof closePlacesPanel === 'function') closePlacesPanel();

    if (tab === 'map') {
        const dropdown = document.getElementById('filterDropdown');
        const isOpen = dropdown && dropdown.classList.contains('open');
        if (isOpen) {
            // Filtr je otevřený → zavřít (shodit dolů)
            closeFilter();
        } else {
            // Filtr je zavřený → otevřít, pokud jsou aktivní filtry nebo vždy
            closeFilter(); // zavři cokoliv jiného
            toggleFilter();
        }
    } else if (tab === 'saved') {
        closeFilter();
        openPlacesPanel();
    } else {
        closeFilter();
    }
}
