# ArkSylab

Kamuflaż mowy w sylaby dla klienta Dargoth w grze Arkadia. Wtyczka zamienia Twoją wypowiedź na sylaby przed wysłaniem do gry, a u odbiorcy z wtyczką odkodowuje je z powrotem na tekst.

- `as` — tryb otwarty: kamuflaż bez hasła. Odczyta go każdy, kto ma wtyczkę.
- `ash` — tryb z hasłem: szyfrowany. Odczyta go tylko osoba ze wspólnym hasłem.

Osoby bez wtyczki widzą w grze same sylaby przy obu trybach. Ustawienia są zapisywane osobno dla każdej postaci.

## Instalacja

### Z Katalogu

W kliencie wejdź w **Wtyczki** → zakładka **Katalog**, wybierz ArkSylab i zainstaluj. Nowsze wydania z Katalogu aktualizujesz w tej samej zakładce. Nie instaluj obok drugiej kopii z ZIP ani z URL.

### Z paczki ZIP

1. Pobierz [arksylab.zip](https://github.com/Isithunzi000/arkadia-dargoth-arksylab/releases/latest/download/arksylab.zip).
2. W kliencie: menu `⋯` → **Wtyczki** → **Dodaj plugin** → **Importuj ZIP** → wskaż pobrany plik.
3. Zrestartuj klienta.

### Z adresu URL

1. W kliencie: menu `⋯` → **Wtyczki** → **Dodaj plugin** → **Z adresu URL** → wklej `https://isithunzi000.github.io/arkadia-dargoth-arksylab/arksylab.js`.
2. Zrestartuj klienta.

### Aktualizacja

- Katalog i adres URL aktualizują się same.
- Paczkę ZIP wymień ręcznie: usuń stary wpis ArkSylaba w **Wtyczki** (ponowny import tworzy drugi wpis) i zaimportuj nowy.
- Używaj tylko jednej kopii naraz — dwie kopie kodują i odbierają mowę dwa razy.

## Wysyłka i odbiór

Po `as` lub `ash` piszesz komendę mowy i treść. Do gry trafia tylko gotowa linia z sylabami, nigdy `as` ani `ash`. Polskie znaki w treści i haśle są zachowane.

Przykłady:

- `as powiedz Cześć wszystkim` — otwarte do wszystkich na lokacji.
- `ash powiedz Tajna wiadomość` — hasłowe (wymaga ustawionego hasła).
- `as szepnij karczmarzowi Jestem w tawernie` — szept do wybranego odbiorcy.
- `as powiedz do karczmarza Psst` — wypowiedź do wybranej osoby.

- **Nośniki:** `powiedz`, `szepnij`, `ppowiedz`, `krzyknij`, `pkrzyknij`, `'` i `"` (także sklejone `'tekst` i `"tekst`). Inne komendy są odrzucane lokalnie.
- **Odmiana i dobór odbiorcy:** przy `szepnij` podaj celownik (`karczmarzowi`), przy `powiedz do` dopełniacz (`karczmarza`, `do` może być wielkimi literami). Wtyczka nie zmienia formy wyrazów. Wielowyrazowy odmieniony opis z pokoju (`wielkouchemu cichemu elfowi` przy `wielkouchy cichy elf`) rozpoznaje po początkach wyrazów i oddziela od treści. Możesz podać skrót (`@1`) lub numer (`ob_101`). Poza rozpoznanymi frazami cel to pierwszy wyraz (wystarcza dla słów kluczowych spoza opisu); przy nieznanych długich frazach użyj `ob_` lub skrótu.
- **Przysłówki:** w `pkrzyknij` pierwsze słowo to przysłówek (`as pkrzyknij glosno uwaga`, wymagane po nim słowa). W `ppowiedz` i `"` przysłówek działa tylko z `do`: `as ppowiedz wesolo do karczmarza czesc` albo `as "wesolo do karczmarza czesc`. Bez `do` cała reszta po nośniku idzie do treści. Słowo `do` w środku zdania nie obcina treści.
- **Limity:** jedna linia, do 1241 bajtów treści przy `as` i 1214 bajtów przy `ash`. Dłuższa treść jest odrzucana przed wysłaniem.
- **Odmowy lokalne** (nic nie idzie do gry):
  - nośniki z odbiorcą bez odbiorcy lub bez treści, znak `;` lub `#` w odbiorcy: `Nie rozpoznano odbiorcy lub brak treści wiadomości — nic nie wysłano.`;
  - `powiedz` w powietrze, `krzyknij` lub `pkrzyknij` bez treści, znak `;` lub `#` w przysłówku oraz samo `as` lub `ash` bez dalszego tekstu: `Brak treści wiadomości — nic nie wysłano.`.
- **Odbiór na ekranie:** sylaby zastępuje marker z dialektem `w ArkSylab dialekt <nazwa>:` (otwarte) lub `w ArkSylab dialekt <nazwa> (haslo):` (hasłowe) i tekst w kolorze. Początek linii zostaje bez zmian. Tryb widać po napisie, nie tylko po kolorze.
- **Brak właściwego hasła i zwykła mowa:** linia hasłowa bez hasła lub ze złym hasłem zostaje surowymi sylabami bez znacznika. Zwykła mowa też przechodzi bez zmian. Odczytany tekst pokazuje się jako zwykły tekst, nie jako kod strony. Autokorekta gry (wielka litera i kropka na końcu) nie przeszkadza.
- **Średnik `;`:** nie łącz komend `as`/`ash` ani `/arksylab` średnikiem w jednej linii. Przy `as powiedz jeden; as powiedz dwa` wtyczka zapisze w pierwszej wypowiedzi całą resztę `jeden; as powiedz dwa`. Wpisuj je po jednej. Zwykłe komendy gry działają ze średnikiem normalnie. Średnik w treści jest bezpieczny do kodowania, ale nie używaj `;` ani `#` w odbiorcy ani w przysłówku — wtyczka odrzuci wtedy taką wypowiedź lokalnie.

## Komendy `/arksylab`

Polecenia z tabeli wpisuj z prefiksem `/arksylab`. Są lokalne — nie trafiają do gry. Komunikaty wtyczki są po polsku.

| Funkcja | Polska forma |
|---|---|
| Ustaw hasło (może mieć spacje) | `haslo <hasło>` |
| Skasuj hasło | `haslo reset` |
| Dialekt auto lub ręczny | `dialekt auto`, ręcznie `dialekt <nazwa>` |
| Okno kolorów | `kolory` |
| Okno jednego koloru | `kolory otwarte` lub `kolory haslowe` |
| Kolor kodem i powrót do domyślnych | `kolory otwarte #35c4ff` lub `kolory haslowe #b48cff`, potem `reset` |
| Szerokość ekranu | `szerokosc`, `szerokosc auto` lub `szerokosc reset` |
| Podgląd surowej linii z sylabami | `echo`, `echo on` lub `echo off` |
| Stan wtyczki | `status` |
| Pomoc | `pomoc` |

Pełna pomoc z grą jest też pod `/arksylab pomoc`.

- **Dialekt:** `czlowiek`, `elf`, `polelf`, `ogr`, `gnom`, `krasnolud`, `halfling`, `mutant` lub `auto`. Ustawienie daje `Ustawiono dialekt: <nazwa>.`; nieudane auto po 3 s daje `Auto dialekt niedostepne; fallback: czlowiek.` i `czlowiek` (kolejne próby też drukują). Późna rasa zmienia dialekt tylko przy zmianie jego numeru. Ręczny wybór wygrywa — z gry go nie rusza ani nie drukuje w tle.
- **Kolory:** domyślne `#35c4ff` (otwarty) i `#b48cff` (hasłowy). Okno „ArkSylab — kolory” otworzysz też z menu `⋯` pod pozycją „Kolory mowy”. Ma pola wyboru, kody `#rrggbb` i podgląd; poprawny kod zapisuje się od razu.
- **Podgląd echa (`echo`):** `on` (domyślnie) pokazuje surową linię z sylabami i pod nią odkodowaną. `echo off` daje jedną odkodowaną, samo `echo` pokazuje stan. Niedekodowane raz. Własne odbitki wymagają serwerowego `echo +` — lokalne ustawienie go nie zmienia.
- **Szerokość ekranu:** szerokość inna niż 0 łamie długie sylaby na kilka linii i psuje ich odczyt. Domyślne `auto` ustawia raz na sesję `opcje szerokosc 0`, pamiętając pierwotną wartość. `szerokosc reset` wyłącza to i przywraca pierwotną szerokość, jeśli była zapisana. Twoich ręcznych zmian szerokości w sesji wtyczka nie cofa, tylko ostrzega o łamaniu linii. Gdy nie odczyta początkowej szerokości, niczego nie zmienia.
- **Bez zapytań w tle i ukrywania:** wtyczka nigdy nie pyta sama o odmiany i niczego nie chowa na ekranie. Jeśli ręcznie wpiszesz w grze `odmien` (np. dla długich słów rozpoznawanych spoza opisu w pokoju), zapamięta pełną tabelę w pamięci na czas sesji tej postaci. Twoje ręczne `odmien` widać w całości.

## Ostrzeżenia

1. **`as` to kamuflaż, nie szyfr.** Każdy z wtyczką lub samą biblioteką odczyta sylaby otwarte.
2. **Hasło jest zapisane lokalnie w przeglądarce.** Wtyczka go nie wypisuje ani nie wysyła do gry, ale wpis `/arksylab haslo <hasło>` trafia do lokalnej historii poleceń klienta (strzałka w górę). Wyczyścisz ją czyszcząc historię poleceń lub dane strony w przeglądarce (pełne czyszczenie danych strony kasuje też zapisane ustawienia wtyczki). Hasło nie przenosi się samo na inny komputer.
3. **Brak weryfikacji nadawcy.** Nie da się sprawdzić, kto naprawdę wysłał wypowiedź — kto zna hasło, może podszywać się pod inną osobę. Kto wcześniej zapisał przechwycone linie i pozna hasło, odczyta je później. Odkodowany tekst traktuj jak zwykłą mowę gracza.
4. **Zawinięte linie.** Wypowiedzi podzielonej na kilka linii wtyczka nie skleja — zostawia ją w oryginale.

## Licencja

Wtyczka ArkSylab jest na licencji **GNU Affero General Public License v3** (**AGPL-3.0**) — pełny tekst w pliku `LICENSE`. Dołączona biblioteka `arksylab-js` jest na licencji **MIT**. Licencje składowych są opisane w pliku `THIRD-PARTY-NOTICES.md`.
