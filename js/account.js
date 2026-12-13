// Přihlášení na stránce s mapou: tlačítko „Přihlásit“ v rohu,
// po přihlášení uživatelský panel (e-mail, Moje místa, Odhlásit).

let currentUser = null;
const authListeners = [];

// Ostatní části mapy (Moje místa) se přihlásí k odběru změn přihlášení.
function onUserChange(fn) {
    authListeners.push(fn);
    fn(currentUser);
}

function escapeHtml(text) {
    const div = document.createElement('div');
    div.textContent = text == null ? '' : String(text);
    return div.innerHTML;
}

function renderAccountUI(user) {
    const navAuth = document.getElementById('navAuth');
    const mobileAuth = document.getElementById('mobileAuth');
    const panel = document.getElementById('userPanel');

    if (!user) {
        navAuth.innerHTML = '<a href="login.html" class="btn-login">Přihlásit</a>';
        mobileAuth.innerHTML = '<a href="login.html" class="btn-login map-corner-login">Přihlásit</a>';
        panel.innerHTML = '';
        closeUserPanel();
        return;
    }

    const email = escapeHtml(user.email || '');
    const initial = escapeHtml((user.email || '?').charAt(0).toUpperCase());

    navAuth.innerHTML = `
        <div class="user-badge">
            <div class="user-avatar">${initial}</div>
            <span class="user-email">${email}</span>
        </div>
        <button type="button" class="btn-login" onclick="togglePlacesPanel()">Moje místa</button>
        <button type="button" class="btn-login" onclick="logout()">Odhlásit</button>
    `;
    mobileAuth.innerHTML = `
        <button type="button" class="user-avatar map-corner-avatar" onclick="openUserPanel()" title="Účet" aria-label="Účet ${email}">${initial}</button>
    `;
    panel.innerHTML = `
        <div class="user-panel-header">
            <div class="user-panel-avatar">${initial}</div>
            <div class="user-panel-email">${email}</div>
        </div>
        <div class="user-panel-menu">
            <a href="#" class="user-panel-item" onclick="closeUserPanel(); openPlacesPanel(); return false;">Moje místa</a>
            <a href="#" class="user-panel-item logout-item" onclick="logout(); return false;">Odhlásit se</a>
        </div>
        <button class="user-panel-close" onclick="closeUserPanel()">Zavřít</button>
    `;
}

function openUserPanel() {
    setClass('userPanel', 'open', true);
    setClass('userPanelOverlay', 'open', true);
}

function closeUserPanel() {
    setClass('userPanel', 'open', false);
    setClass('userPanelOverlay', 'open', false);
}

async function logout() {
    closeUserPanel();
    const { error } = await BHAuth.signOut();
    if (error) console.error('Odhlášení se nepovedlo:', error);
    // Supabase po odhlášení zavolá onChange → UI se přepne samo.
}

BHAuth.onChange(function(user) {
    const changed = (user && user.id) !== (currentUser && currentUser.id);
    currentUser = user;
    renderAccountUI(user);
    if (changed) authListeners.forEach(fn => fn(user));
});

// Výchozí stav, než Supabase odpoví (a když Supabase není nastavený).
renderAccountUI(null);
