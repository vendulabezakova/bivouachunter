// Konfigurace BivouacHunter
//
// Sem vlož svůj API klíč k Mapy.cz (https://developer.mapy.com/ → Můj účet → API klíče).
// Klíč je v prohlížeči veřejně viditelný, proto ho v administraci Mapy.cz
// omez jen na svou doménu (např. tvuj-ucet.github.io) a localhost.
const MAPY_CZ_API_KEY = 'iM8lzAFAhedMQpxH0sKYZp4Cen6Atv8UxsfSLMh7ffo';

// Supabase (přihlášení a uložená místa)
//
// Hodnoty najdeš v Supabase: Project Settings → API Keys (případně Data API).
//   SUPABASE_URL             – „Project URL“, např. https://abcdefgh.supabase.co
//   SUPABASE_PUBLISHABLE_KEY – „Publishable key“ (sb_publishable_…), u starších
//                              projektů „anon public“ klíč.
// Oba údaje jsou v prohlížeči veřejné; data chrání pravidla RLS v databázi
// (viz supabase/schema.sql).
// NIKDY sem nedávej secret ani service_role klíč – obchází RLS a dává plný přístup k databázi.
const SUPABASE_URL = 'https://mzzkgsjnmfxtgvsquqnw.supabase.co';
const SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_ds2q6Em0mgWDXLHEXIrSew_82wur1jo';
