// Formuláře na stránkách signup.html a login.html.

(function() {
    const form = document.getElementById('authForm');
    const errorBox = document.getElementById('authError');
    const successBox = document.getElementById('authSuccess');
    const googleBtn = document.getElementById('googleBtn');
    const submitBtn = form.querySelector('.btn-submit');
    const mode = form.dataset.mode; // 'signup' | 'login'
    const MAP_URL = 'index.html';

    function showError(text) {
        successBox.hidden = true;
        errorBox.textContent = text;
        errorBox.hidden = !text;
    }

    function showSuccess(text) {
        errorBox.hidden = true;
        successBox.textContent = text;
        successBox.hidden = false;
    }

    function setBusy(busy) {
        submitBtn.disabled = busy;
        googleBtn.disabled = busy;
        form.classList.toggle('busy', busy);
    }

    // Kdo už je přihlášený, nemusí se přihlašovat znovu.
    BHAuth.getUser().then(user => {
        if (user) window.location.replace(MAP_URL);
    });

    form.addEventListener('submit', async function(e) {
        e.preventDefault();
        const email = form.email.value.trim();
        const password = form.password1.value;

        if (!email || !password) {
            showError('Vyplň e-mail a heslo.');
            return;
        }
        if (!form.email.checkValidity()) {
            showError('Zadej platný e-mail.');
            return;
        }

        if (mode === 'signup') {
            // Shodu hesel kontrolujeme jen tady, Supabase druhé heslo nepotřebuje.
            if (password !== form.password2.value) {
                showError('Hesla se neshodují.');
                return;
            }
            if (password.length < 6) {
                showError('Heslo musí mít alespoň 6 znaků.');
                return;
            }
        }

        showError('');
        setBusy(true);
        try {
            if (mode === 'signup') {
                const { data, error } = await BHAuth.signUp(email, password);
                if (error) {
                    showError(BHAuth.translateError(error));
                } else if (data && data.session) {
                    // Potvrzování e-mailu je v Supabase vypnuté → uživatel je rovnou přihlášený.
                    window.location.href = MAP_URL;
                } else {
                    form.reset();
                    showSuccess('Zkontroluj e-mail a potvrď registraci.');
                }
            } else {
                const { error } = await BHAuth.signIn(email, password);
                if (error) {
                    showError(BHAuth.translateError(error));
                } else {
                    window.location.href = MAP_URL;
                }
            }
        } catch (err) {
            console.error(err);
            showError(BHAuth.translateError(err));
        } finally {
            setBusy(false);
        }
    });

    googleBtn.addEventListener('click', async function() {
        showError('');
        setBusy(true);
        const { error } = await BHAuth.signInWithGoogle();
        // Bez chyby prohlížeč odchází na Google, tlačítka necháme vypnutá.
        if (error) {
            showError(BHAuth.translateError(error));
            setBusy(false);
        }
    });
})();
