# 🏕️ BivouacHunter

> *Digitální protipól k sociálním sítím. Diskrétní a bezpečný průvodce divočinou.*

## Proč BivouacHunter?

Jako žena věnující se solo turistice a spaní venku vnímám dva zásadní problémy současných mapových aplikací:

- **Ztráta soukromí** kvůli masovému sdílení míst na sociálních sítích
- **Pocit nejistoty** při plánování noclehu o samotě

BivouacHunter je odpovědí na obojí. Namísto sdílení *instafriendly* souřadnic slouží jako **diskrétní a bezpečný průvodce divočinou** – aplikace, která hikerům umožňuje najít klidná místa pro bivakování na základě technických parametrů, nikoli popularity.

---

## Co aplikace umí

BivouacHunter je teď **čistě statický web** (HTML, CSS, JavaScript) bez backendu. Běží na GitHub Pages a data si stahuje přímo z veřejných API.

- 🗺️ **Turistická mapa** – podklad Mapy.cz s turistickými značkami, volitelně vrstevnice z OpenTopoMap
- 📍 **Automatická geolokace** – mapa se zazoomuje na tvou polohu; když polohu nepovolíš, ukáže Beskydy
- 🔍 **Hledání v okolí** – přístřešky a zdroje vody z OpenStreetMap na viditelné ploše mapy („Hledat v této oblasti“)
- 🚑 **Stanice horské služby** – volitelná vrstva
- 🌤️ **Počasí v popupu** – předpověď na 12 h pro každé místo (teplota, vítr, srážky)
- 🔒 **Anonymita** – žádné účty, žádné sociální prvky, žádný vlastní server
- 📱 **Mobilní design** – optimalizováno pro použití v terénu

---

## Tech stack

- **Frontend:** HTML, CSS, JavaScript (bez build kroku)
- **Mapa:** Leaflet.js + Mapy.cz API, OpenTopoMap
- **Geodata:** Overpass API (OpenStreetMap), volané přímo z prohlížeče
- **Počasí:** Open-Meteo API, volané přímo z prohlížeče
- **Hosting:** GitHub Pages
- **Účty (plánováno):** Supabase

---

## Struktura

```
index.html            stránka s mapou
css/main.css          styly
js/config.js          konfigurace (API klíč k Mapy.cz)
js/config.example.js  vzor konfigurace
js/map.js             logika mapy, Overpass, počasí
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

## Spuštění lokálně

Stačí libovolný statický server, například ten vestavěný v Pythonu:

```bash
python3 -m http.server 8000
```

Pak otevři <http://localhost:8000>. Geolokace v prohlížeči funguje jen na `localhost` nebo přes HTTPS, ne při otevření souboru přes `file://`.

---

## Nasazení na GitHub Pages

V nastavení repozitáře zvol *Settings → Pages → Deploy from a branch* a jako zdroj vyber požadovanou větev a kořen (`/`). Všechny cesty v projektu jsou relativní, takže web funguje i na adrese `uzivatel.github.io/bivouachunter/`.

---

## Aktuální stav

Projekt je ve fázi aktivního vývoje (MVP). Původní Django backend byl nahrazen statickým webem.

### Hotovo ✅
- Interaktivní mapa s turistickým podkladem Mapy.cz
- Automatická geolokace při načtení (záložní pohled na Beskydy)
- Hledání přístřešků a pramenů přes Overpass API (OSM)
- Tlačítko „Hledat v této oblasti“ po pohybu mapou
- Filtrační panel – zdroj vody, přístřešek
- Výběr vrstev – vrstevnice, stanice horské služby
- Počasí v popupu – teplota, vítr se směrem, srážky na 12 h
- Responzivní design pro mobil

### Plánováno 🔜
- Účty přes Supabase a privátní spoty pro přihlášeného uživatele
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