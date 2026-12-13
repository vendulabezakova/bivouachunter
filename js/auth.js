// Přihlášení přes Supabase Auth.
// Potřebuje supabase-js z CDN (window.supabase) a konstanty z js/config.js.

const BHAuth = (function() {
    const configured = Boolean(
        typeof SUPABASE_URL !== 'undefined' && SUPABASE_URL &&
        typeof SUPABASE_PUBLISHABLE_KEY !== 'undefined' && SUPABASE_PUBLISHABLE_KEY &&
        window.supabase
    );

    if (!configured) {
        console.warn('BivouacHunter: Supabase není nastavený (js/config.js), přihlášení je vypnuté.');
    }

    // Implicitní tok: odkaz z potvrzovacího e-mailu funguje i v jiném prohlížeči
    // nebo na jiném zařízení, než kde proběhla registrace.
    const client = configured
        ? window.supabase.createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
            auth: {
                flowType: 'implicit',
                persistSession: true,
                autoRefreshToken: true,
                detectSessionInUrl: true,
            },
        })
        : null;

    // Absolutní adresa stránky ve stejné složce jako ta aktuální.
    // http://localhost:8000/login.html              → http://localhost:8000/index.html
    // https://ucet.github.io/bivouachunter/login.html → https://ucet.github.io/bivouachunter/index.html
    function pageUrl(file) {
        return new URL(file, window.location.href).href;
    }

    const NOT_CONFIGURED = { message: 'Přihlášení zatím není nastavené (chybí údaje k Supabase v js/config.js).' };

    // Převod chyb Supabase na české hlášky.
    function translateError(error) {
        if (!error) return '';
        if (error === NOT_CONFIGURED) return NOT_CONFIGURED.message;
        const code = error.code || '';
        const msg = (error.message || '').toLowerCase();

        if (code === 'invalid_credentials' || msg.includes('invalid login credentials')) {
            return 'Nesprávný e-mail nebo heslo.';
        }
        if (code === 'email_not_confirmed' || msg.includes('email not confirmed')) {
            return 'E-mail ještě není potvrzený. Klikni na odkaz v potvrzovacím e-mailu.';
        }
        if (code === 'user_already_exists' || code === 'email_exists' || msg.includes('already registered')) {
            return 'Účet s tímto e-mailem už existuje. Zkus se přihlásit.';
        }
        if (code === 'weak_password' || msg.includes('password should be')) {
            return 'Heslo je příliš slabé. Použij alespoň 6 znaků.';
        }
        if (code === 'email_address_invalid' || msg.includes('invalid format') || msg.includes('is invalid')) {
            return 'Zadej platný e-mail.';
        }
        if (code.startsWith('over_') || error.status === 429) {
            return 'Příliš mnoho pokusů. Zkus to prosím za chvíli.';
        }
        if (code === 'signup_disabled') {
            return 'Registrace jsou momentálně vypnuté.';
        }
        if (code === 'provider_disabled' || code === 'email_provider_disabled') {
            return 'Tento způsob přihlášení není povolený.';
        }
        if (error.name === 'AuthRetryableFetchError' || error.status === 0 || msg.includes('failed to fetch')) {
            return 'Nepodařilo se spojit se serverem. Zkontroluj připojení.';
        }
        return 'Něco se pokazilo. Zkus to prosím znovu.';
    }

    async function signUp(email, password) {
        if (!client) return { error: NOT_CONFIGURED };
        const { data, error } = await client.auth.signUp({
            email,
            password,
            options: { emailRedirectTo: pageUrl('index.html') },
        });
        if (error) return { error };
        // Při zapnutém potvrzování e-mailu Supabase u existujícího účtu nevrací chybu,
        // ale uživatele bez identit (aby nešlo zjišťovat, kdo je registrovaný).
        if (data.user && Array.isArray(data.user.identities) && data.user.identities.length === 0) {
            return { error: { code: 'user_already_exists', message: 'User already registered' } };
        }
        return { data };
    }

    async function signIn(email, password) {
        if (!client) return { error: NOT_CONFIGURED };
        return client.auth.signInWithPassword({ email, password });
    }

    async function signInWithGoogle() {
        if (!client) return { error: NOT_CONFIGURED };
        return client.auth.signInWithOAuth({
            provider: 'google',
            options: { redirectTo: pageUrl('index.html') },
        });
    }

    async function signOut() {
        if (!client) return { error: NOT_CONFIGURED };
        return client.auth.signOut();
    }

    async function getUser() {
        if (!client) return null;
        const { data } = await client.auth.getSession();
        return data.session ? data.session.user : null;
    }

    // Zavolá callback(user | null) hned po načtení a pak při každé změně přihlášení.
    function onChange(callback) {
        if (!client) {
            setTimeout(() => callback(null), 0);
            return;
        }
        client.auth.onAuthStateChange((event, session) => {
            // setTimeout: uvnitř onAuthStateChange se nemají volat další metody Supabase
            setTimeout(() => callback(session ? session.user : null), 0);
        });
    }

    return {
        configured,
        client,
        pageUrl,
        translateError,
        signUp,
        signIn,
        signInWithGoogle,
        signOut,
        getUser,
        onChange,
    };
})();
