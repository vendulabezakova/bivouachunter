# BivouacHunter 🏕️

> Digitální protipól k sociálním sítím. Diskrétní a bezpečný průvodce divočinou.

## Proč BivouacHunter

Jako žena, která chodí solo a spí venku, vnímám u mapových aplikací dva problémy:

- **Soukromí:** místa se masově sdílejí na sociálních sítích.
- **Nejistota:** plánovat nocleh o samotě je stresující.

BivouacHunter je osobní nástroj. Místo sdílení „instafriendly“ souřadnic pomáhá najít klidná místa pro bivak podle praktických informací, ne podle popularity.

---

## Co aplikace umí

BivouacHunter je statický web (HTML, CSS, JavaScript) bez vlastního serveru. Běží na GitHub Pages, data čerpá z veřejných zdrojů a účty a uložená místa drží Supabase. První pokrytá oblast jsou **Beskydy**.

- **Turistická mapa:** podklad Mapy.cz s turistickými značkami, volitelně vrstevnice z OpenTopoMap.
- **Hledání:** pole „Kam jdeš?“ s našeptáváním (Mapy.cz Suggest API, Česko a Slovensko).
- **Místa v Beskydech:** přístřešky, zdroje vody, kempy a stanice horské služby z OpenStreetMap. Data jsou uložená v projektu, zobrazují se hned po načtení a seskupují se do shluků. Přepínače typů je okamžitě zúží.
- **Seznam míst:** spodní panel na mobilu (na počítači levý panel). Ukazuje místa v zobrazené oblasti nebo v okruhu 500 m, 1 km či 2 km od nejbližšího.
- **Detail místa:** vzdálenost, nejbližší voda, počasí na dalších 12 hodin a uložení do Mých míst.
- **Poloha:** mapa se po načtení přiblíží na tvoji polohu, bez povolení ukáže Beskydy.
- **Účet:** registrace e-mailem a heslem nebo přes Google (Supabase Auth). Mapu jde používat i bez přihlášení.
- **Moje místa:** přihlášený uživatel si uloží místo s poznámkou. Vidí je jen on a mají vlastní vrstvu na mapě.
- **Soukromí:** žádné sociální prvky, žádné sdílení souřadnic.

---

## Technologie

- **Frontend:** HTML, CSS, JavaScript bez build kroku
- **Mapa:** Leaflet, Leaflet.markercluster, Mapy.cz API, OpenTopoMap
- **Geodata:** OpenStreetMap, předem stažené z Overpass API do `data/` (skript `scripts/fetch_poi.py`). V prohlížeči se Overpass nevolá.
- **Počasí:** Open-Meteo, volané přímo z prohlížeče
- **Ikony:** Tabler Icons (MIT), vložené inline
- **Hosting:** GitHub Pages
- **Účty a data:** Supabase (Auth a Postgres s RLS), supabase-js z CDN jsdelivr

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
js/account.js         tlačítko Přihlásit a uživatelský panel na mapě
js/map.js             mapa, místa z data/, značky a shluky, poloha, vrstvy, počasí
js/explore.js         hledání, přepínače typů, seznam a detail míst
js/places.js          Moje místa (tabulka saved_places)
js/icons.js           ikony Tabler vložené inline (generuje tools/build-icons.py)
data/                 místa v Beskydech z OpenStreetMap (GeoJSON a metadata)
scripts/fetch_poi.py  stažení míst z Overpass API do data/
vendor/               Leaflet.markercluster (lokální kopie)
supabase/schema.sql   tabulka saved_places a pravidla RLS
img/                  obrázky
```

---

## Nastavení

### Klíč k Mapy.cz

1. Klíč získáš na [developer.mapy.com](https://developer.mapy.com/) (Můj účet, API klíče).
2. Vlož ho do `js/config.js` (vzor je v `js/config.example.js`):
   ```js
   const MAPY_CZ_API_KEY = 'tvuj-klic';
   ```
3. Klíč je ve statickém webu vždy veřejně vidět. V administraci Mapy.cz ho proto omez na svoje domény (např. `tvuj-ucet.github.io` a `localhost`). Pro lokální vývoj přidej i variantu s portem, např. `localhost:8000`.

Bez klíče se stránka načte, ale podkladová mapa zůstane prázdná.

### Supabase

1. Založ projekt na [supabase.com](https://supabase.com/).
2. **Tabulka:** v SQL Editoru spusť celý soubor `supabase/schema.sql`. Vytvoří tabulku `saved_places` a pravidla RLS (každý vidí a maže jen svoje místa).
3. **Klíče:** z Project Settings, API Keys zkopíruj Project URL a Publishable key (`sb_publishable_…`) do `js/config.js`:
   ```js
   const SUPABASE_URL = 'https://abcdefgh.supabase.co';
   const SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_…';
   ```
   Nikdy sem nedávej secret ani service_role klíč, obchází RLS.
4. **Adresy:** v Authentication, URL Configuration nastav
   - Site URL: `https://tvuj-ucet.github.io/bivouachunter/`
   - Redirect URLs: `http://localhost:8000/**` a `https://tvuj-ucet.github.io/bivouachunter/**`

   Aplikace skládá adresu pro návrat (po potvrzení e-mailu i po přihlášení přes Google) z aktuální stránky, takže funguje na obou.
5. **Google:** v Authentication, Sign In / Providers, Google zapni poskytovatele a vlož Client ID a Client secret z Google Cloud Console (APIs & Services, Credentials, OAuth client ID, typ Web application). Jako Authorized redirect URI v Googlu zadej `https://abcdefgh.supabase.co/auth/v1/callback`.

Bez vyplněných údajů k Supabase mapa funguje dál, jen přihlášení hlásí, že není nastavené.

---

## Data o místech

Přístřešky, zdroje vody, kempy a stanice horské služby pro Beskydy jsou v `data/beskydy-poi.geojson`. Datum stažení a počty podle typu jsou v `data/beskydy-poi.meta.json`. Obnovíš je příkazem:

```bash
python3 scripts/fetch_poi.py
```

Skript potřebuje jen knihovnu `requests`. Oblast je v proměnné `BBOX` na začátku skriptu. Když Overpass neodpovídá, skript to zkusí třikrát a při neúspěchu nechá stávající data beze změny.

Data o místech vycházejí z OpenStreetMap a mohou být neúplná nebo zastaralá. Zdroj vody či přístřešek je vždy potřeba ověřit na místě.

**Atribuce:** data © [přispěvatelé OpenStreetMap](https://www.openstreetmap.org/copyright), licence ODbL. Odkaz je i v pravém dolním rohu mapy.

---

## Spuštění lokálně

Stačí libovolný statický server, například ten vestavěný v Pythonu:

```bash
python3 -m http.server 8000
```

Pak otevři <http://localhost:8000>. Python server nezakazuje ukládání do cache, takže po změně JS nebo CSS obnov stránku natvrdo (Ctrl+Shift+R). Geolokace funguje jen na `localhost` nebo přes HTTPS, ne přes `file://`.

---

## Nasazení na GitHub Pages

V nastavení repozitáře zvol Settings, Pages, Deploy from a branch, větev `main` a složku `/ (root)`. Všechny cesty jsou relativní, takže web funguje i na adrese `uzivatel.github.io/bivouachunter/`.

Do doby ostrého spuštění mají stránky `noindex`, aby se web neobjevoval ve vyhledávačích.

---

## Stav projektu

Projekt je ve fázi MVP a aktivně se vyvíjí. Původní Django verze je uložená pod tagem `django-verze`.

### Hotovo

- Mapa s turistickým podkladem Mapy.cz a automatickou polohou
- Přístřešky, prameny, kempy a horská služba v Beskydech z lokálních dat, se shluky značek
- Hledání s našeptáváním, přepínače typů, seznam a detail míst ve spodním panelu
- Počasí v detailu místa (teplota, vítr, srážky na 12 hodin)
- Účty přes Supabase (e-mail a heslo, Google)
- Moje místa: uložení s poznámkou, seznam, vlastní vrstva, mazání
- Výběr vrstev (vrstevnice, stanice horské služby)
- Responzivní rozložení pro mobil i počítač

### Plánováno

- Zóny z dat AOPK: kde se smí a nesmí spát (po ověření pravidel u správy CHKO)
- Úprava vzhledu a landing page s ukázkou
- Ochrana soukromí, analytika bez cookies, odběr novinek
- PWA a offline základ
- Rovné plochy z výškového modelu terénu (později)
- Anglická verze

---

## Filozofie

BivouacHunter není další sociální síť pro sdílení míst. Je to tichý, diskrétní a funkční nástroj. Místa se nehodnotí lajky a nesdílejí se souřadnicemi. Na prvním místě je bezpečí a soukromí hikera.

*Projekt vzniká jako osobní iniciativa solo hikerky z lásky k divočině a touhy po klidném noclehu pod hvězdami.*
