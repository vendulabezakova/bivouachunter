# 🏕️ BivouacHunter

> *Digitální protipól k sociálním sítím. Diskrétní a bezpečný průvodce divočinou.*

## Proč BivouacHunter?

Jako žena věnující se solo turistice a spaní venku vnímám dva zásadní problémy současných mapových aplikací:

- **Ztráta soukromí** kvůli masovému sdílení míst na sociálních sítích
- **Pocit nejistoty** při plánování noclehu o samotě

BivouacHunter je odpovědí na obojí. Namísto sdílení *instafriendly* souřadnic slouží jako **diskrétní a bezpečný průvodce divočinou** – aplikace, která hikerům umožňuje najít klidná místa pro bivakování na základě technických parametrů, nikoli popularity.

---

## Co aplikace umí

BivouacHunter je **čistě statický web** (HTML, CSS, JavaScript) bez vlastního serveru. Běží na GitHub Pages, data si stahuje přímo z veřejných API a účty a uložená místa drží Supabase.

- 🗺️ **Turistická mapa** – podklad Mapy.cz s turistickými značkami, volitelně vrstevnice z OpenTopoMap
- 📍 **Automatická geolokace** – mapa se zazoomuje na tvou polohu; když polohu nepovolíš, ukáže Beskydy
- 🔎 **Kam jdeš?** – hledání míst s našeptáváním (Mapy.cz Suggest API, Česko a Slovensko)
- 🏕️ **Místa v Beskydech** – přístřešky, zdroje vody, kempy a horská služba z OpenStreetMap, uložené v projektu a zobrazené hned po načtení (seskupené do shluků); přepínače typů je okamžitě zúží
- 📋 **Seznam míst** – spodní panel (na počítači levý panel) s místy v zobrazené oblasti nebo v okruhu 500 m / 1 km / 2 km, od nejbližšího; detail s nejbližší vodou, počasím a uložením
- ⛑️ **Stanice horské služby** – volitelná vrstva
- 🌤️ **Počasí v popupu** – předpověď na 12 h pro každé místo (teplota, vítr, srážky)
- 👤 **Účet** – registrace e-mailem a heslem nebo přes Google (Supabase Auth); mapa jde používat i bez přihlášení
- ⭐ **Moje místa** – přihlášený si uloží místo s poznámkou; místa vidí jen on, na mapě mají vlastní vrstvu
- 🔒 **Soukromí** – žádné sociální prvky, žádné sdílení souřadnic
- 📱 **Mobilní design** – optimalizováno pro použití v terénu

---

## Tech stack

- **Frontend:** HTML, CSS, JavaScript (bez build kroku)
- **Mapa:** Leaflet.js + Mapy.cz API, OpenTopoMap
- **Geodata:** OpenStreetMap, předem stažené z Overpass API do `data/` (skript `scripts/fetch_poi.py`); v prohlížeči se Overpass nevolá
- **Počasí:** Open-Meteo API, volané přímo z prohlížeče
- **Hosting:** GitHub Pages
- **Účty a data:** Supabase (Auth + Postgres s RLS), supabase-js z CDN jsdelivr

---

## Struktura

```
index.html            stránka s mapou
login.html            přihlášení
signup.html           registrace
css/main.css          styly
js/config.js          konfigurace (klíč k Mapy.cz, Supabase URL a publishable klíč)
js/config.example.js  vzor konfigurace
js/auth.js            Supabase Auth: registrace, přihlášení, Google, odhlášení
js/auth-page.js       formuláře na login.html a signup.html
js/account.js         tlačítko Přihlásit / uživatelský panel na mapě
js/map.js             mapa, místa z data/, značky a shluky, poloha, vrstvy, počasí
js/explore.js         hledání (Mapy.cz Suggest), přepínače typů, seznam a detail míst
js/places.js          Moje místa (tabulka saved_places)
js/icons.js           ikony Tabler vložené inline (generuje tools/build-icons.py)
data/                 místa v Beskydech z OpenStreetMap (GeoJSON + metadata)
scripts/fetch_poi.py  stažení míst z Overpass API do data/
vendor/               Leaflet.markercluster (lokální kopie)
supabase/schema.sql   tabulka saved_places a pravidla RLS
img/                  obrázky
```

---

## Klíč k Mapy.cz

Podklad mapy potřebuje API klíč k Mapy.cz.

1. Klíč získáš na [developer.mapy.com](https://developer.mapy.com/) (Můj účet → API klíče).
2. Vlož ho do `js/config.js`:
   ```js
   const MAPY_CZ_API_KEY = 'tvuj-klic';
   ```
   (vzor je v `js/config.example.js`).
3. Klíč je ve statickém webu vždy veřejně vidět. V administraci Mapy.cz ho proto omez jen na svoje domény (např. `tvuj-ucet.github.io` a `localhost`).

Bez klíče se stránka načte, ale podkladová mapa zůstane prázdná.

---

## Supabase (účty a Moje místa)

1. Založ projekt na [supabase.com](https://supabase.com/).
2. **Tabulka:** v *SQL Editoru* spusť celý soubor `supabase/schema.sql`. Vytvoří tabulku `saved_places` a pravidla RLS (každý vidí a maže jen svoje místa).
3. **Klíče:** z *Project Settings → API Keys* zkopíruj *Project URL* a *Publishable key* (`sb_publishable_…`, u starších projektů *anon public*) do `js/config.js`:
   ```js
   const SUPABASE_URL = 'https://abcdefgh.supabase.co';
   const SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_…';
   ```
   **Nikdy** sem nedávej *secret* ani *service_role* klíč – obchází RLS.
4. **Adresy:** v *Authentication → URL Configuration* nastav
   - *Site URL*: `https://tvuj-ucet.github.io/bivouachunter/`
   - *Redirect URLs*: `http://localhost:8000/**` a `https://tvuj-ucet.github.io/bivouachunter/**`

   Aplikace skládá adresu pro návrat (po potvrzení e-mailu i po Googlu) z aktuální stránky, takže funguje na obou.
5. **Google:** v *Authentication → Sign In / Providers → Google* zapni poskytovatele a vlož *Client ID* a *Client secret* z Google Cloud Console (*APIs & Services → Credentials → OAuth client ID*, typ *Web application*). Jako *Authorized redirect URI* v Googlu zadej `https://abcdefgh.supabase.co/auth/v1/callback` (přesnou adresu ukazuje Supabase u poskytovatele Google).

Bez vyplněných údajů k Supabase mapa funguje dál, jen přihlášení hlásí, že není nastavené.

---

## Data o místech (OpenStreetMap)

Přístřešky, zdroje vody a stanice horské služby pro Beskydy jsou uložené v `data/beskydy-poi.geojson`, datum stažení a počty podle typu v `data/beskydy-poi.meta.json`. Obnovíš je příkazem:

```bash
python3 scripts/fetch_poi.py
```

Skript potřebuje jen knihovnu `requests`. Oblast je v proměnné `BBOX` na začátku skriptu. Když Overpass neodpovídá, skript to zkusí třikrát a při neúspěchu nechá stávající data beze změny.

**Atribuce:** data © [přispěvatelé OpenStreetMap](https://www.openstreetmap.org/copyright), licence ODbL. Odkaz je i v pravém dolním rohu mapy.

---

## Spuštění lokálně

Stačí libovolný statický server, například ten vestavěný v Pythonu:

```bash
python3 -m http.server 8000
```

Pak otevři <http://localhost:8000>. Python server nezakazuje ukládání do cache, takže po změně JS nebo CSS obnov stránku natvrdo (Ctrl+Shift+R). Geolokace v prohlížeči funguje jen na `localhost` nebo přes HTTPS, ne při otevření souboru přes `file://`.

---

## Nasazení na GitHub Pages

V nastavení repozitáře zvol *Settings → Pages → Deploy from a branch* a jako zdroj vyber požadovanou větev a kořen (`/`). Všechny cesty v projektu jsou relativní, takže web funguje i na adrese `uzivatel.github.io/bivouachunter/`.

---

## Aktuální stav

Projekt je ve fázi aktivního vývoje (MVP). Původní Django backend byl nahrazen statickým webem.

### Hotovo ✅
- Interaktivní mapa s turistickým podkladem Mapy.cz
- Automatická geolokace při načtení (záložní pohled na Beskydy)
- Přístřešky, prameny, kempy a horská služba v Beskydech z lokálních dat (OSM), shluky značek
- Tlačítko „Hledat v této oblasti“ po pohybu mapou
- Účty přes Supabase (e-mail + heslo, Google)
- Moje místa – uložení s poznámkou, seznam, vlastní vrstva, mazání
- Hledání s našeptáváním, přepínače typů míst, seznam a detail ve spodním panelu
- Výběr vrstev – vrstevnice, stanice horské služby
- Počasí v popupu – teplota, vítr se směrem, srážky na 12 h
- Responzivní design pro mobil

### Plánováno 🔜
- Heatmapa vhodných míst z DMT/lidarových dat
- Analýza terénu – sklon a orientace svahu
- Zakázané zóny (NP, rezervace) z AOPK dat
- PWA + offline režim
- Internacionalizace (EN jako výchozí jazyk)

---

## Filozofie projektu

BivouacHunter není další sociální síť pro sdílení míst. Je to **osobní nástroj** – tichý, diskrétní, funkční. Místa nejsou hodnocena lajky, nejsou veřejně sdílena souřadnicemi. Bezpečnost a soukromí hikera jsou na prvním místě.

---

*Projekt vzniká jako osobní iniciativa solo hikerky z lásky k divočině a touze po klidném, bezpečném noclehu pod hvězdami.*