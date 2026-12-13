// Vzor konfigurace. Zkopíruj hodnotu do js/config.js (ten načítá index.html).
//
// API klíč k Mapy.cz získáš na https://developer.mapy.com/ → Můj účet → API klíče.
// Klíč je v prohlížeči veřejně viditelný, proto ho omez jen na svou doménu.
const MAPY_CZ_API_KEY = 'SEM_VLOZ_SVUJ_KLIC';

// Supabase: Project Settings → API Keys.
// Použij jen Project URL a Publishable key (sb_publishable_…, u starších projektů „anon public“).
// NIKDY sem nedávej secret ani service_role klíč.
const SUPABASE_URL = 'https://SEM_VLOZ_ID_PROJEKTU.supabase.co';
const SUPABASE_PUBLISHABLE_KEY = 'SEM_VLOZ_PUBLISHABLE_KEY';
