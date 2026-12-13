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
        <button type="button" class="btn-save">Uložit místo</button>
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
            btn.textContent = 'Uložit místo';
            return;
        }
        wrap.innerHTML = '<div class="popup-save-msg ok">✓ Uloženo do Mých míst</div>';
        if (typeof addPlaceToMap === 'function') addPlaceToMap(data);
    });

    slot.appendChild(wrap);
}
