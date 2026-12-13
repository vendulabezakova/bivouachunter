// Hledání, přepínače typů (chipy) a spodní panel se seznamem a detailem míst.
// Na mobilu je panel bottom sheet (sbalený / seznam / detail), na počítači
// je stejný obsah v levém sloupci vedle mapy.

// =====================
// POMOCNÉ
// =====================

function formatDistance(m) {
    if (m < 1000) return `${Math.round(m / 10) * 10} m`;
    return `${(m / 1000).toLocaleString('cs-CZ', { maximumFractionDigits: 1 })} km`;
}

// 1 místo, 2–4 místa, 0 a 5+ míst
function placesWord(n) {
    if (n === 1) return 'místo';
    if (n >= 2 && n <= 4) return 'místa';
    return 'míst';
}

// Vzdálenost se počítá od polohy uživatele, pokud ji známe a je v zobrazené
// oblasti; jinak (poloha neznámá nebo daleko, např. po hledání jiného místa)
// od středu mapy.
function originIsUser() {
    return Boolean(userLatLng) && map.getBounds().contains(userLatLng);
}

function distanceOrigin() {
    return originIsUser() ? userLatLng : map.getCenter();
}

// Referenční bod pro vzdálenost v detailu: zachytí se při otevření detailu,
// ještě před posunem mapy na místo, a platí, dokud je detail otevřený
// (i při přechodu na nejbližší vodu). Po zavření detailu se zahodí.
let detailOrigin = null;

// =====================
// VYHLEDÁVÁNÍ MÍST (Mapy.cz Suggest API)
// =====================
// https://api.mapy.cz/v1/docs/geocode/ – GET /v1/suggest
// Šetření kredity: dotaz až od 3 znaků, 300 ms po posledním stisku klávesy,
// stejný dotaz se znovu neposílá (cache) a starý rozběhnutý dotaz se zruší.

const SUGGEST_URL = 'https://api.mapy.cz/v1/suggest';
const SUGGEST_MIN_CHARS = 3;
const SUGGEST_DELAY_MS = 300;
const suggestCache = new Map();
let suggestTimer = null;
let suggestAbort = null;
let suggestItems = [];
let suggestActive = -1;

const searchInput = document.getElementById('placeSearch');
const suggestList = document.getElementById('placeSuggest');

function closeSuggest() {
    suggestList.hidden = true;
    suggestList.innerHTML = '';
    suggestItems = [];
    suggestActive = -1;
    searchInput.setAttribute('aria-expanded', 'false');
    searchInput.removeAttribute('aria-activedescendant');
}

function renderSuggest(items, emptyText) {
    suggestItems = items;
    suggestActive = -1;
    suggestList.innerHTML = '';
    if (items.length === 0) {
        if (!emptyText) { closeSuggest(); return; }
        const li = document.createElement('li');
        li.className = 'suggest-empty';
        li.textContent = emptyText;
        suggestList.appendChild(li);
    }
    items.forEach((item, i) => {
        const li = document.createElement('li');
        li.id = `suggest-${i}`;
        li.className = 'suggest-item';
        li.setAttribute('role', 'option');
        li.setAttribute('aria-selected', 'false');
        const name = document.createElement('div');
        name.className = 'suggest-name';
        name.textContent = item.name;
        const meta = document.createElement('div');
        meta.className = 'suggest-meta';
        meta.textContent = [item.label, item.location].filter(Boolean).join(' · ');
        li.append(name, meta);
        // mousedown: vybrat dřív, než input ztratí fokus
        li.addEventListener('mousedown', e => { e.preventDefault(); chooseSuggestion(i); });
        suggestList.appendChild(li);
    });
    suggestList.hidden = false;
    searchInput.setAttribute('aria-expanded', 'true');
}

function setSuggestActive(i) {
    const options = suggestList.querySelectorAll('.suggest-item');
    if (options.length === 0) return;
    suggestActive = (i + options.length) % options.length;
    options.forEach((o, j) => o.setAttribute('aria-selected', String(j === suggestActive)));
    searchInput.setAttribute('aria-activedescendant', options[suggestActive].id);
    options[suggestActive].scrollIntoView({ block: 'nearest' });
}

function chooseSuggestion(i) {
    const item = suggestItems[i];
    if (!item) return;
    searchInput.value = item.name;
    closeSuggest();
    searchInput.blur();
    if (Array.isArray(item.bbox) && item.bbox.length === 4) {
        const [minLon, minLat, maxLon, maxLat] = item.bbox;
        map.fitBounds([[minLat, minLon], [maxLat, maxLon]], { maxZoom: 14 });
    } else if (item.position) {
        map.setView([item.position.lat, item.position.lon], 14);
    }
}

async function fetchSuggestions(query) {
    const key = query.toLowerCase();
    if (suggestCache.has(key)) return suggestCache.get(key);
    if (suggestAbort) suggestAbort.abort();
    suggestAbort = new AbortController();
    const params = new URLSearchParams({ query, lang: 'cs', limit: '6', apikey: MAPY_CZ_API_KEY });
    params.append('locality', 'cz');
    params.append('locality', 'sk');
    const r = await fetch(`${SUGGEST_URL}?${params}`, { signal: suggestAbort.signal });
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    const data = await r.json();
    const items = (data.items || []).map(it => ({
        name: it.name, label: it.label, location: it.location, position: it.position, bbox: it.bbox,
    }));
    suggestCache.set(key, items);
    return items;
}

searchInput.addEventListener('input', function() {
    clearTimeout(suggestTimer);
    const query = searchInput.value.trim();
    if (query.length < SUGGEST_MIN_CHARS || !MAPY_CZ_API_KEY) {
        if (suggestAbort) suggestAbort.abort();
        closeSuggest();
        return;
    }
    suggestTimer = setTimeout(async () => {
        try {
            const items = await fetchSuggestions(query);
            // Mezitím se text mohl změnit
            if (searchInput.value.trim() === query) renderSuggest(items, 'Nic jsme nenašli.');
        } catch (err) {
            if (err.name === 'AbortError') return;
            console.error('Našeptávání se nepovedlo:', err);
            renderSuggest([], 'Hledání teď nefunguje, zkus to za chvíli.');
        }
    }, SUGGEST_DELAY_MS);
});

searchInput.addEventListener('keydown', function(e) {
    if (e.key === 'ArrowDown') { e.preventDefault(); setSuggestActive(suggestActive + 1); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setSuggestActive(suggestActive - 1); }
    else if (e.key === 'Enter') {
        if (suggestItems.length) { e.preventDefault(); chooseSuggestion(suggestActive >= 0 ? suggestActive : 0); }
    } else if (e.key === 'Escape') { closeSuggest(); }
});

searchInput.addEventListener('blur', () => setTimeout(closeSuggest, 150));
document.getElementById('searchForm').addEventListener('submit', e => e.preventDefault());

// =====================
// PŘEPÍNAČE TYPŮ (CHIPY)
// =====================

function setTypeEnabled(category, on) {
    if (on) enabledTypes.add(category); else enabledTypes.delete(category);
    document.querySelectorAll(`.type-chip[data-type="${category}"]`).forEach(chip => {
        chip.setAttribute('aria-pressed', String(on));
    });
    if (category === 'rescue') {
        const cb = document.getElementById('l-rescue');
        if (cb) cb.checked = on;
    }
    refreshPoi();
    updatePoiList();
}

function renderTypeChips() {
    const wrap = document.getElementById('typeChips');
    wrap.innerHTML = '';
    Object.entries(POI_TYPES).forEach(([category, t]) => {
        const chip = document.createElement('button');
        chip.type = 'button';
        chip.className = 'type-chip';
        chip.dataset.type = category;
        chip.style.setProperty('--chip-color', t.color);
        chip.setAttribute('aria-pressed', String(enabledTypes.has(category)));
        chip.setAttribute('aria-label', `${t.short}: zobrazit na mapě a v seznamu`);
        chip.innerHTML = `<span class="type-chip-dot">${icon(t.icon)}</span><span>${t.short}</span>`;
        chip.addEventListener('click', () => setTypeEnabled(category, !enabledTypes.has(category)));
        wrap.appendChild(chip);
    });
}

// =====================
// SPODNÍ PANEL: STAVY
// =====================
// collapsed – jen souhrn „N míst v zobrazené oblasti“ (mobil)
// list      – seznam míst od nejbližšího
// detail    – detail jednoho místa

const sheet = document.getElementById('sheet');
const sheetToggle = document.getElementById('sheetToggle');
const listView = document.getElementById('sheetListView');
const detailView = document.getElementById('sheetDetailView');

function setSheetState(state) {
    sheet.dataset.state = state;
    const open = state !== 'collapsed';
    sheetToggle.setAttribute('aria-expanded', String(open));
    sheetToggle.setAttribute('aria-label', open ? 'Sbalit seznam míst' : 'Rozbalit seznam míst');
    listView.hidden = state === 'detail';
    detailView.hidden = state !== 'detail';
    if (state !== 'detail') {
        selectPoiMarker(null);
        detailOrigin = null;
    }
}

sheetToggle.addEventListener('click', function() {
    // Na počítači je panel pořád otevřený, přepínač je jen pro mobil
    if (!isMobile()) return;
    setSheetState(sheet.dataset.state === 'collapsed' ? 'list' : 'collapsed');
});

sheet.addEventListener('keydown', function(e) {
    if (e.key !== 'Escape') return;
    if (sheet.dataset.state === 'detail') { closePoiDetail(); }
    else if (isMobile() && sheet.dataset.state === 'list') { setSheetState('collapsed'); sheetToggle.focus(); }
});

// =====================
// SEZNAM MÍST
// =====================

const LIST_LIMIT = 100;   // víc položek se nevykresluje (výkon), souhrn ukazuje celkový počet
let listRadius = 0;       // 0 = oblast na mapě, jinak okruh v metrech
let radiusCircle = null;

function updateRadiusCircle() {
    if (!listRadius) {
        if (radiusCircle) { map.removeLayer(radiusCircle); radiusCircle = null; }
        return;
    }
    const origin = distanceOrigin();
    if (!radiusCircle) {
        radiusCircle = L.circle(origin, {
            radius: listRadius, color: '#1f6f58', weight: 2, dashArray: '6 6',
            fillColor: '#1f6f58', fillOpacity: 0.06, interactive: false,
        }).addTo(map);
    } else {
        radiusCircle.setLatLng(origin).setRadius(listRadius);
    }
}

function poisForList() {
    const origin = distanceOrigin();
    const bounds = map.getBounds();
    return allPoi
        .filter(p => enabledTypes.has(p.category))
        .map(p => ({ p, d: map.distance(origin, p.latlng) }))
        .filter(({ p, d }) => (listRadius ? d <= listRadius : bounds.contains(p.latlng)))
        .sort((a, b) => a.d - b.d);
}

function summaryText(count) {
    const where = listRadius ? `do ${formatDistance(listRadius)}` : 'v zobrazené oblasti';
    return `${count} ${placesWord(count)} ${where}`;
}

function updatePoiList() {
    if (!sheet || !poiDataLoaded) return;
    updateRadiusCircle();
    const items = poisForList();
    document.getElementById('sheetSummary').textContent = summaryText(items.length);

    const list = document.getElementById('poiList');
    list.innerHTML = '';
    items.slice(0, LIST_LIMIT).forEach(({ p, d }) => {
        const t = POI_TYPES[p.category];
        const li = document.createElement('li');
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'poi-item';
        btn.innerHTML = `
            <span class="poi-item-icon" style="background:${t.color}">${icon(t.icon)}</span>
            <span class="poi-item-text">
                <span class="poi-item-name"></span>
                <span class="poi-item-type">${t.label}</span>
            </span>
            <span class="poi-item-dist">${formatDistance(d)}</span>
        `;
        btn.querySelector('.poi-item-name').textContent = p.props.name || t.label;
        btn.setAttribute('aria-label', `${p.props.name ? p.props.name + ', ' : ''}${t.label}, ${formatDistance(d)}`);
        btn.addEventListener('click', () => openPoiDetail(p, { pan: true }));
        li.appendChild(btn);
        list.appendChild(li);
    });

    const more = document.getElementById('poiListMore');
    more.hidden = items.length <= LIST_LIMIT;
    more.textContent = `…a dalších ${items.length - LIST_LIMIT}. Přibliž mapu nebo zmenši okruh.`;
    document.getElementById('poiListEmpty').hidden = items.length > 0 || isOutsideData();
}

function showPoiLoadError() {
    document.getElementById('sheetSummary').textContent = 'Místa se nepodařilo načíst.';
}

// Volba okruhu: oblast na mapě / 500 m / 1 km / 2 km
document.querySelectorAll('.radius-option').forEach(btn => {
    btn.addEventListener('click', function() {
        listRadius = Number(btn.dataset.radius);
        document.querySelectorAll('.radius-option').forEach(b => {
            b.setAttribute('aria-checked', String(b === btn));
            b.tabIndex = b === btn ? 0 : -1;
        });
        updatePoiList();
    });
});

// Šipky v přepínači okruhu (role="radiogroup")
document.getElementById('radiusGroup').addEventListener('keydown', function(e) {
    if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.key)) return;
    e.preventDefault();
    const options = [...document.querySelectorAll('.radius-option')];
    const i = options.indexOf(document.activeElement);
    const next = options[(i + (e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : 1) + options.length) % options.length];
    next.focus();
    next.click();
});

map.on('moveend', updatePoiList);

// =====================
// DETAIL MÍSTA
// =====================

function nearestWater(p) {
    let best = null;
    allPoi.forEach(q => {
        if (q.category !== 'water' || q === p) return;
        const d = p.latlng.distanceTo(q.latlng);
        if (!best || d < best.d) best = { q, d };
    });
    return best;
}

function openPoiDetail(p, { pan }) {
    const t = POI_TYPES[p.category];
    const osmType = p.props.tourism || p.props.amenity || p.props.natural || p.props.emergency;
    const water = nearestWater(p);
    const box = document.getElementById('poiDetail');
    if (!detailOrigin) detailOrigin = { latlng: distanceOrigin(), fromUser: originIsUser() };

    box.innerHTML = `
        <div class="detail-type">
            <span class="poi-item-icon" style="background:${t.color}">${icon(t.icon)}</span>
            <span>${t.label}${osmType && getTypeName(osmType) !== t.label ? ` · ${escapeHtml(getTypeName(osmType))}` : ''}</span>
        </div>
        <h2 class="detail-name" tabindex="-1"></h2>
        <dl class="detail-facts">
            <div><dt>Vzdálenost</dt><dd>${formatDistance(map.distance(detailOrigin.latlng, p.latlng))} ${detailOrigin.fromUser ? 'od tebe' : 'od středu mapy'}</dd></div>
            ${p.category !== 'water' ? `<div><dt>Nejbližší voda</dt><dd class="detail-water"></dd></div>` : ''}
        </dl>
        ${p.category !== 'rescue' ? '<div class="detail-weather"><div class="detail-loading">⏳ Načítám počasí...</div></div><div class="detail-save"></div>' : ''}
    `;

    const name = box.querySelector('.detail-name');
    name.textContent = p.props.name || t.label;
    if (!p.props.name) name.classList.add('is-unnamed');

    const waterCell = box.querySelector('.detail-water');
    if (waterCell) {
        if (water) {
            const link = document.createElement('button');
            link.type = 'button';
            link.className = 'detail-link';
            link.textContent = `${water.q.props.name || 'Zdroj vody'}, ${formatDistance(water.d)}`;
            link.setAttribute('aria-label', `Nejbližší voda: ${link.textContent}. Otevřít detail`);
            link.addEventListener('click', () => openPoiDetail(water.q, { pan: true }));
            waterCell.appendChild(link);
        } else {
            waterCell.textContent = 'v datech není';
        }
    }

    const weatherSlot = box.querySelector('.detail-weather');
    if (weatherSlot) fetchWeather(p.latlng.lat, p.latlng.lng, weatherSlot);
    const saveSlot = box.querySelector('.detail-save');
    // „Uložit místo“ jen pro přihlášené (js/places.js)
    if (saveSlot && typeof renderSaveForm === 'function') renderSaveForm(saveSlot, p.latlng.lat, p.latlng.lng, p.props.name || '');

    setSheetState('detail');
    selectPoiMarker(p);
    if (pan) {
        // Značka je mimo shluky, stačí na ni přiblížit
        map.setView(p.latlng, Math.max(map.getZoom(), 16), { animate: false });
        requestAnimationFrame(() => keepMarkerVisible(p.latlng));
    } else {
        requestAnimationFrame(() => keepMarkerVisible(p.latlng));
    }
    detailView.scrollTop = 0;
    name.focus({ preventScroll: true });
}

// Na mobilu zakrývá část mapy horní lišta a spodní panel: posunout mapu tak,
// aby místo bylo uprostřed volného pruhu mezi nimi.
function keepMarkerVisible(latlng) {
    if (!isMobile()) {
        if (!map.getBounds().contains(latlng)) map.panTo(latlng);
        return;
    }
    const top = document.querySelector('.explore-top').getBoundingClientRect().bottom;
    const bottom = sheet.getBoundingClientRect().top;
    const point = map.latLngToContainerPoint(latlng);
    if (point.y > top + 20 && point.y < bottom - 20) return;
    map.panBy([0, point.y - (top + bottom) / 2]);
}

function closePoiDetail() {
    setSheetState('list');
    const first = document.querySelector('#poiList .poi-item');
    (first || sheetToggle).focus();
}

document.getElementById('detailBack').addEventListener('click', closePoiDetail);

// =====================
// START
// =====================

// Počítač: panel vždy rozbalený, přepínač sbalení není v pořadí tabulátoru
function applyLayoutMode() {
    if (isMobile()) {
        sheetToggle.removeAttribute('tabindex');
    } else {
        sheetToggle.tabIndex = -1;
        if (sheet.dataset.state === 'collapsed') setSheetState('list');
    }
}

renderTypeChips();
setSheetState(isMobile() ? 'collapsed' : 'list');
applyLayoutMode();
window.addEventListener('resize', applyLayoutMode);
