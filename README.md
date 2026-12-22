# ArkSylab dla klienta Dargoth

Wersja wtyczki: **1.0.0** · Biblioteka kodera: `arksylab-js` **1.1.2** (dołączona lokalnie w `vendor/` z przypiętego tagu `v1.1.2`) · Licencja wtyczki: **AGPL-3.0** (dołączona biblioteka: **MIT**, patrz `THIRD-PARTY-NOTICES.md`).

ArkSylab zamienia wypowiedź postaci na sylaby wyglądające jak mowa (kamuflaż sylabowy) i odkodowuje takie wypowiedzi z powrotem na tekst u ciebie na ekranie, podmieniając sam fragment po dwukropku. Zasady kodowania pochodzą z biblioteki `arksylab-js` — wtyczka jest tylko cienkim opakowaniem tej biblioteki dla klienta Dargoth.

## Instalacja i aktualizacja

Masz dwa równoważne sposoby instalacji z GitHub Release `ArkSylab v1.0.0` na repozytorium `Isithunzi000/arkadia-dargoth-arksylab`:

1. **Jeden plik z adresu URL (zalecane przy aktualizacjach):** załaduj z URL do załącznika `arksylab-dargoth-1.0.0.js` (np. z zakładki Release na GitHub albo po własnych sposobach udostępnienia pliku). Pojedynczy plik ESM zawiera już całą bibliotekę i nie wymaga internetu do bibliotek zewnętrznych. Po podmianie adresu URL lub pliku użyj komendy klienta `/reload-plugins` albo przeładuj stronę klienta.
2. **Import paczki ZIP w edytorze pluginów klienta:** pobierz załącznik `arksylab-dargoth-1.0.0.zip` i wybierz import ZIP w edytorze pluginów Dargoth. Archiwum ma `plugin.json` w korzeniu (płaska struktura), `entryPoint` to `index.ts`, a wszystkie źródła w `src/` i `vendor/` są dołączone.

**Ważne przy ponownym imporcie ZIP:** importer ZIP w kliencie nadaje nowemu wpisowi identyfikator na podstawie czasu importu. Ponowne zaimportowanie tego samego archiwum ZIP tworzy więc **nowy wpis** w edytorze (z nowym ID), zamiast podmienić stary. Przy aktualizacji przez ZIP najpierw usuń poprzedni wpis tej wtyczki z edytora (albo zastąp ręcznie), żeby nie uruchomić dwóch kopii naraz.

## Szybki start

- `as powiedz Cześć wszystkim` — mówisz do wszystkich w lokacji zakodowaną wypowiedzią (tryb jawny).
- `as szepnij karczmarzowi Jestem w tawernie` — szepczesz do konkretnej osoby/NPC; cel piszesz sam w odpowiednim przypadku (`karczmarzowi`).
- `as powiedz do karczmarza Psst` — mówisz konkretnie do osoby (`powiedz do` wymaga w grze Dopełniacza: `karczmarza`).
- `ash powiedz tajna wiadomość` — tryb z hasłem (wymaga ustawionego hasła).
- `/arksylab haslo moje tajne haslo` — ustawia hasło dla aktualnej postaci; `/arksylab haslo reset` je kasuje.
- `/arksylab pomoc` — pełna pomoc z biblioteki (komendy pluginu i szerokość ekranu).

## Wysyłka: `as` i `ash`

- `as <komenda> <treść>` — tryb otwarty (kamuflaż, bez szyfrowania).
- `ash <komenda> <treść>` — tryb kluczowy szyfrowany ChaCha20-Poly1305 ze wspólnym hasłem.

Wtyczka przechwytuje `as` i `ash` lokalnie na samym początku przetwarzania komend, zanim klient usunie polskie znaki — dzięki temu **polskie znaki w treści i w haśle są zachowane**. Komenda zaczynająca się od `as` lub `ash` **nigdy nie idzie dosłownie do gry** (gra odpowiedziałaby `Slucham?`): do gry trafia wyłącznie gotowa komenda mowy z sylabami, wysłana z zachowaniem wielkości liter i bez lokalnego echa długiej linii sylab.

Obsługiwane nośniki (dokładnie 7 z profilu gry): `szepnij`, `powiedz`, `ppowiedz`, `krzyknij`, `pkrzyknij`, `'` i `"`. Dowolny inny token po `as`/`ash` jest odrzucany komunikatem z listą dozwolonych komend i nic nie jest wysyłane.

### Cel w wypowiedzi (`szepnij` i `powiedz do`) — odmiana po stronie gracza

Gracz pisze cel sam, w tym przypadku, który wymaga komenda gry. Wtyczka **nie zmienia odmiany celu**, nie dokleja końcówek i nie „poprawia” tego, co wpisałeś — przekazuje wpisany fragment celu dosłownie:

- **`szepnij <komu> <co>`**: `<komu>` ma być w **Celowniku** (`szepnij karczmarzowi`, `szepnij andrzejowi`, albo pełny opis w odmianie Celownika). Gdy cel to jedno słowo i wtyczka nie zna go jako frazy z puli, bierze pierwszy wyraz jako `<komu>`, a resztę jako treść `<co>`. Wielowyrazowy cel z odmianą rozpoznaje po dopasowaniu najdłuższego znanego prefiksu z puli znanych fraz. Cel podany bez treści jest odrzucany lokalnie (nic nie idzie do gry).
- **`powiedz do <kogo> <co>`** (i `'`): serwer wymaga **Dopełniacza** po `do` (`powiedz do karczmarza ...`; mianownik lub celownik po `do` gra odrzuca komunikatem `Do kogo chcesz sie odezwac?`). Dla `do` wtyczka bierze najdłuższą frazę z puli, a gdy jej nie ma — jeden pierwszy wyraz jako cel; brak treści po celu daje odmowę lokalną.

**Jak wtyczka zna frazy z puli i odmiany (bez bazy na dysku):**
- Pula celów bierze się z opisów (`desc`) istot widocznych na aktualnej lokacji (`api.objects.getObjectsOnLocation()`), ich słów kluczowych z pól `Rozpoznawane nazwy` oraz znanych form przypadków trzymanych w pamięci RAM.
- Odmiany pobierane są cicho w tle przez `odmien <opis z pokoju>`: wysyłane jedno po drugim z `echo: false` i `preserveCase: true`, bez spamu (dane zdanie/fraza jest próbowane najwyżej raz na sesję postaci; maksymalnie 30 pozycji w oczekującej kolejce naraz).
- Na ekranie chowane są **wyłącznie dokładne linie własnej, oczekiwanej odpowiedzi** na takie tło zapytanie (nagłówek, kolejne 6 przypadków w sztywnej kolejności `Mianownik` … `Miejscownik` i bezpośrednio po nich linia `Rozpoznawane nazwy:`). Każda inna linia — w tym Twoje własne, ręcznie wpisane `odmien`, mowa graczy i komunikaty gry — **przechodzi bez zmian i bez chowania**. Gdy tło zapytanie nie dostanie poprawnej odpowiedzi w ciągu 3 sekund, automat przestaje chować i przechodzi do następnego.
- Cache odmian żyje **tylko w RAM**: ostatnich **100** różnych użytych wpisów (LRU — najstarsze wypadają). Nic nie trafia do magazynu na dysku. Kluczem wpisu jest znormalizowana fraza zapytania, a nie zwrócone pole `Mianownik` (po poznaniu imienia NPC serwer zwraca już odmianę jego imienia, a stary klucz opisu nadal działa). Cache jest czyszczony przy przełączeniu postaci i przy wyładowaniu wtyczki.
- **Skróty obiektów:** hook komend działa przed rozwinięciem `@` w kliencie, więc wtyczka sama rozwiązuje `@skrót` ze `shortcut` z pokoju (np. `@1`) na `ob_<num>`. Możesz też wpisać bezpośrednio `ob_<num>` — serwer przyjmuje takie cele dla `szepnij` i `powiedz do` (sprawdzone na serwerze). Linie błędów serwera (`Szepnij komu co?`, `Do kogo chcesz sie odezwac?`) wtyczka nigdy nie chowa.

### Przysłówki (`[jak]`) — dokładne reguły

Nośniki z gniazdem przysłówka w profilu to `ppowiedz`, `pkrzyknij` oraz `"` (podwójny cudzysłów). `powiedz`, `krzyknij`, `szepnij` i `'` nie mają gniazda przysłówka.

- Dla `ppowiedz` i `"` przysłówek jest rozpoznawany **tylko na pozycjach składni z pomocy gry**:
  - `as ppowiedz <jak> do <kogo> <treść>` — 1 wyraz `<jak>` jako przysłówek i cel po `do` (np. `as ppowiedz wesolo do karczmarza czesc`);
  - `as ppowiedz do <kogo> <treść>` — bez przysłówka, z celem;
  - `as "wesolo do <kogo> <treść>` działa tak samo (sklejony cudzysłów bez spacji też jest obsługiwany; dla `'` sklejone `'<treść>` działa jak apostrof).
  - We wszystkich pozostałych przypadkach (brak `do` na pozycji 0 lub 1 albo wielowyrazowe słowo przed późniejszym `do`) **cała reszta po nośniku jest kodowana jako zwykła treść** bez przysłówka i bez celu. Słowo `do` pojawiające się gdziekolwiek w treści nie psuje wysyłki i nic nie jest obcinane. Dlaczego tak: gra ma własny wewnętrzny słownik przysłówków i bierze maksymalnie 1 wyraz — wtyczka nie zgaduje, które słowo jest przysłówkiem. Zwykłe mówienie z przysłówkiem bez kodowania piszesz bezpośrednio do gry.
- Dla `pkrzyknij` pierwszy wyraz po nośniku jest `<jak>` (`pkrzyknij <jak> <treść>` z pomocy gry), np. `as pkrzyknij wesolo proba` → do gry idzie `pkrzyknij wesolo <sylaby>`; brak `<jak>` lub `<co>` daje odmowę lokalną.

### Limity długości

Limity liczone są w bajtach UTF-8 samej treści: **1241 B** w trybie otwartym i **1214 B** w trybie kluczowym, a długość sylab nie może przekraczać 3736 znaków. Przekroczenie limitu daje komunikat z dokładnymi liczbami i nic nie jest kodowane ani wysyłane. Wariant wielolinijkowy nie jest obsługiwany. Wtyczka nie wysyła kodów `as`/`ash` do gry — po walidacji `checkSend` wywołuje `buildSendLine` z biblioteki i zdejmuje lokalny prefiks `as `/`ash `.

## Odbiór i podgląd wiadomości

- Wtyczka dopasowuje linie mowy wyrażeniem `LINE_PATTERN` z biblioteki (nie filtruje po klasie CSS typu linii — mowa w kliencie potrafi trafić do typu innego niż `say`, np. `other`).
- Linia niepasująca lub niedekodowalna przechodzi **dokładnie bez zmian** (ten sam bufor, brak chowania, brak znaczników błędu — również gdy ktoś zaszyfrował cudym hasłem).
- Przy trafieniu podmieniany jest wyłącznie zakres ładunku po prefiksie: prefiks (w tym przecinki, odstępy i część `do <kogo>`) zostaje bajt po bajcie taki sam, a na miejscu sylab pojawia się marker `w ArkSylab:` (tryb jawny) lub `w ArkSylab (haslo):` (tryb kluczowy) i odkodowana treść w wybranym kolorze. Zawsze widać marker — tryb nigdy nie jest rozpoznawany tylko po kolorze.
- Odkodowana treść jest wstawiana wyłącznie jako zwykły segment tekstowy bufora ANSI — nigdy jako HTML.
- Autokorekta serwera (`autokorekta +` / `-`) nie ma znaczenia: wielkość pierwszej litery i końcowa kropka są normalizowane przez bibliotekę. Skan `S=0..8` tokenów do pominięcia (np. przysłówek w ładunku) wykonuje sama biblioteka.

## Komendy `/arksylab`

Wszystkie podkomendy działają w obu wersjach językowych (polskiej i angielskiej), niezależnie od locale interfejsu. Nazwy subkomend pochodzą z `COMMAND_NAMES` biblioteki (w tym polska forma `dialekt`). Wpis w pasku komend `/arksylab` jest przechwytywany lokalnie i nigdy nie trafia do gry ani do komunikatu `Nieznany alias`.

| Funkcja | Polski i angielski zapis |
|---|---|
| Ustawienie hasła dla postaci | `/arksylab haslo <haslo>` lub `/arksylab pass <pass>` (może być wielowyrazowe) |
| Skasowanie hasła | `/arksylab haslo reset` lub `/arksylab pass reset` |
| Dialekt z rasy (auto) | `/arksylab dialekt auto` lub `/arksylab dialect auto` |
| Dialekt ręczny (mianownik GMCP) | `/arksylab dialekt <nazwa>` / `/arksylab dialect <nazwa>` gdzie `<nazwa>` to: `czlowiek`, `elf`, `polelf`, `ogr`, `gnom`, `krasnolud`, `halfling`, `mutant` |
| Okno kolorów i lista hex | `/arksylab kolory` lub `/arksylab colors` |
| Okno kolorów na wybranym polu | `/arksylab kolory otwarte` / `haslowe` lub `/arksylab colors open` / `keyed` |
| Ustawienie koloru wprost hex | `/arksylab kolory otwarte #35c4ff` lub `/arksylab colors keyed #b48cff` (zapisuje się małymi literami) |
| Powrót do kolorów domyślnych | `/arksylab kolory reset` lub `/arksylab colors reset` |
| Status szerokości ekranu | `/arksylab szerokosc` lub `/arksylab width` (status) |
| Tryb auto szerokości / powrót | `/arksylab szerokosc auto` lub `/arksylab szerokosc reset` (analogicznie `width auto` / `width reset`) |
| Stan wtyczki | `/arksylab status` (hasło ustawione/brak, dialekt, oba kolory i stan szerokości) |
| Pomoc | `/arksylab pomoc` lub `/arksylab help` (pełna pomoc z biblioteki z sekcją szerokości) |

Nieznana podkomenda wypisuje krótką wskazówkę `help.short`. Komunikaty pochodzą z katalogu `translate` biblioteki w języku `pl` (locale profilu).

### Dialet `auto` i GMCP

- Ręcznie wybrany dialekt (`dialekt <mianownik>`) zawsze wygrywa z trybem auto i nie jest nadpisywany odczytem GMCP.
- Tryb `auto` najpierw sprawdza rasę w lustrze GMCP klienta (`char.info.race`). Jeśli jej tam nie ma, leniwie pyta serwer przez most `window.client.sendGmcp('char.info')` (paczka `char.info` — na drucie `<pkg> {}`, co serwer Arkadii potwierdza pełną odpowiedzią `char.info`). Mapowanie ras: `czlowiek`→human, `elf`→elf, `polelf`→halfelf, `ogr`→ogre, `gnom`→gnome, `krasnolud`→dwarf, `halfling`→halfling, `mutant`→mutant.
- Gdy odpowiedź GMCP nie nadejdzie w ciągu 3 sekund albo rasa jest nieznana, dialekt spada do `czlowiek` (tabela 0) i wypisuje się jeden raz komunikat `dialect.fallback` — w trybie ręcznym nigdy nie wypisuje się komunikat o auto.

### Kolory i okno kolorów

- Domyślne kolory to `#35c4ff` (otwarty) i `#b48cff` (hasłowy), zapisywane osobno dla każdej postaci.
- Okno „ArkSylab — kolory” otwierasz z menu ⋮ (wpis „Kolory mowy”) albo komendą `/arksylab kolory`. Nigdy nie otwiera się samo przy starcie.
- Ma dwa natywne pola wyboru koloru i dwa pola hex z dwukierunkową synchronizacją, dwa syntetyczne podglądy linii mowy z markerem oraz przyciski „Przywróć domyślne” i „Zamknij”. Poprawny kod `#rrggbb` zapisuje się od razu; błędny kod blokuje zapis i pokazuje komunikat. Okno używa klas i zmiennych CSS klienta i działa na jasnym i ciemnym motywie.

### Szerokość ekranu (`szerokosc` / `width`)

Serwer Arkadii łamie długie wypowiedzi na kilka fizycznych linii, gdy opcja szerokości ekranu jest różna od 0 — to niszczy pojedynczą linię sylab. Wtyczka korzysta z czystego automatu szerokości z biblioteki (`createWidthState` / `reduceWidth` / `renderWidthNotice`):

- Domyślnie działa tryb `auto`: czyta bieżącą szerokość przez żądanie GMCP `char.options` (przez `window.client.sendGmcp`) i ustawia `opcje szerokosc 0` **raz na sesję** po poznaniu aktualnej szerokości. `persist` zapisu trwałych pól (`mode`, `originalWidth`) wykonuje się zawsze przed wysłaniem komendy zmiany szerokości.
- `originalWidth` zapisywany jest raz i nigdy nie jest nadpisywany przez późniejsze wartości (np. przez `0` w kolejnej sesji bez resetu).
- Odczyt GMCP ma 2 próby po ~2 sekundy (pierwsza próba + 1 ponowienie). Gdy odczyt się nie powiedzie, wypisywany jest `width.readFailed` z ostrzeżeniem o łamaniu linii i wtyczka **nie ustawia szerokości na ślepo**.
- **Ręczne zmiany szerokości gracza w sesji nigdy nie są cofane**: powiadomienie `width.external` pojawia się przy prawdziwej zewnętrznej zmianie szerokości (własne echo komendy wtyczki jest rozpoznawane i cichsze). Przy niepotwierdzonym ustawieniu wewnętrznym inne wartości czekają na potwierdzenie lub timeout (`set-timeout`) przed oceną jako zmiana zewnętrzna.
- `szerokosc reset` zapisuje tryb `off`, przywraca zapisaną pierwotną szerokość i czyści zapisany oryginał do `null` (`width.restored`). Gdy oryginału nie zapisano, nie wysyła żadnej komendy zmiany szerokości i wypisuje `width.noOriginal`. W trybie `off` kolejne ręczne zmiany nie są komentowane (poza jednym ostrzeżeniem na starcie przy szerokości różnej od 0).
- Ostrzeżenie o zawijaniu (`width.wrapWarn`) jest doklejane zgodnie z biblioteką zawsze wtedy, gdy istotna szerokość jest różna od 0 lub nieznana. Częściowe paczki `char.options` bez własnego klucza `screen_width` oraz tablica wartości z `char.options.info` są ignorowane. Wszystkie komunikaty przechodzą przez `renderWidthNotice`, a listener `gmcp.char.options` jest zdejmowany w `destroy()`.

## Stan per postać i cykl życia

- Hasło, kolor otwarty, kolor hasłowy oraz ustawienie dialektu są zapisywane osobno dla każdej postaci (`api.storage.character`). Stan szerokości trzyma w magazynie tylko `{ mode, originalWidth }`.
- Klucz szyfru z hasła (`scrypt`, koszt setek milisekund) jest liczony **tylko raz na zmianę hasła i na postać** (przy pierwszym użyciu wymagającym klucza) i trzymany jako bajty w pamięci RAM. Przy zmianie hasła, przełączeniu postaci lub `destroy()` stary bufor klucza jest zerowany. Przełączenie postaci przeładowuje ustawienia nowej postaci i buduje od nowa sesję szerokości i auto-dialektu, kasując cache odmian i kolejki w RAM.
- W `destroy()` wszystko jest sprzątane: listenerzy zdarzeń (`events.off` i `AbortController`), oba hooki komend (`commandHooks.unregister`), oba triggery (`removeByTag('arksylab')`), okno kolorów i wpis menu (`close`, `remove`), wszystkie timery oraz cache RAM i bajty klucza. Wielokrotny `destroy()` jest bezpieczny, a ponowne `init` sprząta poprzednią instancję przed założeniem nowej (`/reload-plugins` działa bez duplikowania callbacków).

## Ostrzeżenia — przeczytaj przed użyciem

1. **Tryb otwarty (`as`) to jawny tekst, nie szyfr.** Każdy gracz lub obcy klient mający tę bibliotekę może odczytać sylaby. To kamuflaż przed przypadkowym okiem, nie ochrona treści.
2. **Hasło jest przechowywane lokalnie jako czysty tekst.** Wtyczka zapisuje hasło w magazynie klienta dla postaci (`api.storage.character`), który fizycznie leży w `localStorage`/magazynie przeglądarki na Twoim komputerze (mechanizm klienta trzyma dane pluginu w `plugin_data` w localStorage). Wtyczka nigdy nie wypisuje hasła w statusie, logach ani komunikatach — ale **komenda `/arksylab haslo <haslo>` wpisana w pasku wejścia klienta trafia do lokalnej historii poleceń klienta** (strzałka w górę, klucz `commandHistory` w localStorage) zanim wtyczka zdąży ją przechwycić. Historię tę czyści się w ustawieniach/w konsoli przeglądarki (`localStorage.removeItem('commandHistory')` lub czyszczenie danych strony klienta — czyści to też zapisane ustawienia wtyczki jeśli czyścisz całe dane witryny; samo usunięcie klucza `commandHistory` usuwa wyłącznie historię poleceń). Hasło nie idzie do serwera gry ani w komendzie mowy — do gry trafia wyłącznie ramka szyfrująca.
3. **Brak Perfect Forward Secrecy i brak ochrony przed aktywnym atakującym.** Kompromitacja wspólnego hasła pozwala odczytać zapisywane wcześniej przechwycone ramki tego hasła. Nie ma też weryfikacji tożsamości nadawcy (brak podpisów): ktoś znający hasło lub tryb otwarty może nadawać pod cudzym nickiem w grze — normalny efekt podszycia w mowie. Odkodowane wiadomości traktuj jak zwykły tekst gracza.
4. **Wielka liczba linii sylab w trybie jawnego tekstu** (bardzo długie wypowiedzi) nadal zależy od stabilnego połączenia i poprawnego ustawienia szerokości ekranu (`width auto`). Na wypowiedziach rozciągniętych przez zawijanie serwera dekodowanie jednoliniowe nie zadziała i linia po prostu zostanie wyświetlona w oryginale.
5. **Różne postacie / różne komputery:** wtyczka zachowuje ustawienia lokalnie w profilu przeglądarki i per postać — przełączenie profilu przeglądarki lub klienta nie przenosi hasła.

## Budowanie i testy lokalne (dla dewelopera)

Wymagany Node **24** (testy są pisane pod Node 24, `target` bundla to `es2020` dla przeglądarki i workera klienta) oraz Python 3 dla skryptu vendora i archiwum ZIP.

```
npm ci
npm run types
python3 scripts/vendor_library.py --verify-only
npm run typecheck
npm run build
npm run build:release
npm test
```

Skrypty `scripts/vendor_library.py` i `scripts/build_zip.py` mają strażniki `__main__` i czyste funkcje główne; `tests/library_vendor.test.mjs` sprawdza SHA-256 12 plików `vendor/` względem `LIBRARY-PIN.json` offline.
