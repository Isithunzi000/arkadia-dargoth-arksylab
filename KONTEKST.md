# ArkSylab dla Dargoth — kontekst, ustalenia i zweryfikowana wiedza

Dokument trwały projektu `Isithunzi000/arkadia-dargoth-arksylab` (publiczny, licencja pluginu `AGPL-3.0`, gałąź `main`).
Aktualizowany w commitach etapów. Zastępuje wiedzę trzymaną wyłącznie w czacie — po kompaktowaniu kontekstu pracę wznawia się wyłącznie z `KONTEKST.md` i `PLAN.md` na `main`.

## 1. Cel i zakres

Etap 2: cienki adapter/plugin ES Module dla klienta Dargoth nad gotową, zamrożoną biblioteką `arksylab-js`.
Biblioteka nie jest modyfikowana. Cała logika szyfrowania, tabel sylab, ramek, limitów, komend, pomocy i reducera szerokości pochodzi z `vendor/` (dokładna kopia plików z tagu biblioteki).

## 2. Pin biblioteki (ZAMROŻONA)

- Repozytorium biblioteki: `Isithunzi000/arksylab-js` (nie wolno tam już niczego zmieniać: kod, dokumentacja, wersja, tagi, npm).
- Wersja: `1.1.2`, tag `v1.1.2`.
- Commit tagu: `a555a07da85e37c78e2a44d47da03f8906f19baa`.
- Obiekt adnotowanego tagu: `619bdc45bcfcf4da41f1acc30d8a435989c2af55`.
- Adres archiwum tagu: `https://codeload.github.com/Isithunzi000/arksylab-js/tar.gz/refs/tags/v1.1.2`.
- SHA-256 pobranego pliku `tar.gz` tagu: `b245f70b37094dbc1efdf261b51f9f7f3c48cdcbbfc00411aeda5330db0528ef`.
- npm `arksylab-js@1.1.2` (opublikowane jako `latest`): integrity `sha512-ztMag1ISvG0BWKWi6zTg3bBQafKb12zIKKv/SrFZyPl4J01aCwvbS5O/lz9YOI+fvw4Uj/v+so1WI+qYXBKvbw==`; 12 plików `src/*.js` identycznych bajtowo z tagiem.
- Vendor obejmuje **12 plików `.js`**, zachowując układ katalogów: `vendor/*.js` oraz `vendor/profile/arkadia.js` i `vendor/profile/generic.js` (obie eksportowane przez `vendor/index.js`).
- Wersja pluginu jest niezależna od biblioteki: **`1.0.0`** (zgodnie `plugin.json` pole `version` i `metadata.version` oraz wartość `version` zwracana z `init()`). `stableId = 'arksylab'`, `entryPoint = "index.ts"`.
- Licencje w `plugin.json` (`licenses`): plugin `AGPL-3.0` + dołączona biblioteka `arksylab-js` `MIT` (dokładna linia z pliku licencji: `Copyright (c) 2026 Isithunzi`), plus `THIRD-PARTY-NOTICES.md` z treścią licencji MIT.
- Publikacja pluginu na npm: **nie** (bez osobnego polecenia). Dystrybucja: GitHub tag + GitHub Release (załączniki `.js` ESM do ładowania z adresu URL oraz `.zip` źródeł płaskich do importu w edytorze klienta).

## 3. Wiążące reguły właściciela

1. **GitHub tag i GitHub Release są wymagane.** Seal wersji i jej GitHub Release (tag `v1.0.0` + opublikowany Release z załącznikami) to jedna jednostka pracy w kroku wydania — nie odkłada się tego na osobne polecenie.
2. **Marketplace zakazany bez osobnego jawnego polecenia.** Nie wolno publikować do katalogu Dargoth/Vercel ani uruchamiać żadnych wywołań (także tylko do odczytu / sondujących) do `arkadia-package-publish` lub API katalogu. GitHub (commity, tagi, Releases) jest dozwolony i wymagany.
3. **Dowód red→green lokalny.** Najpierw nowy test uruchomiony na starym kodzie lokalnie (nigdy przez CI jako miejsce dowodu). Zapisujemy w rejestrze postępu polecenie, kod wyjścia, liczbę i nazwy padniętych testów na Node 20 i Node 24. Potem implementacja i test w **jednym atomowym commicie**. Przed commitem pełny zestaw przechodzi lokalnie (`npm test`, `tsc --noEmit`, build i smoke, vendor check) wyłącznie na Node 24 (polecenie właściciela 2026-12-22: zero macierzy i zero testów na Node 20/22 — szkoda czasu). CI na GitHub ma służyć tylko do potwierdzenia — każdy commit na `main` ma mieć zielone CI zanim zacznie się kolejny etap. Bez force-push. Nigdy nie zostawiać czerwonych commitów na `main`.
4. **GitHub wyłącznie przez REST API + PAT** z pliku projektu (linia 3 `/mnt/agents/upload/Arkadia Github API.txt`). Nigdy wtyczka MCP GitHub. PAT nigdy nie jest drukowany ani zapisywany do plików w `work`/`output` lub repo. Tokeny nie wkleja się do treści repo.
5. **Zero wulgaryzmów i zero danych wrażliwych w repozytoriach GitHub** (kod, testy, dokumentacja, komunikaty commitów, opisy release). Nazwy postaci i graczy z logów, nazwisko własne NPC z logów oraz hasło postaci są zakazane w repo — także w tekście testu higieny. Test higieny przechowuje wyłącznie skróty SHA-256 zakazanych fraz i porównuje z nimi skróty wyrazów z plików. Przykłady w testach i dokumentacji są syntetyczne (`Alabaster`, `X`, `<cel>`, `karczmarz` — bez przepisywania zrzutów z logów). Repozytorium `arkadia-old-sources` jest prywatne — jego treści nigdy nie mogą wyciec do publicznego repo.
6. **Komunikacja z właścicielem:** po polsku, konkretnie, zwięźle, bez wulgaryzmów i bez własnego żargonu falowego w tekstach publicznych. Pytania wyłącznie zwykłym tekstem — nigdy menu przyciskowe (`ask_user` nieużywane). Nie moralizować o kluczach. Odrzuconych propozycji nie wrzucać ponownie do raportów. Czas podawać polski (CET/CEST).
7. **Jedna postać = jedna sesja gry.** W testach na żywo po zmianie opcji przywracać wartości wyjściowe i kończyć sesję komendą `zakoncz`. Dane logowania do gry przekazywać wyłącznie przez zmienne środowiskowe do procesu testowego, nigdy w treści skryptu ani w plikach. Nie dotykać innych postaci właściciela.
8. **Zapis wiedzy w repo.** `KONTEKST.md` i `PLAN.md` (wraz z rejestrem postępu) aktualizowane na bieżąco w commitach.

## 4. Środowisko i narzędzia (zweryfikowane)

- Sandbox: Linux, Python 3.12 (w tym Playwright Python), Node domyślny systemowy `v20.20.2`, npm `11.19.0`.
- **Testy i bramki lokalne wyłącznie na Node 24** (`v24.24.0`). Bezpośrednia ścieżka binarki (szybsza niż `npm exec`): katalog `/root/.npm/_npx/387698761821791d/node_modules/node/bin` dopisywany na początek `PATH` (`export PATH="/root/.npm/_npx/387698761821791d/node_modules/node/bin:$PATH"` → `node --version` = `v24.24.0`). Gdyby katalog npx zniknął, odzyskać przez `npm exec --yes --package=node@24 -- node -e "process.stdout.write(process.execPath)"`. CI ma pojedynczą nogę `node-version: ['24.x']`. `target: es2020` esbuilda pozostaje bez zmian (wymóg przeglądarki i workera klienta, nie Node). Node 24 `node --test` sam odkrywa pliki `.ts` — w `package.json` zawsze jawnie `"test": "node --test tests/*.test.mjs"`, a pomocnicze pliki testowe w `tests/helpers/` poza globem.
- npm 11 domyślnie blokuje skrypty `postinstall` (`allowScripts`): typy pluginu pobieramy jawnie przez `npm run types` (`arkadia-plugin types` z pakietu wrappera). Po `npm ci` w CI zawsze krok `npm run types`.
- Wersje devDependencies (przypięte przez `package-lock.json`, instalowane z `--save-exact`):
  - `esbuild` `0.28.2`
  - `typescript` `7.1.2` (`tsc` natywne v7 — uważać na wyprowadzanie typów z `.js`, patrz sekcja 8)
  - `"@arkadia/plugin-types": "npm:@dargoth-client/plugin-types@1.0.1"` (alias wrappera)
- Chromium do Playwright: `/usr/bin/chromium` (Firefox nieobecny w cache — test w Chromium wystarcza na wymaganie „w Chromium albo Firefox”).
- Lokalny serwer HTTP dla testów wtyczki w przeglądarce (strona na `https://delwing.github.io`):
  - wymagane nagłówki `Access-Control-Allow-Origin: *`, `Access-Control-Allow-Private-Network: true`, `Content-Type: text/javascript; charset=utf-8` i obsługa `OPTIONS` (preflight z `Access-Control-Allow-Private-Network: true`);
  - Chromium uruchamiać z argumentami `--disable-features=LocalNetworkAccessChecks,BlockInsecurePrivateNetworkRequests` (bez tego Chrome blokuje dostęp publicznej strony do loopback z komunikatem o `loopback address space`);
  - w `add_init_script` ustawiać `localStorage.setItem('proxyMode', 'direct')` (zwykły napis `direct`, NIE `JSON.stringify`), żeby połączenie do gry szło w trybie `direct` bez zewnętrznego proxy sesji;
  - kreator pierwszego uruchomienia (`#first-run-modal`) przesłania formularz — zamknąć przyciskiem `Pomiń kreator`.

## 5. Zweryfikowane fakty o kliencie Dargoth (źródło + test przeglądarkowy)

Repozytorium referencyjne: `Delwing/arkadia-web-client-extension`, master `adbdca38b73bbd80776370eb33283e1d35e12243`; wdrożony klient `https://delwing.github.io/arkadia-web-client-extension/`.

### 5.1 `window.client`, GMCP, typy API

- `src/web/main.ts:203` ustawia bezwarunkowo `window.client = mudClient` (instancja `MudClient` z warstwy web, nie `Client`).
- `src/web/MudClient.ts:849–859` `sendGmcp(path, payload = {})` wysyła GMCP po WebSocket we wszystkich trybach (`direct`, `helper`, `proxy`). `src/shared/socket/gmcp.ts:56–59` koduje `<path> <data>`; dla pominiętego payloadu idzie `<path> {}` — zweryfikowano na serwerze i w przeglądarce, że serwer ignoruje `{}` i odsyła pełną paczkę.
- `api.gmcp` (`src/client/PluginApi/gmcp.ts:19–26`) ma tylko `get()` (lustro globalne `globalThis.gmcp`). W `ClientEvents` i `CommandOptions` nie ma wysyłki GMCP. Dlatego żądania GMCP (`char.options`, `char.info`) realizujemy przez osobny moduł `src/gmcpBridge.ts` z wywołaniem `globalThis.client.sendGmcp(pkg)` po sprawdzeniu `typeof fn === 'function'` (`fn.call(clientObj, pkg)`). **Nigdy** nie wysyłać surowych bajtów `buildGmcpRequest()` z biblioteki przez `api.command.send` (to ramka telnet IAC SB 201, nie komenda tekstowa).
- Lustro GMCP (`src/client/gmcp.ts`): klucze z małych liter, `char.options` łączone klucz po kluczu. Dla reducera szerokości podawać **surowy payload zdarzenia `gmcp.char.options`**, nie scalone lustro. Uwaga: `char.options` wywołuje też `char.options.info`, gdzie `screen_width` jest tablicą wartości (`[0,40,60,80,100,150,200]`) — reducera karmić wyłącznie `gmcp.char.options`.

### 5.2 Komendy, hooki, aliasy, lokalne echo

- `src/client/CommandProcessor.ts:35–89` kolejność: (1) `commandHooks` (`null` = nic nie wysłać do gry i przerwać; `undefined` = bez zmian), (2) `stripPolishCharacters`, (3) mapa, (4) skróty obiektów `@X` → `ob_<num>`, (5) aliasy (pierwszy trafiony wygrywa; nieznany `/\w+` wypisuje `Nieznany alias`), potem `sendEvent('command')` i wysyłka.
- `src/client/scripts/commandPreserveCaseMode.ts:22–53`: bez `options.preserveCase === true` komenda jest zamieniana na małe litery, chyba że zaczyna się od prefiksu z listy (`powiedz`, `'`, `krzyknij`, `szepnij`…). `ppowiedz`, `pkrzyknij`, `"` **nie są** na liście — dlatego każdą wygenerowaną komendę wysyłamy przez `api.command.send(gameCmd, false, { preserveCase: true })`. Parametr `echo = false` wyłącza lokalne echo komendy (`Client.ts:263–270`), żeby 3700-znakowa linia nie lądowała na ekranie gracza.
- `api.command.send` (`src/client/PluginApi/command.ts:116–118`) woła `ctx.client.sendCommand` — przechodzi przez `commandHooks` (brak rekursji, bo wysyłamy już nośnik gry lub `opcje …`, a hook reaguje tylko na `as`/`ash`/`/arksylab`).
- Hooki rejestrowane `api.commandHooks.register(cb, 100)` (wysoki priorytet, przed domyślnymi) — automatycznie czyszczone przez `ctx.onCleanup`, ale w `destroy()` i tak wywołujemy `api.commandHooks.unregister(id)`.
- `api.aliases.register` nie nadaje się dla `as`/`ash`/`/arksylab`, bo aliasy działają po usunięciu ognisków diakrytycznych i po stripowaniu; `commandHooks` widzi pełną diakrytykę.

### 5.3 Triggery, bufor ANSI, output, zdarzenia, postacie, UI

- `src/client/Triggers.ts:222`: triggery regex domyślnie dopasowują `plainLine` i filtrują po CSS `type` tylko przy `isType`/`matchWhen`. Rejestrujemy `api.triggers.register(LINE_PATTERN, cb, 'arksylab')` i w callbacku **ignorujemy argument typu**. Zwrócenie `null` z triggera chowa linię — z triggera mowy nigdy nie zwracamy `null`.
- `src/client/ansi/AnsiAwareBuffer.ts`: właściwość tekstowa bufora to `segment.state` (FormatStateSnapshot), NIE `segment.style` (zweryfikowano błędnym odczytem i potwierdzono poprawnym). `text` zwraca sklejony tekst, `length` długość, `slice` kopiuje z zachowaniem stanów segmentów. `replace(range, text, style)` (`:395–406`) usuwa zakres i wstawia nowy tekst jako jeden segment ze stylem `style` (`api.colors.fromHex(hex)` zwraca `{ foreground: { space: 'hex', color: hex } }` — `src/client/PluginApi/output.ts:84`), zachowując segmenty poza zakresem.
- `api.output.print` przyjmuje `string | AnsiAwareBuffer | TextSelection` i dokleja do bufora bez dodawania `\n` — wielolinijkowy tekst pomocy/statusu drukować linia po linii (`text.split('\n')`).

- `src/client/PluginApi/events.ts:85–105`: `api.events.on` woła `ctx.client.on` bez `ctx.track` — **nie jest czyszczone automatycznie** przy wyładowaniu pluginu. Używać `api.events.on(ev, fn, { signal: ac.signal })` ORAZ jawnie `api.events.off(ev, fn)` w `destroy()`, a na koniec `ac.abort()`.
- `api.storage.character` podąża za aktywną postacią; `storage.character.onChange(key, cb)` porównuje `JSON.stringify` i pomija callback, jeśli wartość jest identyczna (`storage.ts:88–94`). Przełączenie postaci obsługujemy przez `api.character.onChange(cb)` (auto-śledzone przez `ctx.track`) i wtedy przeładowujemy stan postaci oraz czyścimy cache RAM i kolejki/timer'y.

- UI popup (`src/client/PluginApi/ui/popups.ts`): `registerPersistentPopup({ id, title, createContent, initialWidth, initialHeight, pinned: false })` zwraca `Promise<PersistentPopupHandle>` (`open`, `close`, `isOpen`). String w `PopupContent` jest renderowany przez `dangerouslySetInnerHTML` — dlatego `createContent` zwraca wyłącznie węzeł DOM (`document.createElement`, `textContent`, zero `innerHTML`/`outerHTML`/`insertAdjacentHTML`). Popupy i `api.ui.addPopupMenuEntry` są auto-czyszczone przez `ctx.onCleanup`, ale w `destroy()` jawnie zamykamy popup i usuwamy wpis menu (`remove()`). Okno samo się nie otwiera w `init()` (auto-otwarcie tylko gdy gracz wcześniej je przypiął).

### 5.4 Ładowanie pluginów, ZIP import, `odmien` i obiekty w kliencie

- `src/client/PluginManager.ts:49` (`loadPlugin`), `:281–292` (`loadAsModule`: dynamiczny `import(url + '?_t=' + Date.now())` — pojedynczy plik ESM dla ładowania z URL), `:352` (`reloadPlugin` = unload + load). `stableId` walidowane do 1–64 znaków `[A-Za-z0-9._-]` i unikalności; `PluginManager.claimStableId` (`:322–325`) odczytuje `stableId` z **eksportu nazwanego modułu** (`export const stableId = 'arksylab'`), a `PluginInfo` w typach ma tylko pola `name`, `version`, `author?`, `description?` (`stableId` nie jest polem zwracanego `PluginInfo`).
- Alias klienta `/reload-plugins [nazwa|url]` (`src/client/main.ts:231`) przeladowuje wtyczkę przez `PluginManager`.
- `src/client/scripts/externalScripts.ts`: pobranie `?add-script=<url>` ładuje wtyczkę URL automatycznie przy starcie (wykorzystane w weryfikacji Playwright).
- `src/web/pluginImport.worker.ts`: import ZIP zakłada `plugin.json` w korzeniu archiwum (`entryPoint`), pomija pliki z kropką i `node_modules`, rozwiązuje wyłącznie importy `./` i `../` (dokleja `.ts`/`.js`/`.json`, gdy brak rozszerzenia) i bundluje `esbuild-wasm` z `format: 'esm'`, `target: 'es2020'`, `stdin` = `export * from 'entry'`. Ponowny import tego samego ZIP tworzy nowy wpis z nowym ID (`Date.now()`) — opisać to w `README.md`. Worker `onResolve` przechwytuje wyłącznie importy zaczynające się od `.` (`./` lub `../`); jeśli ścieżka nie kończy się na `.ts`/`.js`/`.json`, dokleja pierwsze istniejące z listy `.ts`, `.js`, `.json`. Dlatego **każdy import runtime w `index.ts` i `src/**` musi być względny (`./` lub `../`) z pełnym rozszerzeniem `.ts` lub `.js`**, a typy z pakietu tylko przez `import type` (esbuild loader `ts` usuwa je w całości z bundla — zero zewnętrznych specyfikatorów w wynikowym ESM). Import wtyczki z URL przez `PluginManager` też wymaga bundla bez zewnętrznych importów (poza ewentualnymi type-only usuniętymi przy buildzie).
- `src/client/scripts/odmiana.ts` + `odmianaStore.ts`: klient sam pasywnie parsuje wypisy `odmien` i zapisuje do IndexedDB `ArkadiaOdmiana` — adapter tego nie rusza i nie gaguje cudzych wypisów; trzyma własny cache w RAM.
- `api.objects.getObjectsOnLocation()` (`src/client/ObjectManager.ts`): obiekty z `objects.data` mają `desc` (opis bazowy w mianowniku), `num`, `shortcut`. Klient wysyła `Core.Supports.Add` z `Objects 1` oraz `Gmcp_msgs 1` i `Core.Options.Set base64_gmcp_msgs` — pakiety `objects.*` płyną w Dargoth.
- Logowanie w UI klienta (`src/web/auth/AuthOverlay.tsx`): `#login-character`, `#login-password`, `#login-submit` (`connection.signIn({ character, password })`); `#connect-button` łączy bez logowania; `#message-input` to pole komend.

### 5.5 Wyniki testu Playwright na wdrożonym kliencie (Chromium, 2026-12-22)

Wykonano jednorazową sondę ESM (nie kod ArkSylab), załadowaną przez `?add-script=` z lokalnego serwera HTTP, plus logowanie do prawdziwej gry przez formularz UI klienta i wylogowanie:

- `window.client` oraz `window.client.sendGmcp` dostępne: **tak**.
- Wtyczka URL ESM załadowana przez `PluginManager`: **tak** (`probeLoadedViaUrl: true`).
- `commandHooks` (priorytet 100) widzi diakrytykę przed `stripPolishCharacters`: odebrano dokładnie napis `as __BLOCK__ żółć śźęą`, a zwrot `null` nie wysłał nic do gry.
- `AnsiAwareBuffer.replace` z `api.colors.fromHex`: bufor początkowo `Prefix: ` (`#ff8800`) + `wirepayload` (`#00ff00`), po `replace` części wire segmenty to `[{ text: 'Prefix: ', fg: '#ff8800' }, { text: '[#] decoded', fg: '#b48cff' }]`. Prefiks i jego kolor bez zmian, wstawiony tekst z `<b>html</b>` pozostaje zwykłym tekstem (`text` zawiera literalnie `<b>html</b>`).
- Logowanie przez `#login-submit`: formularz zniknął (`display: none`), pierwszy otrzymany przez `api.events.on('gmcp.char.info', …)` pakiet miał `race = 'gnom'`.
- `window.client.sendGmcp('char.info')` i `window.client.sendGmcp('char.options')` z poziomu przeglądarki: realne odpowiedzi serwera przyszły do listenerów pluginu (`char.options.screen_width` = `0`), lustro `gmcp.char.info.race` = `'gnom'`.
- `/reload-plugins probe.js` wpisane do pola komend klienta: `initCount` 1 → 2, `destroyCount` 0 → 1, `errors: []`. Po ponownym `sendGmcp('char.info')` nowy pakiet trafił **wyłącznie** do instancji 2 (`insts` nowych zdarzeń = `[2]` — brak przecieku nasłuchu instancji 1). Hook komend po reloadzie wywołał się dokładnie **1 raz** na jedno polecenie (`hookDeltaAfterReload: 1`).
- Trigger otrzymał `type = 'combat.avatar'` dla linii `/fake ProbeColor: test` i mimo tego poprawnie podmienił zakres przez `line.replace` — dowód w praktyce, że filtrowanie mowy po typie CSS łamałoby dekodowanie.
- Wylogowanie komendą `zakoncz` wysłane przez `api.command.send('zakoncz', false)`: socket zamknięty (`isSocketOpen() === false`).

## 6. Zweryfikowane reguły serwera Arkadii (pomiary na żywo)

Pomiary wykonane wcześniej na sesji testowej (zakończonej poprawnie komendą `zakoncz`, z przywróceniem opcji wyjściowych). Nie przepisywać do repo żadnych imion postaci ani NPC z tych logów.

- Stan wyjściowy: pozycja mapy, `room.info.exits` zawiera `dol`, komenda `d` przenosi do tawerny z NPC. Opcje startowe `screen_width: 0`, `autocorrect: 1` (GMCP `char.options`).
- GMCP: zarówno żądanie `char.info` jak i `char.info {}` zwraca pełne `char.info`; zarówno `char.options` jak i `char.options {}` zwraca pełne `char.options` (37 pól).
- **`odmien`:**
  - Przyjmuje tylko podstawową formę mianownika: słowo kluczowe (z `Rozpoznawane nazwy`) albo pełny opis bazowy wielowyrazowy małymi literami. Zwraca 6 linii przypadków w stałej kolejności `Mianownik`, `Dopelniacz`, `Celownik`, `Biernik`, `Narzednik`, `Miejscownik` oraz linię `Rozpoznawane nazwy: a, b, c i d.` (parsowanie listy przez podział `/,\s*|\s+i\s+/` po usunięciu końcowej kropki).
  - Odrzuca formy odmienione i zapis z wielkich liter (`Odmien <kto/co>?`, bez tabeli przypadków).
  - Gdy gracz już poznał imię NPC (`przedstaw sie`), odpowiedź na dawny opis bazowy zawiera już odmianę imienia NPC (`Mianownik` = imię). Dlatego **cache odmian kluczujemy znormalizowaną frazą zapytania, nigdy samym polem `Mianownik` z odpowiedzi**.
- **`szepnij`** (celownik — `komu?`):
  - Działa dla pełnego wielowyrazowego Celownika (`Szepczesz do <cel w bierniku/podobnie>: …`, `verb: 'szepczesz'`, `mid` zaczyna się od ` do ` i mieści się w limicie 200 znaków `LINE_PATTERN`), dla słowa kluczowego w Celowniku oraz dla `ob_<num>` (czyli skróty `@` rozwijane przez klienta do `ob_<num>` też działają na serwerze).
  - Podanie mianownika daje tekst serwera `Szepnij komu co?` — linia ta nie pasuje do `LINE_PATTERN`, plugin jej nie gaguje i nie zmienia.
- **`powiedz do <kogo>`**: wymaga **Dopełniacza** (`kogo?`). Mianownik lub Celownik dają `Do kogo chcesz sie odezwac?` (nie pasuje do `LINE_PATTERN`). Pełny wielowyrazowy Dopełniacz i słowo kluczowe w Dopełniaczu działają. Reakcja NPC (`… syczy: …`) ma czasownik spoza listy `LINE_PATTERN` — zostaje nietknięta.
- **Przysłówki i nośniki publiczne:**
  - `ppowiedz czesc …` — `czesc` traktowane jako treść (`Mowisz: Czesc …`), serwerowy słownik przysłówków jest wewnętrzny i nie znamy go z kodu klienta.
  - `ppowiedz wesolo …` → `Mowisz wesolo: …`; `ppowiedz wesolo do <cel> …` działa analogicznie.
  - Serwer bierze **najwyżej 1 wyraz przysłówka**: `ppowiedz spokojnie radosnie …` → `Mowisz spokojnie: Radosnie …`.
  - `"` i `'` działają jak skróty nośnika, `pkrzyknij wesolo proba jeden` → `Krzyczysz wesolo: Proba jeden.`.
- **Macierz protokołu `arksylab-js` 1.1.2 na żywo:** 24/24 przypadków (12 przy `autokorekta +` z potwierdzeniem GMCP `1`, 12 przy `autokorekta -` z potwierdzeniem `0`) miało dokładnie 1 trafienie, 1 dokładną treść i poprawny prefiks linii. Pokryte: `powiedz` w powietrze, `powiedz do` wielowyrazowy Dopełniacz, `szepnij` wielowyrazowy Celownik, `'` i `"`, `ppowiedz` z przysłówkiem i z przysłówkiem+celem, diakrytyka UTF-8, maksymalny otwarty ładunek **1241 B** UTF-8 (wire 3734 znaki, komenda 3743 znaki — przy `screen_width: 0` serwer nie łamie linii), **1214 B** kluczowy, 0 fałszywych trafień przy dekodowaniu kluczowego z `key: null`. `deriveKey` wywołane 1 raz. `checkSend` przy 1242 B odrzucił `OVER_LIMIT` i nic nie wysłano.

## 7. Zamrożone decyzje projektowe adaptera (nie otwieramy ponownie odrzuconych wariantów)

### 7.1 Architektura plików i typów

- `plugin.json`: `entryPoint: "index.ts"`, `version` == `metadata.version` == `"1.0.0"`, `licenses` dla pluginu (`AGPL-3.0`) i biblioteki (`MIT`).
- `package.json`: `"private": true`, `"type": "module"`, brak `dependencies` runtime (biblioteka vendorowana i bundlowana), skrypty:
  - `"types": "arkadia-plugin types"`
  - `"typecheck": "tsc --noEmit"`
  - `"test": "node --test tests/*.test.mjs"`
  - `"build": "node scripts/build.js"`
- `tsconfig.json`: zgodny z `arkadia-plugin init` (`target: ES2022`, `module: ESNext`, `moduleResolution: Bundler`, `strict: true`, `noEmit: true`, `skipLibCheck: true`) plus `allowJs: true`, `checkJs: false`, `lib: ['ES2022', 'DOM', 'DOM.Iterable']`.
- **Jedno graniczne wejście do biblioteki: `src/engine.ts`.** Robocze sprawdzenie wykazało, że TypeScript 7 przy `allowJs: true` błędnie zawęża typy z `vendor/index.js` (`TS2353` dla opcji i unii zwrotów). W `src/engine.ts` robimy `import * as vendor from '../vendor/index.js'` i eksportujemy `export const engine = vendor as unknown as EngineExports` z jawnym interfejsem `EngineExports` (potwierdzone wcześniej `tsc` exit 0 i bundlem esbuild ESM ~59 kB importowalnym w Node). Żaden inny plik adaptera nie importuje bezpośrednio z `vendor/` — tylko `engine` z `src/engine.ts` (i typy z `@arkadia/plugin-types` jako `import type`).
- Wszystkie importy runtime w adapterze względne (`./`, `../`) z jawnym rozszerzeniem `.ts`, aby działał zarówno esbuild, jak i resolver ZIP workera (`esbuild-wasm` target `es2020`).
- Kod najwyższego poziomu modułów nie dotyka `document` ani `window` (żeby zbundlowany plik ESM dawał się zaimportować w Node w teście smoke). Kontakt z `window.client` wyłącznie wewnątrz funkcji i za strażnikiem `typeof`.

### 7.2 Wysyłka `as` / `ash` (`src/send.ts`)

Kontrakty z kodu `sendcheck.js` i `profile/arkadia.js` (1.1.2 — sprawdzone wprost w plikach):
- `profile.carrierCommands` = `['szepnij', 'powiedz', 'ppowiedz', 'krzyknij', 'pkrzyknij', "'", '"']`.
- `profile.adverbCarriers` = `['ppowiedz', 'pkrzyknij', '"']`. Nośniki bez gniazda przysłówka: `powiedz`, `krzyknij`, `szepnij`, `'` — dla nich `adverb` jest zawsze `null`.
- `checkSend({ profile, carrier, text, mode, hasPassphrase })` sprawdza kolejno: nośnik (`checkCarrier` względem `carrierCommands`), hasło przy `mode === 'keyed'`, limit bajtów UTF-8 samej treści `text` (`maxContentBytes`: 1241 B otwarte, 1214 B kluczowe). Zwraca `{ ok: true }` albo `{ ok: false, code, ... }`.
- `codec.encodeForSend(text, { mode, dialectId, key })` zwraca `{ wire, frame, dialectId, mode }` i rzuca wyjątek, gdy `wire.length > profile.maxWireChars` (`3736`). Adapter wywołuje go w `try/catch` po `checkSend`.
- `buildSendLine({ profile, mode, carrier, adverb = null, recipient = null, wire })` skleja `[as|ash, carrier, adverb?, recipient?, wire].join(' ')`. Niepusty `adverb` dla nośnika spoza `adverbCarriers` rzuca wyjątek — nasze reguły nigdy nie podają wtedy `adverb`, a wywołanie dodatkowo chronimy `try/catch`.
- Wyjście `buildSendLine` zaczyna się od `as ` lub `ash ` (to lokalny prefiks wtyczki, NIE komenda gry — serwer na dosłowne `as …` odpowiada `Slucham?`). Adapter odcina prefiks do pierwszej spacji i wysyła resztę (`<nośnik> ... <wire>`) przez `api.command.send(gameCmd, false, { preserveCase: true })`.

Przechwytywanie:
- Przez `api.commandHooks.register(hook, 100)` (nie aliasy — hook widzi diakrytykę przed `stripPolishCharacters`, potwierdzone w Playwright). Hook reaguje na pierwszy token będący dokładnie `as` lub `ash` (bez względu na wielkość liter; nie reaguje na przypadkowe słowa zaczynające się na `as`). `/arksylab` obsługuje ten sam hook (zwraca `null` i woła dispatcher komend).
- Dla pasujących `as`/`ash` hook **zawsze zwraca `null`** — oryginał nigdy nie trafia do gry. Inne komendy → `return undefined` (przechodzą bez zmian, zero ingerencji w zwykłą mowę gracza). Cały kod obsługi w `try/catch` z lokalnym komunikatem błędu — zero niespłaszczonego wyjątku.

Parsowanie składni (bez separatorów, składnia identyczna jak w grze z helpu):
- Pierwszy token po `as`/`ash` = `carrier`. Jeśli nie ma w `profile.carrierCommands` (bez względu na wielkość liter — normalizujemy do kanonicznego napisu z profilu) → `translate('error.unknownCarrier', { token, valid: profile.carrierCommands.join(' ') }, 'pl')`, brak wysyłki. (Weryfikacja `carrier` dzieje się też w `checkSend`, więc najpierw możemy złożyć wstępny `carrier` z tokenu i puścić `checkSend` — kolejność komunikatów stała: nieznany nośnik, potem cel/hasło/limit. Żeby kolejność błędów była 100% deterministyczna i zgodna z `checkSend`, przy nieznanym nośniku od razu zwracamy komunikat `checkSend`/`checkCarrier`.)
- Pozostałe słowa po nośniku nazywamy `tokens`:
  - **Nośniki `szepnij` i `powiedz do` (i `powiedz` bez `do`):**
    - `szepnij <komu> <co>`: `komu` wyznaczone regułą granicy celu poniżej; `recipient` = samo `<komu>` (bez `do`), `adverb = null`. Brak `<komu>` lub puste `<co>` → lokalny komunikat (gdy brak jakiegokolwiek słowa po nośniku: `error.recipientNotFound` z `{recipient}` pustym albo komunikat pomocniczy — ustalone w E5 testem na stały klucz katalogu i parametry, zero `{...}`).
    - `powiedz` (i `'`) gdy `tokens[0] === 'do'`: reszta po `do` przechodzi regułę celu dla `powiedz do`; `<kogo>` wyznaczone regułą; `recipient = 'do ' + <kogo>`, `adverb = null`, `text` = treść po `<kogo>`. (W `buildSendLine` `recipient` wstawiany jest wprost jako element — `'do ' + kogo` daje na drucie `powiedz do <kogo> <wire>`; sprawdzone na żywo i w teście protokołu.) Jeśli cel albo `<co>` puste → komunikat odmowy, brak wysyłki.
    - `powiedz` (i `'`) bez `do` na początku: cała reszta = `text` (`adverb = null`, `recipient = null`).
    - `krzyknij`: cała reszta = `text` (`adverb = null`, `recipient = null`).
  - **Nośniki z gniazdem przysłówka (`ppowiedz`, `"` oraz `pkrzyknij`):**
    - Szukamy tokenu `do` **wyłącznie na pozycjach gramatycznych składni z helpu gry** (`tokens[0] === 'do'` albo `tokens[1] === 'do'`, czyli `k = tokens[0] === 'do' ? 0 : (tokens[1] === 'do' ? 1 : -1)` — nigdy przez `indexOf` po całym zdaniu, bo słowo `do` w treści jak `…bez do` nie jest znacznikiem odbiorcy; późniejsze `do` należy do `<tekst>`):
      - `k === 0`: brak przysłówka (`adverb = null`), po `do` cel z puli (`powiedz do` — reguła celu z puli) i treść `<co>`; `recipient = 'do ' + <kogo>`.
      - `k === 1`: 1-wyrazowy przysłówek `adverb = tokens[0]` (dokładnie tak, jak wpisał gracz — zero generowania), po `do` cel z puli i `<co>`; `recipient = 'do ' + <kogo>`. Wynik na drucie po odcięciu `as `: `ppowiedz wesolo do <kogo> <wire>` (albo `" wesolo do <kogo> <wire>`).
      - `k === -1` obejmuje też zapis z wieloma słowami przed `do` (poza pozycją 0/1 `do` nie jest separatorem odbiorcy): wtedy cała reszta po nośniku jest kodowana jako treść bez przysłówka i bez odbiorcy — nic nie jest odrzucane ani obcinane, pełna treść gracza wraca 1:1 po dekodowaniu.
      - `k === -1` (brak `do` w tokens):
        - dla `pkrzyknij`: pierwszy token = `adverb` (`<jak>` zgodnie z `pkrzyknij <jak> <tekst>` z GAME-HELP), reszta = `text`; `recipient = null`. Wymaga niepustego `adverb` i niepustego `text` (mniej niż 2 tokeny → komunikat lokalny, brak wysyłki). Potwierdzone na żywo: `pkrzyknij wesolo proba jeden` → `Krzyczysz wesolo: Proba jeden.`.
        - dla `ppowiedz` i `"`: `adverb = null`, całe `tokens` połączone spacjami = `text` (`recipient = null`). Dlaczego: bez słownika przysłówków serwera rozcinanie pierwszego słowa zwykłej treści byłoby zgadywaniem (a `czesc` nie jest przysłówkiem — udowodniono na żywo). Tak każde słowo wpisane przez gracza jest kodowane i wraca 1:1 bez utraty, a `"` bez przysłówka działa jak `powiedz` (help gry). Forma z przysłówkiem dla `ppowiedz`/`"` przez `as`/`ash` jest dostępna przez `do` (`as ppowiedz wesolo do <cel> <treść>`); czyste mówienie z przysłówkiem bez szyfrowania gracz wpisuje normalnie bez `as`. Dokumentujemy to wprost w `README.md`.

Reguła granicy celu (`<komu>` / `<kogo>`) — deterministyczna, zero wymyślonych końcówek odmian:
- Cel podaje gracz sam w wymaganym przez grę przypadku (`szepnij` → Celownik, `powiedz do` → Dopełniacz). Plugin **nigdy** nie odmienia celu przez `odmien` ani nie dokleja końcówek — do gry trafia podciąg wpisany przez gracza (lub `ob_<num>`).
- Pula znanych fraz celu budowana na żywo z `api.objects.getObjectsOnLocation()` (plus cache RAM odmian, klucz = `desc` obiektu w małych literach):
  - `ob_<num>` dla każdego obiektu,
  - frazy `@<shortcut>` zmapowane na `ob_<num>` (hook biegnie przed `expandObjectShortcuts` w `CommandProcessor.ts:59`, więc sami rozwiązujemy `@skrót` z pola `shortcut` obiektów z pokoju — niezależnie wielkości liter; nierozpoznany `@...` zostaje jak wpisano),
  - `desc` danego obiektu (mianownik bazowy) oraz jego **6 form przypadków z cache RAM odmian** (kluczowane frazą `desc`, nie zwróconym `Mianownik` — patrz sekcja 6 o zmianie po `przedstaw sie`),
  - słowa kluczowe z `Rozpoznawane nazwy` z cache RAM odmian dla tego `desc`.
- Dopasowanie: najdłuższa fraza z puli pasująca na początku pozostałego napisu **na granicy słowa** (case-insensitive). Przy wielu trafieniach o tej samej długości wygrywa forma właściwego przypadku (dla `szepnij` Celownik, dla `powiedz do` Dopełniacz — porównanie z formą z cache RAM dla tego przypadku; inaczej kolejność stabilna wg puli). Wybrany `<kogo>`/`<komu>` to **wycinek z oryginalnego napisu gracza** (jego wielkość liter i odmiana zachowane), z wyjątkiem `@skrót` → `ob_<num>`.
- Gdy dopasowanie z puli znajdzie frazę i zostanie po niej niepuste `<co>` → bierzemy ten wielowyrazowy (lub 1-wyrazowy) cel z puli.
- Gdy dopasowanie z puli NIE istnieje (albo po nim nie ma `<co>`):
  - dla `szepnij`: `<komu>` = pierwszy token (1 wyraz; rozpiętość 1 wyrazu nie jest zgadywana — dzięki temu działają `szepnij karczmarzowi …` i `szepnij andrzejowi …`, których odmienionych imion/słów kluczowych nie zwraca pełnofrazowy `odmien`), a `<co>` = reszta. Brak `<co>` (np. samo `as szepnij karczmarzowi`) → lokalna odmowa, brak wysyłki. Uwaga zapisana w `README.md`: wielowyrazowy cel odmieniony powinien pochodzić z puli (opis z pokoju — plugin w tle zbiera jego odmiany) albo być podany jako `ob_<num>`/`@skrót`. Cel przekazany do gry bez zmiany odmiany — błędną formę przypadku oceni serwer, plugin jej nie gaguje.
  - dla `powiedz do` (i `ppowiedz`/`"` z `do`): brak trafienia w puli → odmowa lokalna `translate('error.recipientNotFound', { recipient: kandydat }, 'pl')` (zgodnie z normatywnym `DECISIONS.md` sec. 3: „no match = refusal with a message. No guessing”) — **nigdy** nie tniemy pierwszego słowa z wielowyrazowego celu przy `powiedz do`, żeby nie wysłać wiadomości do złej osoby. `{recipient}` = pierwszy token po `do` (krótki, jednoznaczny, bez treści wiadomości — dokładnie ten parametr sprawdza test E5).

Walidacja i wysyłka po ustaleniu `{carrier, adverb, recipient, text}`:
1. `checkSend({ profile, carrier, text, mode, hasPassphrase: Boolean(passphrase) })` — przy `ok: false` mapowanie kodów:
   - `UNKNOWN_CARRIER` → `translate('error.unknownCarrier', { token: carrier, valid: profile.carrierCommands.join(' ') }, 'pl')`,
   - `KEYED_NEEDS_PASSPHRASE` → `translate('error.keyedNeedsPassphrase', {}, 'pl')`,
   - `OVER_LIMIT` → `translate('error.overLimit', { mode: mode === 'open' ? 'jawny' : 'haslowy', max: res.max, actual: res.actual }, 'pl')`.
   Brak wysyłki przy każdym błędzie.
2. Klucz szyfru dla `ash` z cache RAM klucza (`deriveKey` raz na frazę na postać), dla `as` `key = null`. `codec.encodeForSend(text, { mode, dialectId, key })` w `try/catch` (błąd limitu wire mapowany na `error.overLimit` lub lokalny komunikat — bez wyjątku na zewnątrz). Kolejność: `checkSend` PRZED kosztownym kodowaniem/szyfrowaniem.
3. `buildSendLine({ profile, mode, carrier, adverb, recipient, wire })` w `try/catch`, odcięcie `as `/`ash ` do pierwszej spacji, `api.command.send(gameCmd, false, { preserveCase: true })`. Na końcu hook zwraca `null`.

### 7.3 Odbiór i podmiana linii (`src/receive.ts`)

- `api.triggers.register(LINE_PATTERN, cb, 'arksylab')` — bez filtrowania po CSS `type` (mowa potrafi dostać typ spoza `say`, co udowodnił test przeglądarkowy `combat.avatar` oraz `other` z komunikatów GMCP).
- Wołamy funkcję biblioteki przetwarzającą linię (`processLine` / `parseLine` z `engine`, zgodnie z rzeczywistym eksportem 1.1.2 sprawdzonym w `vendor/index.js` przy E4) z kontekstem: odpowiedni `key` tylko dla trybu kluczowego względem klucza postaci (dla linii otwartej `key: null` lub wywołanie trybu zgodne z API biblioteki), `profile`, opcje skip-scan `S=0..8` (biblioteka robi to sama — adapter ręcznie nie tnie tokenów), `candidateScore >= 0.8`, `normalizePayload` obsługuje kapitalizację i kropkę autokorekty.
- Gdy brak trafienia lub treść po podmianie byłaby pusta/niepoprawna: **zwracamy dokładnie ten sam obiekt `line`** (`return line`), nigdy `null` i nigdy nie ruszamy linii.
- Przy trafieniu: `m = matchSpeakingLine(line.text)`, `start = line.text.length - m.payload.length`. Weryfikacja spójności: `line.text.slice(start) === m.payload`, `start >= 0`, oraz wynik `res` z biblioteki zgadza się z `prefix + marker + ' ' + content`. Przy jakiejkolwiek niezgodności `return line`. Inaczej `line.replace([start, line.length], marker + ' ' + res.content, api.colors.fromHex(kolorDlaTrybu))` i `return line`. Kolor otwarty domyślnie `#35c4ff`, kluczowy `#b48cff` (ustawialne per postać). Znak markera z biblioteki (`marker` wyniku) zawsze widoczny w tekście. Treść wstawiana wyłącznie jako segment tekstowy bufora — nigdzie HTML.

### 7.4 Stan per postać, kryptografia, dialekt i kolory

- Klucz szyfru: `deriveKey` wywoływane **raz na frazę hasła na postać** i trzymane jako bajty klucza wyłącznie w RAM. Zmiana hasła unieważnia cache klucza i liczy ponownie raz przy następnej potrzebie. Hasło szyfrowania zapisywane w `api.storage.character` (plaintext lokalny klienta — ostrzeżenie w `README.md`, w pomocy i przy statusie tylko `status.passSet` / `status.passUnset`, hasło nigdy nie jest drukowane ani logowane). `deriveKey` kosztuje setki ms (`scrypt` N=32768, r=8, p=1) — nigdy w pętli per linia przy stałym kluczu.
- Kolory (`openColor`, `keyedColor`) per postać w `api.storage.character`, domyślne `#35c4ff` i `#b48cff`, walidacja `#rrggbb`.
- Dialekt per postać: tryb ręczny (0–7) zawsze wygrywa z `auto`. Tryb `auto`: mapowanie rasy z `gmcp.char.info.race` przez `arkadiaProfile.raceToDialectKey` → klucz → `tables.byKey.get(key).id` (`byKey` to `Map`, `byPlCode` to zwykły obiekt). 8 ras w GMCP: `czlowiek`, `elf`, `polelf` (halfelf), `ogr`, `gnom`, `krasnolud`, `halfling`, `mutant`. Przy braku rasy/nieznanej rasie lub timeout z żądania `char.info`: fallback `czlowiek` (ID 0) i jednorazowy komunikat `dialect.fallback` z podstawionym `{dialect}`. Zmiana ręczna anuluje timer oczekiwania i ignoruje spóźnioną odpowiedź.
- Przełączenie postaci (`api.character.onChange`): przeładowanie hasła/klucza (wyczyszczenie RAM starego klucza), kolorów, ustawień dialektu, stanu sesji szerokości (z zachowaniem trwałego `{mode, originalWidth}` nowej postaci) oraz wyczyszczenie cache RAM odmian, kolejki tła `odmien` i jej timerów.

### 7.5 Pamięciowy cache odmian (LRU 100) i ciche pobieranie w tle

- **Zero zapisu odmian na dysk / IndexedDB / `api.storage`.** Wyłącznie `Map` w pamięci: **ostatnich 100 różnych użytych odmian** (klucz = znormalizowana fraza bazowa z zapytania `trim().toLowerCase()`). Trafienie przesuwa wpis na koniec (`delete` + `set`), przy 101. nowym kluczu usuwany jest najstarszy (`map.keys().next().value`).
- Wartość wpisu: 6 form przypadków (nazwy kluczy stałe) oraz listę słów kluczowych `Rozpoznawane nazwy` (przydatna do puli dopasowań, bez przepisywania cudzych danych na zewnątrz).
- Cichy helper `odmien`: w tle, jeden na raz (FIFO, 1 oczekujące żądanie), wyłącznie dla opisów bazowych `desc` z aktualnego pokoju, których nie ma w cache RAM (i nie ma w puli bieżącej kolejki). Wysyłane `api.command.send('odmien ' + desc, false, { preserveCase: true })` (`echo: false`, nie drukuje lokalnie samej komendy).
- Chowanie linii na ekranie: trigger tekstowy z wysokim priorytetem lub `matchWhen`? **Trigger przez `api.triggers.register` — sprawdzenie kolejności z resztą w E8.** Chowamy (`return null`) **wyłącznie** linie należące do aktualnie nagranej własnej sekwencji odpowiedzi na nasze własne zapytanie `odmien`: nagłówek kończący się ` odmienia sie nastepujaco:` zgodny z oczekiwanym oknem czasowym, kolejne 6 linii przypadków w ścisłej kolejności `Mianownik:`…`Miejscownik:` oraz ewentualna linia `Rozpoznawane nazwy:`. Odrzucony komunikat serwera `Odmien <kto/co>?` dla naszego żądania też chowamy i zdejmujemy z kolejki. **Nigdy** nie chowamy innych linii: ręczne `odmien` gracza, mowę, dialogi NPC, komunikaty systemowe i niepasujące fragmenty zawsze przechodzą przez `return line`. Timeout na pojedynczą odpowiedź tła (np. 3 s) zdejmuje nagłówek z oczekiwanych i czyści stan — żadnego „wiecznego chowania”. Pusta linia między blokami: przepuszczana (bezpieczniej niż zgadywanie). Kolejka i timery czyszczone przy zmianie postaci i w `destroy()`.

### 7.6 Komendy `/arksylab` (`src/commands.ts`)

- Wykrywanie `/arksylab …` w `commandHooks` (hook zwraca `null` i nie puszcza `/arksylab` do klienta/gry, żeby klient nie wypisał `Nieznany alias` — potwierdzone w `CommandProcessor.ts:83–85` że nieznany `/\w+` bez aliasu wypisuje `Nieznany alias`). Komenda zawierająca spacje i polskie znaki: tokenizacja przez `trim().split(/\s+/)`.
- Podkomenda rozpoznawana przez `matchCommand(key, token)` i `commandName(key, profile.locale)` z **vendored 1.1.2** (ma już `pl.dialect = 'dialekt'`, `pl.pass = 'haslo'`, `pl.colors = 'kolory'`, `pl.width = 'szerokosc'`, `pl.status = 'status'`, `pl.help = 'pomoc'`, `pl.passReset`/`colorsReset` = `'reset'`, `pl.colorsOpen = 'otwarte'`, `pl.colorsKeyed = 'haslowe'`). Oba języki akceptowane zawsze; wyświetlany język to `profile.locale` (`'pl'`).
- Formatowanie komunikatów **wyłącznie** przez `engine.translate(key, params, profile.locale)` z `messages.js` — biblioteka robi podstawianie `{param}` i wybór katalogu PL/EN. Żadnego ręcznego przepisywania szablonów katalogu w adapterze. Po każdym komunikacie test sprawdza, że nie ma `\{[a-zA-Z]+\}`.
- Dokładne klucze i parametry z `messages.js` 1.1.2 (zweryfikowane w pliku):
  - `pass.set` (bez parametrów), `pass.reset` (bez parametrów). Hasło zapisywane do `api.storage.character` (klucz `passphrase`), `pass reset` czyści wartość (pusty string / `null` — ustala `state.ts` i test) i kasuje bajty klucza z cache RAM. Status hasła: `translate('status.passSet')` = `'ustawione'` / `translate('status.passUnset')` = `'brak'`. Hasło **nigdy** nie jest częścią żadnego komunikatu wyjściowego ani logu.
    - Uwaga o lokalnym echo i historii: `CommandProcessor.sendCommand` (`:35–89`) uruchamia `commandHooks` na samym początku, a my zwracamy `null` — komenda `/arksylab haslo <haslo>` nie trafia do gry ani do `echo` z `client.send`. Zweryfikowano w kodzie klienta: `CommandProcessor.ts:36–40` zwraca natychmiast przy `hook` zwracającym `null` (przed transportem i echo z wysyłki), ale `src/web/commandInput/CommandLineEngine.ts:94–105` **przed** wywołaniem `deps.sendCommand(...)` dopisuje surowy wpis do `historyList` (historia strzałki w górę, klucz localStorage `commandHistory`). Dlatego komenda `/arksylab haslo <haslo>` wpisana w pasku wejścia nie trafia do gry ani do echa w buforze, **ale pozostaje w lokalnej historii poleceń klienta** — w `README.md` opisujemy ten fakt w sekcji ostrzeżeń (bez ukrywania go).
  - `dialect` / `dialekt`:
    - brak argumentu lub `auto` → `mode = 'auto'` dla postaci, komunikat `dialect.auto` z `{dialect}` po leniwym ustaleniu rasy (albo natychmiast z aktualnego lustra GMCP gdy rasa znana; bez czekania blokującego — po ustaleniu z GMCP `dialect.auto`, przy timeout/nieznanej rasie `dialect.fallback` z `{dialect: 'czlowiek'}`),
    - argument będący jednym z 8 mianowników GMCP (`Object.keys(profile.raceToDialectKey)`: `czlowiek`, `elf`, `polelf`, `ogr`, `gnom`, `krasnolud`, `halfling`, `mutant`) → zapis ręczny `mode = 'manual'`, klucz tabeli `profile.raceToDialectKey[arg]`, dialekt ID z `tables.byKey.get(key).id`, komunikat `dialect.set` z `{dialect: profile.dialectNames[key]}` (czyli polski mianownik),
    - argument spoza listy → `error.unknownDialect` z `{valid}` (stała lista `auto` + 8 mianowników GMCP, np. `auto, czlowiek, elf, gnom, krasnolud, polelf, ogr, halfling, mutant`).
  - `colors` / `kolory` przez `engine.parseColorsArgs(tokens)`:
    - `list` (`[]`) → wypisuje `colors.list` z `{open, keyed}` (aktualne hex postaci) i otwiera okno kolorów (udokumentowane spójnie w README i teście),
    - `picker` `{scope}` → otwiera okno kolorów z fokusem/aktywnym zakresem `scope` (`open` lub `keyed`), bez dodatkowego wypisu lub z `colors.list` — ustalone: otwiera okno i drukuje `colors.list`? Lepiej czysto: `picker` tylko otwiera okno (bez zbędnego printu), `list` drukuje `colors.list` i otwiera okno — dokładnie tak testujemy,
    - `set` `{scope, hex}` → zapisuje kolor per postać, wypisuje `colors.set` z `{which: scope, color: hex}` i odświeża podgląd otwartego okna,
    - `reset` → przywraca `profile.defaultColors` (`#35c4ff`, `#b48cff`), zapisuje per postać, wypisuje `colors.reset` (bez parametrów), odświeża okno,
    - błąd `UNKNOWN_COLOR_SCOPE` → `translate('error.unknownColorName', { which: action.token, valid: validColorScopes }, 'pl')`, gdzie `validColorScopes` = stały napis `'open, keyed, otwarte, haslowe, reset'` (parametr `{which}` i `{valid}` dokładnie jak w `messages.js`),
    - błąd `BAD_COLOR_HEX` → `translate('error.badColorHex', { color: action.color }, 'pl')` (klucz jest **camelCase z małej**: `error.badColorHex`, NIE `BAD_COLOR_HEX`!).
  - `width` / `szerokosc` przez `engine.parseWidthArgs(tokens)`:
    - brak błędu → kontroler szerokości wykonuje `reduceWidth(state, { type: 'command', action: action.action })` (`status` / `auto` / `reset`) i wykonuje wszystkie zwrócone efekty (w tym `notify` przez `renderWidthNotice`) — parametry komunikatów `width.*` buduje sam reducer (`notifyOf` dokłada `cmd` i `sub`), więc zero ręcznego składania `width.status` w adapterze,
    - `{action: 'error', code: 'UNKNOWN_WIDTH_ARG', token}` → wypisuje `buildWidthHelpBlock(profile, profile.locale)` z biblioteki (DECISIONS: „unknown subcommand arguments show `buildWidthHelpBlock`”) lub `width.status` — wybieramy `buildWidthHelpBlock` (zgodnie z DECISIONS) i testujemy brak `{...}`.
  - `status` → jedna linia `translate('status.line', { passState, dialect, open, keyed }, 'pl')` (dokładnie te 4 parametry w szablonie `messages.js`!) + efekty reducera szerokości dla `{type: 'command', action: 'status'}` (czyli linia `width.status` z `renderWidthNotice`, lub `width.unavailable` gdy profil nie ma `widthControl`).
  - `help` / `pomoc` → `buildHelp(profile, profile.locale)` (wypełnia `{carriers}`, `{cmd}`, `{sub}`, `{autoValue}` i dokleja blok szerokości) — drukowane przez `api.output.print` linia po linii.
  - nieznana podkomenda → `translate('help.short', {}, 'pl')` przez `api.output.print`.

### 7.7 Szerokość ekranu i `gmcpBridge` (`src/widthController.ts`, `src/gmcpBridge.ts`)

Zweryfikowane w kodzie `width.js` 1.1.2 (nie z pamięci):
- `createWidthState(profile, stored)` zwraca stan z polami: `widthControl`, `locale`, `cmd` (`profile.command`, czyli `'/arksylab'`), `sub` (`commandName('width', locale)` = `'szerokosc'`), `mode` (`'auto'` domyślnie, `'off'` gdy `stored.mode === 'off'`), `originalWidth` (`int >= 0` albo `null`), oraz polami sesji: `lastKnownWidth` (`null`), `pendingInternal` (`null`), `externalOverride` (`false`), `baselineDone` (`false`), `pendingRead` (`false`), `readAttempts` (`0`), `recheckPending` (`false`), `offWarned` (`false`).
- `reduceWidth(state, event)` zwraca `{ state: next, effects }` (nie mutuje wejścia). Gdy zmieni się `mode` lub `originalWidth`, **jeden** efekt `{ type: 'persist', mode, originalWidth }` jest wstawiany na pozycję `0` (`effects.unshift`).
- Obsługiwane typy `event` w `width.js`:
  - `{ type: 'start' }` — ustawia `pendingRead = true`, `readAttempts = 1` i emituje `gmcp-request` (jeśli `widthControl` istnieje).
  - `{ type: 'read-timeout' }` — reaguje tylko gdy `pendingRead`; przy `readAttempts < 2` zwiększa `readAttempts`, zostawia `pendingRead = true` i emituje kolejny `gmcp-request` (1 ponowienie!); przy 2. próbie ustawia `pendingRead = false` i emituje `notify` `width.readFailed` z `warn: true` (dla niezakończonej baseline albo dla `recheckPending` — przy `recheckPending` dodatkowo `mode === 'auto'` ustawia `externalOverride = true`).
  - `{ type: 'set-timeout' }` — reaguje tylko gdy `pendingInternal !== null`; czyści `pendingInternal`, ustawia `recheckPending = true`, `pendingRead = true`, `readAttempts = 1`, emituje `gmcp-request`.
  - `{ type: 'gmcp', package, payload }` — sam woła `readWidthFromGmcp(event.package, event.payload, next.widthControl)`. Adapter podaje surowy payload `gmcp.char.options` i `package: 'char.options'`. `readWidthFromGmcp` zwraca `null` gdy pakiet inny, payload nie obiektem/tablicą, brak własnego pola `screen_width` lub wartość nie jest liczbą całkowitą `>= 0`. Reducer sam rozróżnia baseline, `recheckPending`, `pendingInternal` (echo własnej komendy czyści `pendingInternal` po cichu; inna wartość czeka do timeoutu), zmianę zewnętrzną (`width.external` z `warn` gdy `w !== 0`, ustawia `externalOverride` i nie cofa zmiany), tryb `off` (brak komunikatów poza jednorazowym `width.wrapWarn` na starcie przy `w !== 0`).
  - `{ type: 'command', action: 'status' | 'auto' | 'reset' }` — reducer sam emituje `notify` dla `width.status` (z `mode` z `width.modeAuto`/`width.modeOff`, `current` lub `'-'`, `original` lub `'-'` oraz `warn` gdy `lastKnownWidth !== 0` — uwaga: przy `lastKnownWidth === null` reducer ustawia `warn: true` bo `null !== 0`, więc `renderWidthNotice` doklei ostrzeżenie — tak działa biblioteka i tak to renderujemy, bez poprawiania biblioteki), `width.unavailable` (gdy brak `widthControl`), dla `auto` robi `gmcp-request` gdy `lastKnownWidth === null` lub od razu `applyAuto`, dla `reset` ustawia `mode: 'off'`, `originalWidth: null` i emituje `send-command` przywracające oryginał + `width.restored` (albo tylko `width.noOriginal` bez `send-command` gdy oryginału brak). Przy `widthControl === null` każda komenda daje `width.unavailable`.
- Efekty z tablicy `effects` wykonujemy **w kolejności z tablicy**:
  - `persist` → `api.storage.character.set(keyWidth, { mode: effect.mode, originalWidth: effect.originalWidth })` (przed wszystkimi późniejszymi efektami w tym przejściu — test zapisuje kolejność zdarzeń do tablicy śladu),
  - `send-command` → `api.command.send(effect.command, false, { preserveCase: true })` (komenda `opcje szerokosc N` z `buildWidthSetCommand` wewnątrz reducera),
  - `gmcp-request` → `gmcpBridge.request(effect.package)` — bridge woła `globalThis.client.sendGmcp(pkg)` (na drucie `<pkg> {}`, serwer odsyła pełne `char.options`), gdy bridge jest dostępny (`typeof clientObj.sendGmcp === 'function'`); gdy bridge niedostępny lub rzuci wyjątkiem → nic nie wysyłamy i zostawiamy działanie timerowi odczytu (który po 2 s wyśle `read-timeout`, robiąc dokładnie 1 ponowienie i potem `width.readFailed` z ostrzeżeniem — brak wyjątku na zewnątrz). **Nigdy** `buildGmcpRequest()` bajtami do `command.send`.
  - `notify` → `engine.renderWidthNotice(effect)` i `api.output.print(text)` (jedna linia albo split po `
`).
- Synchronizacja timerów: kontroler po **każdym** przejściu wywołuje wewnętrzne `syncTimers()` (idempotentne, z wstrzykniętym `clock = { setTimeout(fn, ms), clearTimeout(id) }` — w testach zegar ręczny):
  - jeśli `state.pendingRead` → ma być uzbrojony dokładnie jeden timer odczytu (2000 ms), którego callback wywołuje `applyEvent({ type: 'read-timeout' })` (callback sam czyści referencję przed `applyEvent`); jeśli `!state.pendingRead` → istniejący timer odczytu jest czyszczony.
  - jeśli `state.pendingInternal !== null` → ma być uzbrojony dokładnie jeden timer ustawiania (2000 ms) wołający `applyEvent({ type: 'set-timeout' })` po wygaśnięciu; jeśli `pendingInternal === null` → timer jest czyszczony. (Przy potwierdzeniu echo w `gmcp` reducer czyści `pendingInternal` → `syncTimers` kasuje timer bez żadnego rechecku.)
- Start w `init`: tworzymy stan przez `createWidthState(profile, storedWidth)` i jeśli `profile.widthControl` jest ustawiony → `applyEvent({ type: 'start' })`. W trybie `'off'` `start` robi `gmcp-request` i po odpowiedzi GMCP emituje co najwyżej jeden raz na sesję `width.wrapWarn` przy `w !== 0` — to zaprojektowane w bibliotece. `destroy()` czyści oba timery (`clearTimeout`) i zdejmuje listener `gmcp.char.options`; przełączenie postaci (`api.character.onChange`) czyści timery i buduje stan od nowa z `api.storage.character` dla nowej postaci.

### 7.8 Okno kolorów (`src/colorsPopup.ts`) — zaimplementowane i sprawdzone w Chromium

- `api.ui.registerPersistentPopup({ id: 'kolory', title: 'ArkSylab — kolory', createContent, pinned: false, initialWidth: 460, initialHeight: 'content' })` + `api.ui.addPopupMenuEntry('Kolory mowy', ...)` (klient `addPopupMenuEntry` dodaje wpis do menu ⋮ — etykieta krótka rzeczownikowa bez nazwy pluginu zgodnie z regułą UI: `'Kolory mowy'`). Przy `initialHeight: 'content'` korzeń treści **nie może** mieć `height: 100%` — mamy sam `padding: 10px 12px` i `box-sizing: border-box`. Okno nigdy nie otwiera się w `init()` (`pinned: false`); gracz otwiera przez wpis menu (toggle `isOpen ? close() : open()`) albo `/arksylab kolory`.
- Wszystkie klasy użyte w oknie zweryfikowano wprost w CSS klienta: `popup-stack`, `popup-section`, `popup-inline`, `popup-field`, `popup-field__label`, `popup-input popup-input--control` (hex text), `popup-btn popup-btn--control popup-btn--solid` (główny `'Zamknij'`) i `popup-btn popup-btn--control popup-btn--ghost` (`'Przywróć domyślne'`), `popup-notice popup-notice--danger` (komunikat walidacji). Zero klas Bootstrapa (klient w ogóle usunął Bootstrapa).
- Treść wyłącznie przez `document.createElement` i `textContent` — test DOM rzuca błędem przy próbie ustawienia `innerHTML`/`outerHTML`/`insertAdjacentHTML` i przechodzi. Kolory chromu na `style` nie są ustawiane własnymi hexami (test sprawdza brak hex w stylach chromu); ewentualne inline kolory tylko `var(--popup-*)`, a kolor tekstu wypowiedzi hex idzie wyłącznie na dwa syntetyczne spany podglądu (`w ArkSylab: ...` i `w ArkSylab (haslo): ...` z `fontFamily: var(--output-font-family, monospace)` — hex na podglądzie koloru tekstu jest wyraźnie dozwolony w instrukcji UI). Na korzeniu i sekcjach nie ustawiamy sztywnego fonta — naturalne dziedziczenie okna; `font: inherit` jest tylko na natywnych polach `<input type="color">`.
- 2 natywne `<input type="color">` i 2 pola hex `.popup-input` — dwukierunkowa synchronizacja po poprawnym `#rrggbb` (zapis od razu do stanu postaci przez `state.setColor` i powiadomienie `colorsChanged`). Niepoprawny hex nie zapisuje i nie zmienia pickerów/podglądu, wypisuje komunikat o formacie `#rrggbb` przez `textContent` na ramce `.popup-notice--danger`. Przycisk `'Przywróć domyślne'` woła `state.resetColors()` i synchronizuje pola oraz podglądy. Etykiety po polsku z pełną diakrytyką (`Kolor wiadomości jawnych (as)`, `Kolor wiadomości hasłowych (ash)`).
- Testy: 6 testów jednostkowych na fałszywym DOM + lokalny test w prawdziwym Chromium (poza CI macierzą, uruchomiony i usunięty): motyw jasny i ciemny na zestawach zmiennych `--popup-*` (`background-color` sekcji zmieniło się z `rgb(255, 255, 255)` na `rgb(30, 30, 36)`), rozmiar okna poprawny, computed fontFamily niepusty, realne zdarzenia `input` i `click`, brak błędów strony, po `destroy()` odpięty DOM i usunięty wpis menu.

### 7.9 Cykl życia `init()` / `destroy()` / `/reload-plugin`

- `init(api)` asynchroniczne, zwraca `{ name: 'ArkSylab', version: PLUGIN_VERSION, stableId: 'arksylab' }` (`PLUGIN_VERSION` = `'1.0.0'`, spójne z `plugin.json`).
- Moduł przechowuje w zmiennej modułowej uchwyt bieżącej instancji i zasobów. Na początku `init()` (lub w `destroy()` wywoływanym przez klienta) sprzątany jest poprzedni zestaw — idempotentnie, żeby ponowne wywołanie `init` na tym samym module nie zduplikowało triggerów ani hooków.
- `destroy()` idempotentne (dwukrotne wywołanie bezpieczne, bez błędów): `ac.abort()`, jawnie `api.events.off(ev, fn)` dla każdej pary, `api.triggers.removeByTag('arksylab')`, `api.commandHooks.unregister(id)`, zamknięcie popupu i `menuEntry.remove()`, zatrzymanie wszystkich timerów, wyczyszczenie kolejki `odmien`, wyzerowanie tablic bajtów klucza w RAM i wyczyszczenie cache odmian LRU. Po `destroy()` w pamieci nie ma timerów, hooków, triggerów ani listenerów. Test integracyjny na mocku `PluginApi` liczy aktywne zasoby przed `init`, po `init`, po ponownym `init` (reload) i po podwójnym `destroy` — po sprzątnięciu dokładnie 0 dodatkowych zasobów względem stanu wyjściowego.

### 7.10 Commit message lint, CI, test higieny, build i wydanie

- `scripts/lint_commit_msg.mjs`: eksportuje czystą funkcję `lint(message)` bez efektów ubocznych przy imporcie oraz obsługuje CLI tylko przy uruchomieniu jako skrypt główny (`if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1]))`).
  Reguły (zgodne ze strażnikiem biblioteki): cała treść po `trim()` ≤ 100 znaków, wyłącznie ASCII (`\x20`–`\x7e`, czyli także bez `\n` wieloliniowych — jedna linia), zakaz `camelCase` (`/[a-z][A-Z]/`), zakaz słów `fixup`/`squash` oraz zakazanych słów całych (`\b`): `fala`, `red`, `green`, `hunt`, `lustro`, `interop`, `mirror`, `e2e`, `dg`, `www`, `harness`, `spec`. Uwaga: w komunikatach commitów nie wolno używać słów `red`/`green` ani identyfikatorów `commandHooks`/`AnsiAwareBuffer` (mają wielkie litery w środku).
- `.github/workflows/tests.yml`: `permissions: contents: read`, `actions/checkout`, `actions/setup-python` 3.12, `actions/setup-node` dla macierzy Node 20/22/24 dla testów (osobny leg lub krok na Node 24 dla `npm run types` → vendor check → `npm run typecheck` → `npm run build` → smoke bundla). Skrypty bash z `set -euo pipefail` i sprawdzaniem pełnego zestawu. Krok lintowania komunikatów commitów zdarzenia push/PR.
- `tests/repo_hygiene.test.mjs`: skanuje pliki śledzone w repo (lista plików z drzewa lub `git ls-files` — w checkout CI i tarballu `git init -q && git add -A` albo odczyt wszystkich plików poza `.git` i `node_modules` — wybieramy niezależny od `.git` skan drzewa z pominięciem `node_modules`, `.git`, `dist`, żeby działał także na rozpakowanym tarballu), szukając: skrótów SHA-256 zakazanych nazw/identyfikatorów wrażliwych (postacie/NPC/login z logów i testów na żywo — plaintextu tych nazw w repo nie ma nawet w teście), wzorców tokenów `github_pat_`, `ghp_`, `npm_` (dłuższe sekwencje alfanumeryczne), oraz wulgaryzmów (lista wzorców słowotwórczych wulgaryzmów w kodzie testu). Test musi przechodzić na czystym repo i wykrywać celowo podłożony plik testowy w tymczasowej kopii.
- `scripts/build.js`: esbuild z `index.ts` do `dist/plugin.js` (`bundle: true`, `format: 'esm'`, `target: 'es2020'`, bez zewnętrznych zależności runtime — wszystko wbudowane, łącznie z `vendor/`).
- `scripts/build_release.mjs`: buduje deterministycznie dwa artefakty do `dist/`:
  - `arksylab-dargoth-1.0.0.js` (pojedynczy zbundlowany plik ESM do załadowania w kliencie z URL — bez `import` zewnętrznych),
  - `arksylab-dargoth-1.0.0.zip` (płaskie źródła do importu ZIP w kliencie: korzeń `plugin.json`, `index.ts`, `src/**`, `vendor/**` — 12 plików `.js`, `tsconfig.json`, `LICENSE`, `THIRD-PARTY-NOTICES.md`, `README.md` — posortowane wpisy, stałe daty modyfikacji, brak `node_modules`, `dist`, `.git` → powtarzalny identyczny SHA-256 przy dwóch budowaniach z rzędu).
- `tests/release_package.test.mjs`: sprawdza powtarzalność bajtową archiwum, zgodność nazwy pliku i wersji z `plugin.json`, obecność `vendor/` i `plugin/profile/`, oraz symuluje dokładnie logikę `pluginImport.worker.ts` na rozpakowanym ZIP: wirtualny FS z `export * from '<entryPoint>'`, `esbuild.build` (`stdin` resolveDir w rozpakowanym katalogu, `bundle: true`, `format: 'esm'`, `target: 'es2020'`), import wynikowego kodu ESM w Node (przez tymczasowy plik `.mjs`), uruchomienie `init(mockApi)` i `destroy()`, plus pełne kodowanie i dekodowanie tekstu przez bibliotekę z bundla. Ładowanie `.js` z URL też testowane importem w Node.
- `README.md` po polsku z pełną diakrytyką (komendy gry i `/arksylab` pisane tak jak w grze — bez diakrytyk tam, gdzie gra wymaga ASCII): instalacja z URL release i przez import ZIP (w tym uwaga, że ponowny import tego samego ZIP tworzy nowy wpis w edytorze z nowym ID — dla aktualizacji przez URL zalecany URL z tagiem wersji i `/reload-plugins`), składnia `as`/`ash` wszystkich nośników z dokładnymi regułami granicy celu i przysłówka, cel `szepnij` w Celowniku (`szepnij karczmarzowi`, `@` → `ob_`), `powiedz do` w Dopełniaczu, brak separatorów, okno kolorów, szerokość `auto`/`reset`, ciche `odmien` w tle i RAM 100 odmian, oraz ostrzeżenia: jawny tekst wiadomości otwartych widoczny dla każdego z biblioteką, lokalne hasło szyfrowania przechowywane jawnie w magazynie klienta przeglądarki, brak perfect forward secrecy i brak anonimowości nadawcy. Dokumentacja weryfikowana testem spójności (komendy w README zgodne z `COMMAND_NAMES`, wersja zgodna z `plugin.json`, brak obietnic o publiczności w marketplace, brak zakazanych nazw).

## 7.11 Integracja `index.ts` i wydanie — stan zaimplementowany w E10

- `index.ts` eksportuje `PLUGIN_VERSION = '1.0.0'`, `export const stableId = 'arksylab'` (czytane przez `PluginManager.claimStableId` jako eksport modułu), asynchroniczne `init(api)` zwracające `{ name: 'ArkSylab', version: PLUGIN_VERSION }` zgodne z `PluginInfo` oraz idempotentne `destroy()`. Moduł trzyma `activeInstance` — kolejne `init` przed utworzeniem nowej instancji czeka na `destroy()` poprzedniej.
- Na instancję tworzone są: `state` (rejestruje własny listener `character.onChange`), `bridge` GMCP, `cache` LRU 100 i `learner` odmian, trigger mowy (`LINE_PATTERN`, tag `'arksylab'`) i trigger cichych odpowiedzi `odmien` (wspólny tag `'arksylab'`, usuwany przez `removeByTag('arksylab')`), 2 hooki `commandHooks` priorytet 100 (`as`/`ash` oraz `/arksylab`), kontroler szerokości i auto-dialektu (`start()` na starcie), okno kolorów (bez auto-otwierania), listenery `gmcp.objects.data` i `gmcp.room.info` (prefetch odmian `desc` z pokoju z deduplikacją po sygnaturze listy opisów — learner dodatkowo pilnuje `attemptedKeys` i LRU) oraz drugi listener `character.onChange` odbudowujący szerokość i auto-dialekt nowej postaci po przeładowaniu stanu i czyszczący RAM odmian.
- Ręczna zmiana dialektu przez `commands.ts` przechodzi przez fasadę `commandState.setDialectManual`, która po udanym zapisie woła `dialectAuto.cancelPending()`.
- W `colorsPopup.ts` globalny `document` pobierany jest **leniwie wewnątrz `buildDom()`** — dzięki temu `init`/`destroy` wtyczki działają w Node bez DOM (testowane w Node 24), a przeglądarka buduje prawdziwe węzły DOM przy otwarciu.
- Artefakty wydania (`npm run build:release` → `scripts/build_release.mjs` + `scripts/build_zip.py`): `dist/arksylab-dargoth-1.0.0.js` (bundel ESM `es2020` bez żadnych importów zewnętrznych — test importuje go w izolowanym katalogu poza `node_modules`) i deterministyczny `dist/arksylab-dargoth-1.0.0.zip` (28 płaskich wpisów w korzeniu: 6 plików root `LICENSE`, `README.md`, `THIRD-PARTY-NOTICES.md`, `index.ts`, `plugin.json`, `tsconfig.json` + 10 `src/*.ts` + 12 `vendor/**/*.js`, stałe `date_time` 1980-01-01, `external_attr` `0o100644 << 16`, posortowane wpisy, `ZIP_DEFLATED` level 9, zapis atomowy). SHA-256 lokalnie z E10 (przed tagowaniem w E11 zbudowane i sprawdzone ponownie na finalnym HEAD): zip `346bb0396e536ecc462d7751c572c64aedb05656c43adc8b99cb73181cb7af82` (`65422` B), js `f4f6efe96a20b931085da19831df625f62781a700bd46b4579a9764eb5ca7f33` (`106501` B).

## 7.12 Wydanie 1.0.0 — stan końcowy potwierdzony przez API i pobranie publiczne (2026-12-22)

- **GitHub Release `ArkSylab v1.0.0` opublikowany:** `https://github.com/Isithunzi000/arkadia-dargoth-arksylab/releases/tag/v1.0.0` (ID `493100134`, `draft: false`, `prerelease: false`). Tag `v1.0.0` to tag adnotowany (obiekt tagu `25059dcc183936bbf1e9a72dd33ef834d0294666`) wskazujący commit kodu **`b1d712bb7631d5f2ec07f0c8551f8e463a67bb93`**. Tag nie został przesuwany; późniejsze commity na `main` zapisują wyłącznie rejestr wydania w dokumentach.
- Załączniki zweryfikowane publicznym pobraniem (bez nagłówka autoryzacji, SHA-256 zgodny co do bajtu z lokalną budową z commita tagu i z polem `digest` API):
  - `arksylab-dargoth-1.0.0.zip` — **65422 B**, SHA-256 `346bb0396e536ecc462d7751c572c64aedb05656c43adc8b99cb73181cb7af82`,
  - `arksylab-dargoth-1.0.0.js` — **106501 B**, SHA-256 `f4f6efe96a20b931085da19831df625f62781a700bd46b4579a9764eb5ca7f33`.
- Audyt przed tagowaniem wykonany na czystej kopii z `npm ci` na Node 24: `vendor:check` (`12`), `typecheck` 0, `build` i `build:release` (dwie budowy identyczne bajtowo), testy **116/116 pass**, skan higieny **0 naruszeń**; wszystkie 13 wcześniejszych komunikatów commitów na `main` przeszło lokalny linter. CI na commicie kodu `b1d712bb` miało `success` (`unit (24.x)`).
- **Marketplace i npm nietknięte:** zero kontaktu z `arkadia-package-publish`, API katalogu i rejestrem npm. Repozytorium `arksylab-js` pozostaje nietknięte na `v1.1.2`.

## 8. Wzorce życia z repo biblioteki (`arksylab-js` 1.1.2 — tylko odczyt API)

- `COMMAND_NAMES.pl` w 1.1.2 ma już `dialect: 'dialekt'`; `matchCommand(key, token)` rozpoznaje angielskie i polskie nazwy bez względu na wielkość liter.
- `parseColorsArgs(tokens)` zwraca: `{action:'list'}` dla `[]`, `{action:'reset'}` dla `reset`, `{action:'picker', scope}` dla `otwarte|haslowe|open|keyed` bez hex, `{action:'set', scope, hex}` (hex lowercased) dla poprawnego `#rrggbb`, `{action:'error', code:'UNKNOWN_COLOR_SCOPE', token}` lub `{action:'error', code:'BAD_COLOR_HEX', color}`. Przed użyciem w E6 odczytujemy dokładne szablony komunikatów z `vendor/` (nazwy pól parametrów w `profile.messages` / katalogu komunikatów — np. czy `UNKNOWN_COLOR_SCOPE` mapuje na parametr `{which}` czy `{scope}` — bez zgadywania, weryfikacja testem braku `{...}` na wypisie).
- `parseWidthArgs(tokens)` zwraca `{action:'status'|'auto'|'reset'}` lub `{action:'error', code:'UNKNOWN_WIDTH_ARG', token}`.
- `buildGmcpRequest(pkg)` zwraca surowe bajty telnetu `Uint8Array` (`IAC SB 201 <pkg> IAC SE`) — tylko do użytku bibliotecznego; w kliencie Dargoth używamy `window.client.sendGmcp(pkg)` (patrz 5.1 i 7.7).
- `SEND_ERRORS` = `UNKNOWN_CARRIER`, `OVER_LIMIT`, `KEYED_NEEDS_PASSPHRASE`, `RECIPIENT_NOT_FOUND`. `checkSend` sprawdza kolejno: nośnik → hasło przy trybie kluczowym → limit bajtów UTF-8 (dla treści `<co>` przekazywanej do `checkSend` podajemy sam tekst wiadomości — limit dotyczy ładunku). `buildSendLine` łączy `[prefix, carrier, adverb?, recipient?, wire].join(' ')`; niepusty `adverb` dla nośnika spoza `profile.adverbCarriers` rzuca wyjątek (obsługiwany w `try/catch` lub wcześniej blokowany regułami parsera).

## 9. Co jest poza zakresem / nie ruszamy

- Zmiany w `Isithunzi000/arksylab-js` (zamrożone na `v1.1.2`).
- Publikacja na npm lub w katalogu marketplace Dargoth.
- Baza odmian na dysku / IndexedDB (świadomie tylko RAM 100 wpisów).
- Separatory ` : ` w komendach, automatyczna zmiana odmiany celu podanego przez gracza, wymuszanie mianownika na graczu (wszystko odrzucone przez właściciela — nie proponować ponownie).
- Zmiana fizyki czy regexów `arksylab-js` (reguła: plugin korzysta z biblioteki, tylko ją opakowuje).
- Dotykanie wewnętrznego `odmianaStore` (IndexedDB klienta) ani ingerowanie w istniejące skrypty klienta poza przewidzianymi API pluginu.


### 7.13 Wydanie 1.0.1 — zweryfikowane na żywo fakty i decyzje z testów w grze (2026-12-22)

Pomiary wykonano na wdrożonym kliencie Dargoth (`https://delwing.github.io/arkadia-web-client-extension/`) w Chromium Playwright z prawdziwym serwerem gry, na postaci testowej `gnom` (login, hasło i imiona własne NPC nie są zapisywane w repo). Sesja zakończona poprawnie komendą `zakoncz` (`isSocketOpen() === false`), opcje serwera przywrócone i potwierdzone GMCP `char.options` (`screen_width: 0`, `autocorrect: 1`).

**Zweryfikowane fakty o serwerze i kliencie z tej sesji:**
- Ramki WebSocket klienta są kodowane w Base64 (dekodowanie `atob` w sondzie daje dokładne komendy tekstowe zakończone `
`). `commandHooks` w `CommandProcessor.sendCommand` działają na całym ciągu PRZED dzieleniem `/;/` dla `fromUserInput=true` i `/[#;]/` w pozostałych wywołaniach; każdy kawałek po `;` trafia ponownie do hooków. Zmierzone: `as powiedz a; as powiedz b` → jedna wypowiedź o treści `a; as powiedz b`; `/arksylab kolory otwarte #111111; /arksylab kolory reset` → błąd hex `#111111;` i brak obu akcji.
- `odmien`:
  - wymaga małych liter dla fraz opisowych (duża litera w `odmien <desc>` daje `Odmien <kto/co>?`; to samo słowo małymi literami daje pełną tabelę);
  - ma throttling po stronie serwera: przy 3 szybkich zapytaniach część odpowiedzi to `Slucham?`. Pomiar odstępu na łączu między wysyłkami (3 różne jednoznaczne słowa): `0 ms` i `50 ms` → 1/3 tabel, `150 ms` / `350 ms` / `600 ms` → 2/3 tabel, `1000 ms` → 3/3 tabel i 0 `Slucham?`;
  - odpowiedź tabeli przychodzi jako blok linii z pustymi liniami po nagłówku i przed `Rozpoznawane nazwy:`. Klient uruchamia `Triggers.parseLine` per pojedyncza linia (`part.text` z getterem `text` na `AnsiAwareBuffer`), a puste linie nie pasują do `ODMIEN_TRIGGER_PATTERN` — dlatego callback triggera jest wołany tylko dla linii pasujących do wzorca i maszyna faz działa poprawnie przy pojedynczym zapytaniu;
  - klient ma wbudowany pasywny skrypt `scripts/odmiana.ts` (`odmianaStore`) — nie wysyła `odmien` sam i nie modyfikuje linii.
- Po `przedstaw sie` pole `desc` obiektu w `ObjectManager` zmienia się na imię własne NPC z wielką literą (`num` i `shortcut` bez zmian). `api.gmcp.get()` zwraca lustro GMCP (`gmcp.char.info.object_num` daje numer własnej postaci, której `num` w `getObjectsOnLocation()` odpowiada). Własna postać na lokacji ma `desc` z wielką literą.
- Opcja szerokości w grze ustawiana komendą `opcje szerokosc <n>` (dozwolone `0, 40, 60, 80, 100, 150, 200` — `120` serwer odrzuca); `auto` biblioteki ustawia `0`. Autokorekta mowy: komenda `opcje autokorekta wylacz` / `opcje autokorekta wlacz` (`wylacz`, nie `wylaczona`; wartości `+`/`-` też w składni pomocy). Przy `autocorrect` `0` i `1` zdekodowany tekst jest dokładnie zgodny z wejściem (zachowuje małą literę, brak kropki i diakrytykę).
- Menu wtyczek to menu `⋯` (elipsa pozioma na końcu paska komend, przycisk `#menu-button`), wpisy mają atrybut `data-plugin-menu-entry-id` i klasę `command-menu__item`. Wpis `Kolory mowy` otwiera i kolejnym kliknięciem zamyka okno kolorów; `Escape` również zamyka okno.
- Załadowanie URL ESM z bezpośredniego adresu załącznika GitHub Release (`github.com/.../releases/download/...js`) pada przez CORS na przekierowaniu `302` i typ `application/octet-stream`; klient ma fallback do legacy `<script>` co daje `Unexpected token 'export'`. Ładowanie z HTTP serwera z `Access-Control-Allow-Origin: *` i `text/javascript` (klient dokleja `?_t=`) działa.
- Import ZIP w `Wtyczki` (`Scripts.tsx`, `usePluginZipImport`) uruchamia `pluginImport.worker` (esbuild-wasm), zapisuje skompilowany kod do IndexedDB `ArkadiaPluginsDB` (`storedScripts`, rekord `{id, data, timestamp}`) i nowy `id` z czasem (`editor_...`). Przy starcie strony `externalScripts` ładuje wszystkie `getAllStoredPluginIds()`; listę URL trzyma `globalStorage` (`scripts`), a wyłączenie wpisu działa przez `disabled_scripts` (`disablePlugin`) — dialog `Wtyczki` otwarty przy przeładowaniu potrafi nadpisać listę `scripts` ze swojego stanu.
- Dwie kopie wtyczki naraz: 4 hooki i 4 triggery; `claimStableId` przypisuje `arksylab` tylko pierwszej, druga ma `stateKey` równy swojemu ID w plugin managerze (osobne namespace'y w `plugin_data`), ale obie reagują na komendy i ich learner'y `odmien` mieszają się na linijkach serwera.

**Zamrożone decyzje poprawek w 1.0.1 (nie otwieramy ponownie bez nowych pomiarów):**
- `createOdmianaLearner` domyślnie `minSendIntervalMs = 1100`, `maxAttempts = 2` (1 próba + 1 ponowienie z powrotem na koniec kolejki). Zapytanie na serwer to `odmien <klucz małymi literami>`. Bramka `paceTimer` liczona od wysyłki (niezależna od szybkości odpowiedzi). `maxAttempts` liczone w sesji learnera (reset przy zmianie postaci i `destroy`/`resetForCharacterSwitch`).
- Nie chowamy linii `Slucham?` ani żadnych obcych linii — przechodzą na ekran i przerywają bieżące gaggowanie (ochrona ręcznego `odmien`). Chowamy tylko nagłówek, 6 oczekiwanych przypadków po kolei, linię `Rozpoznawane nazwy:` oraz linie `/^Odmien/` w fazie aktywnego zapytania. Po 6 przypadkach cache jest już zapisany i nie jest ponawiany dla samych słów kluczowych.
- Prefetch w `index.ts` filtruje obiekt własny po `object_num` z `api.gmcp.get()`.
- Instalacja zalecana z GitHub Release to ZIP w `Wtyczki`; URL ESM tylko z serwera z CORS i poprawnym MIME JS. Nie wprowadzamy poprawek do `pickTarget`/`error.recipientNotFound` (komunikaty biblioteki i istniejące testy).


#### 7.13.1 Stan końcowy wydania 1.0.1 (zweryfikowane przez API i pobranie publiczne)

- Commit wydania (tag `v1.0.1`): `44cd61e2bb57c5db99eddc366776ada3a0e9fa18`; obiekt tagu adnotowanego: `8591134b371acb5b87916d3b3082981545bb27e4`; CI `Tests` na tym commicie `success`.
- Release: `https://github.com/Isithunzi000/arkadia-dargoth-arksylab/releases/tag/v1.0.1` (opublikowany, `draft: false`, `prerelease: false`).
- `arksylab-dargoth-1.0.1.js`: 107632 B, SHA-256 `800c8f10b349ca0b03d1c7bc8247d08be700ac3f65f1c8351c87c4f6899e5f3a`.
- `arksylab-dargoth-1.0.1.zip`: 67186 B, SHA-256 `7512ab1a42435afa3cf6f0b47b53ee711d58c6f5dbc53f9198feea63c0346bf9`.
- Instalacja rekomendowana: ZIP w `Wtyczki` z menu `⋯`. Bezpośredni URL załącznika `.js` z GitHub Release pozostaje nieużywalny jako adres ESM (CORS + MIME) — udokumentowane w README. Biblioteka `arksylab-js` pozostaje zamrożona na `1.1.2` (commit `a555a07da85e37c78e2a44d47da03f8906f19baa`).
- Ponowne testy na żywo wydania 1.0.1 (URL ESM z poprawnym serwerem oraz pojedynczy wpis z importu ZIP) potwierdziły poprawność poprawek learnera: pominięcie własnej postaci, małe litery zapytań (także po `przedstaw sie`), odstęp 1100 ms, 0 `Slucham?`/błędów/przecieków w tle oraz wybór pełnych wielowyrazowych fraz Celownika i Dopełniacza z puli. Sesja zakończona `zakoncz` (`isSocketOpen() === false`), opcje gry niezmienione (`screen_width: 0`, `autocorrect: 1`).

#### 7.14 Test dwugraczowy wersji 1.0.1 i stan wydania 1.0.2 (2026-12-22)

Wyniki testu na prawdziwym serwerze gry w kliencie Dargoth (Chromium): jedna postać testowa z wtyczką **1.0.1** z załącznika wydania oraz druga postać **bez wtyczki** sterowana przez właściciela. W dokumencie celowo zero nicków, loginów i imion istot.

**Odbiór na wtyczce od postaci bez wtyczki (pakiety A–H):**
- Zwykła mowa bez ramek (`7/7`): linie przeszły nietknięte, 0 znaczników `w ArkSylab`; słowo „koniec” w środku zdania nie spowodowało żadnej akcji ubocznej.
- Otwarte sylaby wszystkich 8 dialektów (`8/8`): każda treść rozkodowana co do znaku (w tym polskie znaki UTF-8 i autokorekta serwera), kolor dokładnie `#35c4ff`.
- Hasłowe sylaby ze wspólnym hasłem (`7/7`): rozkodowane co do znaku, kolor `#b48cff`, zachowane prefiksy `szepcze do ciebie:` i `mowi do ciebie:`.
- Jawne nośniki (`6/6`): `powiedz`, `szepnij`, `powiedz do`, `'`, `"` — poprawny tekst i kolor.
- Złe hasło odbiorcy (`7/7`): 5 ramek hasłowych nadawcy przy złym haśle odbiorcy przyszło jako **dokładne surowe sylaby** (porównanie treści linii), bez dekodowania i bez znacznika; 2 ramki otwarte zdekodowały się poprawnie mimo złego hasła.
- Brak hasła u odbiorcy (`8/8`): 5 ramek hasłowych zostało surowymi sylabami bez znacznika, 2 otwarte zdekodowane, 1 zwykła mowa czysta.
- Wszystkie 7 nośników z przysłówkami i celami (`12/12`): serwer na odbiorcy tworzy prefiksy `<Kto> mowi:`, `<Kto> mowi <przysłówek>:`, `<Kto> krzyczy:`, `<Kto> krzyczy <przysłówek>:`, `<Kto> szepcze do ciebie:` — wszystkie łapane przez `LINE_PATTERN`, zachowane przed markerem `w ArkSylab`/`w ArkSylab (haslo)`, z dokładnym kolorem treści i kolorem nazwy nadawcy osobno.
- Przypadki brzegowe treści i długości (`8/8`): 1-znakowa treść otwarta (`a`) i 2-znakowa hasłowa (`tak`), dwukropki i frazy typu `mowi:`/`szepcze do ciebie:` oraz nawet tekst `w ArkSylab:` wewnątrz treści ramek (po dekodowaniu zachowane 1:1), zwykłe sylaby bez pełnej ramki i ucięty początek prawdziwej ramki pozostawione jako zwykły tekst bez znacznika (0 fałszywych dekodowań), dwie długie linie przy `screen_width: 0` bez łamania.

**Wysyłka z wtyczki (`as`/`ash`) do postaci bez wtyczki:**
- 15 komend wszystkimi nośnikami, formami z celem (`szepnij` + Celownik, `powiedz do`/`ppowiedz do`/`" … do` + Dopełniacz) oraz przysłówkami (`pkrzyknij <przysłówek>`, `ppowiedz <przysłówek> do <cel>`): na telnet wyszły same komendy gry z sylabami (0 wycieków `as`, `ash` lub `/arksylab` w ramkach WS), u odbiorcy bez wtyczki **15/15** ciągów sylab było **słowo po słowie identycznych** z wysłanymi komendami z WS, z prefiksami `<Kto> mowi:`, `<Kto> szepcze do ciebie:`, `<Kto> mowi do ciebie:`, `<Kto> krzyczy:`, `<Kto> krzyczy <przysłówek>:`, `<Kto> mowi wesolo do ciebie:`.
- Formy z `do` dla `ppowiedz`/`"` (`as ppowiedz <jak> do <cel>`, `ash ppowiedz do <cel>`, sklejone `as "<jak> do <cel>`) działają na serwerze i lokalne echa dekodują się z właściwym prefiksem. Przypomnienie reguły (nie błąd): `as ppowiedz` **bez `do`** koduje całą resztę jako treść (`adverb = null`), bo plugin nie zgaduje słownika przysłówków gry.
- Gramatyka adresowania gracza potwierdzona na żywo: `szepnij` przyjmuje **Celownik**, `powiedz do` przyjmuje **Dopełniacz** (dla gracza Celownik i Dopełniacz bywają różne od form mianownika — tabela `odmien <mianownik małymi literami>` zwraca poprawne formy).
- 4 przypadki odmowy lokalnej wysyłki z **0 ramek do gry**: nieznany nośnik, `pkrzyknij` bez treści, brak treści po celu, przekroczenie limitu (1300 B przy limicie 1241 B — komunikat `Za dluga tresc w trybie jawny: 1300 bajtow, limit 1241.`).

**Bezpieczeństwo, opcje i czyste zakończenie:**
- Wypowiedź z `<b>` i `<i>` pokazała się jako dosłowny tekst; w DOM 0 utworzonych elementów `<b>`/`<i>` w obszarze komunikatów.
- Zakończenie na osobnej zwykłej wypowiedzi `koniec` (serwer z autokorektą wysłał `Koniec.`): wtyczka i sterownik testowy wykryły dokładną wypowiedź (nie wystąpienie słowa w zdaniu), wyczyściły hasło lokalnie (`haslo reset`, 0 `/arksylab` w WS), sprawdziły opcje (`screen_width: 0` i `autocorrect: 1` przed i po sesji identyczne), wysłały `zakoncz` i potwierdziły `isSocketOpen() === false`. (Uwaga serwerowa już znana: `zakoncz` zdejmuje ekwipunek.)
- Zakres NIE pokryty tym testem: przełączenie postaci na tym samym kliencie z aktywną wtyczką, przeglądarki inne niż Chromium, dwie równoczesne instancje wtyczki.

**Poprawka 1.0.2 (szczegóły RED→GREEN w `PLAN.md` etap E13):** w `src/send.ts` funkcja `pickTarget` zwraca teraz `'no-content'`, gdy cel jest znany (z puli, słowa kluczowego, skrótu `@` lub `ob_<num>`), lecz po nim nie ma treści. Wspólny `refusePick` zamienia go na `NO_CONTENT_MSG` (`Brak treści wiadomości — nic nie wysłano.`) we wszystkich gałęziach z celem. Pojedyncze słowo spoza puli bez treści zachowuje dotychczasowe `error.recipientNotFound`. Biblioteka `arksylab-js` pozostaje zamrożona na `1.1.2`.

#### 7.14.1 Wydanie 1.0.2 — potwierdzenie publikacji (2026-12-22)

- Commit kodu i testów: `7f54ca1c135d1b9f6171d89fbdd260507852b3df` (CI run `51127207597` `success`, 127/127 lokalnie na Node 24 na tym SHA); tag adnotowany `v1.0.2` obiekt `cab715df0e3bbbe0de5fdd6237d5c50c65f7bb6c` → `7f54ca1c135d1b9f6171d89fbdd260507852b3df`.
- Release `ArkSylab v1.0.2` id `493276100` (publiczny): `arksylab-dargoth-1.0.2.js` (107538 B, SHA-256 `a59363bd359bdb6137825f26a4d30ab68fd320ce83bac87b6c6c9822c799f452`) i `arksylab-dargoth-1.0.2.zip` (67396 B, SHA-256 `34b57e976f93fd4e08efe2b81f84b3e591585996e1a2d0b349b6b64f8b93801d`). Oba pobrane publicznie identyczne bajtowo z czystego buildu tagu; `arksylab-js` nadal `1.1.2` bez zmian.

#### 7.15 Jednolity komunikat odmowy z odbiorcą — decyzja i wydanie 1.0.3 (2026-12-22)

- Właściciel wybrał wariant **jednego wspólnego komunikatu łączonego** zamiast rozdzielenia z 1.0.2: dla wszystkich odmów lokalnych w gałęziach z odbiorcą (`szepnij`, `powiedz do`, `' do`, `ppowiedz`/`"` z `do`) zwracana jest stała `TARGET_REFUSAL_MSG` z `src/send.ts`:
  `Nie rozpoznano odbiorcy lub brak treści wiadomości — nic nie wysłano.`
- Powód techniczny: pula fraz odbiorców w RAM nie zawiera gwarantowanie wszystkich form odmienionych adresatów (tło `odmien` zasila ją w czasie), więc specyficzny komunikat o braku istoty mógł być prawdopodobnie błędny dla istniejącego adresata. Formułowanie `Nie rozpoznano…` opisuje wiedzę wtyczki, nie stan gry; brak podstawiania `{recipient}` eliminuje wstawianie znanego odbiorcy w część komunikatu o nieudanym rozpoznaniu.
- Kod jest prostszy niż w 1.0.2: brak `refusePick` i braku stanu `'no-content'` (`pickTarget` ma jeden błąd `'missing'`). Nośniki bez odbiorcy nadal używają `NO_CONTENT_MSG` przy braku treści. Biblioteka `arksylab-js` pozostaje na zamrożonym `1.1.2`. Dowody RED/GREEN w `PLAN.md` etap E14.

#### 7.15.1 Wydanie 1.0.3 — potwierdzenie publikacji (2026-12-22)

- Commit kodu i testów: `249b9a95b35ec7363ec3edbd009c1ffb83a43594` (CI run `51128983418` `success`, 127/127 lokalnie na Node 24 na tym SHA); tag adnotowany `v1.0.3` obiekt `562580ff1d8bfe994cb36abd1a9cf00a68c22f7f` → `249b9a95b35ec7363ec3edbd009c1ffb83a43594`.
- Release `ArkSylab v1.0.3` id `493286876` (publiczny): `arksylab-dargoth-1.0.3.js` (107216 B, SHA-256 `6ac921af71ac6a090602815e4829db895be9e72be86ad927c44dc81fc488d972`) i `arksylab-dargoth-1.0.3.zip` (67360 B, SHA-256 `4cd9c77fbd6aeeac9e8ebc4d61dcfae2c76b223b82e94b5c8dc7777a56afb6a3`). Oba pobrane publicznie identyczne bajtowo z czystego buildu tagu; `arksylab-js` nadal `1.1.2` bez zmian.


#### 7.16 Zasada dla README gracza po przepisaniu na styl ArkBieg/ArkSzept/dargoth-plugins (2026-12-22)

- README gracza trzymamy w prostym układzie: krótki opis → `Instalacja` (neutralne metody obok siebie: ZIP, plik `.js`, URL; aktualizacja) → `Wysyłka i odbiór` → `Komendy` → `Ostrzeżenia` → `Licencja` **jako ostatnia sekcja**. Bez rekomendacji typu „zalecany, bo przetestowany”, bez opisów testów na żywo i bez terminów implementacji. Pilnuje tego `tests/docs_consistency.test.mjs` (także limit `<8000` znaków).
- ArkSylab ma od 2026-12-22 włączone GitHub Pages (`build_type: workflow`, `.github/workflows/pages.yml` publikuje pojedynczy plik `arksylab.js` pod `https://isithunzi000.github.io/arkadia-dargoth-arksylab/arksylab.js` — mechanizm wzoru z ArkSzepta). Bezpośredni adres załącznika `.js` z GitHub Releases nadal nie działa w polu adresu URL. ArkSylab nie jest w katalogu — README nie opisuje instalacji z katalogu.
- Kod i wersja pluginu pozostały `1.0.3` (commit wydania `249b9a95…`, tag `v1.0.3` bez ruszania). Zmiana dotyczy tylko dokumentacji na `main`.


#### 7.17 GitHub Pages dla adresu URL i skrócona sekcja instalacji (2026-12-22, wersja kodu nadal 1.0.3)

- Na rozkaz właściciela sekcja `## Instalacja` w README ma tylko dwie krótkie metody z krokami jak w ArkSzepta (ZIP i URL) oraz krótką `### Aktualizacja` (~855 znaków), bez wywodów o typach plików i bez wariantu wklejania kodu. ZIP prowadzi do `releases/latest/download/arksylab-dargoth-<wersja>.zip`, URL do `https://isithunzi000.github.io/arkadia-dargoth-arksylab/arksylab.js`.
- Dodano `.github/workflows/pages.yml` (Node 24, pełne bramki jakości przed publikacją, `upload-pages-artifact@v3` i `deploy-pages@v4`, `build_type: workflow` w Pages) — ten sam mechanizm publikacji co w ArkSzepta.
- Literówka w komunikacie wcześniejszego commita dokumentacji (`uprosz` zamiast `uprosc`) poprawiona nowym commitem zaczynającym się od `uprosc` (historia bez force-push).


#### 7.18 Kontrakt publikacji katalogowej (mechanizm `arkadia-package-publish`, stan 2026-12-22) i przygotowanie 1.0.4

- Katalog przyjmuje paczki ZIP z nazwą `arksylab_X_Y_Z.zip` (`ZIP_NAME_RX` podkreślenia). Dla naszych paczek katalogowych układ jak w ArkBiegu/ArkMailu: **tylko `index.ts` (bundel ESM) i `plugin.json` z `"folders": []`**. `index.ts` w ZIP musi mieć dokładnie jedno `const PLUGIN_VERSION = "X.Y.Z"` w cudzysłowie podwójnym (skrypt buildu przywraca `const` po esbuild). `plugin.json` `version` i `metadata.version` zgodne z nazwą ZIP.
- Standardowe ręczne paczki `arksylab-dargoth-X.Y.Z.zip` i `.js` pozostają dla instalacji z README — w Release dokładamy osobno `arksylab_X_Y_Z.zip` (URL assetu `releases/download/vX.Y.Z/...` używany przez `zip_url` w `publish.py` i `verify.py`).
- Pages musi serwować `index.json` z listą `plugins` zawierającą `{ name: "arksylab", zip, file: "arksylab.js", kb }` oraz bundel `arksylab.js` (`verify.py` porównuje sondą `import_probe.mjs` `PluginInfo` i ślady rejestracji z bundlem katalogu). `init()` zwraca teraz `PluginInfo` z `name`, `version`, `author` i `description`.
- `EXPECTED_REPO_ID` w `verify.py` to repo `arkadia-package-publish` (`1360323352`) — bez zmian. Slug w katalogu: `arksylab` (był wolny/404). Konfiguracja slugów w `publish.py`/`verify.py`/`publish.yml` żyje w repo `Isithunzi000/arkadia-package-publish`; publikacja odbywa się WYŁĄCZNIE ręcznym dispatch `publish.yml` z `publish=true` i osobnym jawnego zlecenia.


#### 7.18.1 Stan gotowości na katalog — przygotowane, NIE opublikowane (2026-12-22)

- Gotowe na GitHubie i w wydawcy: tag i release `v1.0.4` (3 publiczne assety, w tym `arksylab_1_0_4.zip` dla katalogu; SHA-256 w `PLAN.md`), Pages `index.json` + `arksylab.js`, slug `arksylab` skonfigurowany w `arkadia-package-publish` na `main` (`ed1fb5f09e2a1afc8858792bbb11010b6719c84c`, 113/113 testów lokalnie z archiwum). Suchy przebieg lokalny na żywych danych przeszedł (`guard OK`, plan `publish` z powodu braku wpisu).
- **W katalogu nadal BRAK wpisu `arksylab` (HTTP 404)** — żadna publikacja nie została wykonana i nie wolno jej wykonać bez osobnego jawnego rozkazu właściciela. Jedyna operacja publikująca to później ręczny dispatch `Publish plugins` z `plugin=arksylab`, `publish=true`, `verify=true`. Tagów w katalogu `publish.py` nie wysyła.


#### 7.18.2 Testy na żywo wersji 1.0.4 poza testem dwuosobowym (2026-12-22)

- Wersja `1.0.4` przeszła na żywym połączeniu klienta przeglądarkowego pełny zestaw pozostałych testów pozasieciowych: **31/31 PASS**. Szczegóły i zakres asercji zapisane w `PLAN.md` (sekcja o tej samej dacie).
- Potwierdzone na drucie: cele `@skrót` i `ob_<num>` wychodzą jako `szepnij ob_<num>` (wyłącznie obiekty niegraczowskie), ręczne dialekty `krasnolud` (id 3) i `elf` (id 1) oraz powrót do `auto` (id 2) zmieniają `dialectId` na drucie; własne kolory i prefiksy z przysłówkami działają w triggerze odbiorczym, a przy złym lub pustym haśle linia hasłowa zostaje nietknięta; zewnętrzna zmiana `screen_width` na 40 nie jest cofana, a `szerokosc reset` i `szerokosc auto` działają zgodnie z komunikatami biblioteki.
- Ważne dla kolejnych sesji na żywo: komenda `zakoncz` przenosi postać do innej lokacji (korytarza wylogowania). W testach jednosesyjnych `zakoncz` wysyłamy wyłącznie raz, na samym końcu po spełnieniu wszystkich asercji; przy błędzie połączenie zamyka się bez `zakoncz`.


#### 7.18.3 Test na żywo okna kolorów w przeglądarce i komunikatów odmowy (2026-12-22)

- Okno `ArkSylab — kolory` otwierane prawdziwym przyciskiem menu i pozycją `Kolory mowy` przeszło **18/18** asercji w kliencie przeglądarkowym: synchronizacja picker ↔ hex (z normalizacją do małych liter) i podglądu, walidacja niepoprawnego hex z dokładnym błędem bez zmiany stanu, realny wpływ kolorów z okna na styl zdekodowanych linii mowy, zapis do `plugin_data` w `localStorage`, zamykanie przyciskiem `Zamknij` i ponowne otwieranie z menu, reset do domyślnych. Szczegóły w `PLAN.md`.
- Na żywym kliencie potwierdzono też dokładny tekst jednolitego komunikatu odmowy `Nie rozpoznano odbiorcy lub brak treści wiadomości — nic nie wysłano.` (3/3) oraz `Brak treści wiadomości — nic nie wysłano.` (3/3), z zerem ramek mowy na drucie.
- Detal techniczny dla testów DOM: klient nadaje nagłówkowi okna `text-transform: uppercase`, a Chromium w `innerText` zwraca wielkie litery — asercję tytułu okna pisać bez względu na wielkość liter. Pole hex w popupie ma `maxlength=7`, więc test błędnego hex powinien używać ciągu do 7 znaków (np. `zzzzzz`).
