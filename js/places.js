// Moje místa: ukládání do tabulky saved_places v Supabase (viz supabase/schema.sql).
// Každý uživatel vidí jen svoje místa – hlídají to pravidla RLS v databázi.

const PlacesAPI = {
    list() {
        return BHAuth.client
            .from('saved_places')
            .select('id, lat, lng, note, created_at')
            .order('created_at', { ascending: false });
    },
    // user_id doplní databáze sama (default auth.uid())
    add(lat, lng, note) {
        return BHAuth.client
            .from('saved_places')
            .insert({ lat, lng, note: note || null })
            .select('id, lat, lng, note, created_at')
            .single();
    },
    remove(id) {
        return BHAuth.client.from('saved_places').delete().eq('id', id);
    },
};

// Formulář „Uložit místo“ v detailu místa (popup na mapě).
function renderSaveForm(slot, lat, lng, defaultNote) {
    slot.innerHTML = '';
    if (!currentUser) return;

    const wrap = document.createElement('div');
    wrap.className = 'popup-save-form';
    wrap.innerHTML = `
        <textarea class="place-note-input" rows="2" maxlength="1000" placeholder="Poznámka (jen pro tebe)"></textarea>
        <button type="button" class="btn-save">${icon('bookmark', 'icon-inline')} Uložit místo</button>
        <div class="popup-save-msg"></div>
    `;
    const note = wrap.querySelector('textarea');
    const btn = wrap.querySelector('button');
    const msg = wrap.querySelector('.popup-save-msg');
    note.value = defaultNote;

    btn.addEventListener('click', async function() {
        btn.disabled = true;
        btn.textContent = 'Ukládám…';
        const { data, error } = await PlacesAPI.add(lat, lng, note.value.trim());
        if (error) {
            console.error('Uložení místa se nepovedlo:', error);
            msg.textContent = 'Místo se nepodařilo uložit. Zkus to znovu.';
            msg.className = 'popup-save-msg error';
            btn.disabled = false;
            btn.innerHTML = `${icon('bookmark', 'icon-inline')} Uložit místo`;
            return;
        }
        wrap.innerHTML = '<div class="popup-save-msg ok">✓ Uloženo do Mých míst</div>';
        if (typeof addPlaceToMap === 'function') addPlaceToMap(data);
    });

    slot.appendChild(wrap);
}

// =====================
// VRSTVA A SEZNAM „MOJE MÍSTA“
// =====================

const myPlacesLayer = L.featureGroup();
const placeMarkers = new Map(); // id → marker
let myPlaces = [];

// Malý oranžový kruh s ikonou záložky; Moje místa nejsou ve shlucích, ať se neztratí.
const PLACE_ICON = L.divIcon({
    className: 'place-marker',
    html: `<div class="place-marker-dot" role="img" aria-label="Moje místo">${icon('bookmark')}</div>`,
    iconSize: [22, 22],
    iconAnchor: [11, 11],
    popupAnchor: [0, -11],
});

function formatPlaceDate(iso) {
    return new Date(iso).toLocaleDateString('cs-CZ', { day: 'numeric', month: 'numeric', year: 'numeric' });
}

function formatCoords(lat, lng) {
    return `${Number(lat).toFixed(5)}, ${Number(lng).toFixed(5)}`;
}

function placePopup(place) {
    const el = document.createElement('div');
    el.style.minWidth = '200px';
    el.innerHTML = `
        <strong>${icon('bookmark', 'icon-inline')} ${escapeHtml(place.note || 'Moje místo')}</strong><br>
        <span style="font-size:12px; color:#7aada0;">${formatCoords(place.lat, place.lng)} · ${formatPlaceDate(place.created_at)}</span>
        <div style="margin-top:8px;"><button type="button" class="btn-place-delete">Smazat</button></div>
    `;
    setupDeleteButton(el.querySelector('.btn-place-delete'), place.id);
    return el;
}

function addPlaceToMap(place) {
    if (placeMarkers.has(place.id)) return;
    myPlaces.unshift(place);
    const marker = L.marker([place.lat, place.lng], {
        icon: PLACE_ICON,
        title: place.note ? `Moje místo: ${place.note}` : 'Moje místo',
        zIndexOffset: 1000, // nad značkami a shluky
    });
    marker.bindPopup(() => placePopup(place));
    myPlacesLayer.addLayer(marker);
    placeMarkers.set(place.id, marker);
    renderPlacesList();
}

function removePlaceFromMap(id) {
    const marker = placeMarkers.get(id);
    if (marker) myPlacesLayer.removeLayer(marker);
    placeMarkers.delete(id);
    myPlaces = myPlaces.filter(p => p.id !== id);
    renderPlacesList();
}

function clearMyPlaces() {
    myPlacesLayer.clearLayers();
    placeMarkers.clear();
    myPlaces = [];
    renderPlacesList();
}

async function loadMyPlaces() {
    const status = document.getElementById('placesStatus');
    status.textContent = 'Načítám…';
    const { data, error } = await PlacesAPI.list();
    if (error) {
        console.error('Načtení míst se nepovedlo:', error);
        status.textContent = 'Místa se nepodařilo načíst.';
        return;
    }
    clearMyPlaces();
    // Seznam je seřazený od nejnovějšího, addPlaceToMap přidává na začátek
    data.slice().reverse().forEach(addPlaceToMap);
}

// Mazání na dvě kliknutí, ať se místo nesmaže omylem.
function setupDeleteButton(btn, id) {
    let armed = false;
    let timer = null;
    btn.addEventListener('click', async function(e) {
        e.stopPropagation();
        if (!armed) {
            armed = true;
            btn.textContent = 'Opravdu smazat?';
            btn.classList.add('armed');
            timer = setTimeout(() => {
                armed = false;
                btn.textContent = 'Smazat';
                btn.classList.remove('armed');
            }, 3000);
            return;
        }
        clearTimeout(timer);
        btn.disabled = true;
        btn.textContent = 'Mažu…';
        const { error } = await PlacesAPI.remove(id);
        if (error) {
            console.error('Smazání místa se nepovedlo:', error);
            btn.disabled = false;
            btn.textContent = 'Nepovedlo se, zkusit znovu';
            armed = false;
            return;
        }
        map.closePopup();
        removePlaceFromMap(id);
    });
}

function showPlace(id) {
    const marker = placeMarkers.get(id);
    if (!marker) return;
    if (!map.hasLayer(myPlacesLayer)) setMyPlacesVisible(true);
    if (isMobile()) closePlacesPanel();
    map.setView(marker.getLatLng(), Math.max(map.getZoom(), 14));
    marker.openPopup();
}

function renderPlacesList() {
    const list = document.getElementById('placesList');
    const status = document.getElementById('placesStatus');
    if (!list) return;
    list.innerHTML = '';
    status.textContent = myPlaces.length === 0
        ? 'Zatím nemáš žádná uložená místa. Otevři přístřešek nebo pramen na mapě a dej „Uložit místo“.'
        : '';

    myPlaces.forEach(place => {
        const li = document.createElement('li');
        li.className = 'place-item';
        li.innerHTML = `
            <div class="place-item-text">
                <div class="place-item-note">${escapeHtml(place.note || 'Bez poznámky')}</div>
                <div class="place-item-meta">${formatCoords(place.lat, place.lng)} · ${formatPlaceDate(place.created_at)}</div>
            </div>
            <div class="place-item-actions">
                <button type="button" class="btn-place-show">Zobrazit</button>
                <button type="button" class="btn-place-delete">Smazat</button>
            </div>
        `;
        li.querySelector('.btn-place-show').addEventListener('click', () => showPlace(place.id));
        setupDeleteButton(li.querySelector('.btn-place-delete'), place.id);
        list.appendChild(li);
    });
}

function setMyPlacesVisible(visible) {
    if (visible) map.addLayer(myPlacesLayer);
    else map.removeLayer(myPlacesLayer);
    const cb = document.getElementById('l-mine');
    if (cb) cb.checked = visible;
}

function openPlacesPanel() {
    if (!currentUser) {
        window.location.href = 'login.html';
        return;
    }
    closeFilter();
    closeLayers();
    setClass('placesPanel', 'open', true);
    setClass('mapFloatingBtns', 'hidden', true); // na mobilu by je panel překryl
}

function closePlacesPanel() {
    setClass('placesPanel', 'open', false);
    setClass('mapFloatingBtns', 'hidden', false);
}

function togglePlacesPanel() {
    const panel = document.getElementById('placesPanel');
    if (panel && panel.classList.contains('open')) closePlacesPanel();
    else openPlacesPanel();
}

// Přihlášení / odhlášení: načíst nebo schovat vlastní místa.
onUserChange(function(user) {
    const cb = document.getElementById('l-mine');
    const item = document.getElementById('layerMine');
    if (user) {
        if (cb) cb.disabled = false;
        if (item) item.classList.remove('disabled');
        setMyPlacesVisible(true);
        loadMyPlaces();
    } else {
        clearMyPlaces();
        setMyPlacesVisible(false);
        closePlacesPanel();
        if (cb) cb.disabled = true;
        if (item) item.classList.add('disabled');
    }
});
