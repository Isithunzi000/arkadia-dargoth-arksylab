# ArkSylab

Kamuflaż mowy w sylaby dla klienta Dargoth w grze Arkadia. Wtyczka zamienia Twoją wypowiedź na sylaby przed wysłaniem do gry, a u odbiorcy z wtyczką odkodowuje je z powrotem na tekst.

- `as` — tryb otwarty: kamuflaż bez hasła. Odczyta go każdy, kto ma wtyczkę.
- `ash` — tryb z hasłem: szyfrowany. Odczyta go tylko osoba ze wspólnym hasłem.

Osoby bez wtyczki widzą w grze same sylaby przy obu trybach. Ustawienia są zapisywane osobno dla każdej postaci. Wersja: **1.0.3**.

## Instalacja

Pliki są w [wydaniach na GitHubie](https://github.com/Isithunzi000/arkadia-dargoth-arksylab/releases/latest). Zacznij od otwarcia okna **Wtyczki** w kliencie.

### Z paczki ZIP

1. Pobierz `arksylab-dargoth-1.0.3.zip` z załączników wydania.
2. Kliknij **Dodaj plugin** → **Importuj ZIP** i wskaż pobrany plik.
3. Wtyczka uruchamia się po imporcie.

### Z pliku .js (wklejony kod lub import)

1. Pobierz `arksylab-dargoth-1.0.3.js` z załączników wydania.
2. Wklej zawartość pliku w **Wtyczki** → **Dodaj plugin** albo zaimportuj plik w edytorze pluginów i zapisz nowy wpis.
3. Wpisz `/reload-plugins` lub zrestartuj klienta.

### Z adresu URL

1. Udostępnij plik `.js` na serwerze, z którego przeglądarka może go uruchomić jako skrypt (nie samo pobranie pliku).
2. Wybierz **Wtyczki** → **Dodaj plugin** → **Z adresu URL** i wpisz adres pliku (możesz też otworzyć klienta z parametrem `?add-script=<adres>`).

Bezpośredni link do `.js` z załączników GitHub Releases nie działa w polu adresu URL, bo GitHub podaje go do pobrania.

### Aktualizacja

- Z ZIP lub pliku `.js`: aktualizacja ręczna. Ponowny import ZIP tworzy nowy wpis zamiast nadpisać stary — przed importem nowej wersji usuń lub wyłącz poprzedni wpis ArkSylaba w oknie **Wtyczki**.
- Z adresu URL: klient pobiera kod z adresu przy uruchomieniu.
- Używaj tylko jednej kopii wtyczki naraz — dwie kopie odpowiadają dwa razy i jednocześnie pytają grę o odmiany.

## Wysyłka i odbiór

Po `as` lub `ash` piszesz komendę mowy i treść. Do gry trafia tylko gotowa linia z sylabami, nigdy `as` ani `ash`. Polskie znaki w treści i haśle są zachowane.

Przykłady:

- `as powiedz Cześć wszystkim` — otwarte do wszystkich na lokacji.
- `ash powiedz Tajna wiadomość` — hasłowe (wymaga ustawionego hasła).
- `as szepnij karczmarzowi Jestem w tawernie` — szept do wybranego odbiorcy.
- `as powiedz do karczmarza Psst` — wypowiedź do wybranej osoby.

- **Nośniki:** `powiedz`, `szepnij`, `ppowiedz`, `krzyknij`, `pkrzyknij`, `'` i `"` (także sklejone `'tekst` i `"tekst`). Inne komendy są odrzucane lokalnie.
- **Odmiana odbiorcy:** taka jak w grze — przy `szepnij` celownik (`karczmarzowi`), przy `powiedz do` dopełniacz (`karczmarza`). Wtyczka nie odmienia odbiorcy za Ciebie. Zamiast opisu możesz podać skrót z pokoju (`@1`) lub numer (`ob_101`).
- **Przysłówki:** w `pkrzyknij` pierwsze słowo to przysłówek (`as pkrzyknij glosno uwaga`, wymagane po nim słowa). W `ppowiedz` i `"` przysłówek działa tylko z `do`: `as ppowiedz wesolo do karczmarza czesc` albo `as "wesolo do karczmarza czesc`. Bez `do` cała reszta po nośniku idzie do treści. Słowo `do` w środku zdania nie obcina treści.
- **Limity:** jedna linia, do 1241 bajtów treści przy `as` i 1214 bajtów przy `ash`. Dłuższa treść jest odrzucana przed wysłaniem.
- **Odmowy lokalne** (nic nie idzie do gry):
  - nośniki z odbiorcą bez odbiorcy lub bez treści: `Nie rozpoznano odbiorcy lub brak treści wiadomości — nic nie wysłano.`;
  - `powiedz` w powietrze, `krzyknij` lub `pkrzyknij` bez treści: `Brak treści wiadomości — nic nie wysłano.`.
- **Odbiór na ekranie:** sylaby zastępuje `w ArkSylab:` (otwarte) lub `w ArkSylab (haslo):` (hasłowe) i tekst w kolorze. Początek linii z nazwą mówiącego zostaje bez zmian. Tryb widać po napisie, nie tylko po kolorze.
- **Brak właściwego hasła i zwykła mowa:** linia hasłowa bez hasła lub ze złym hasłem zostaje surowymi sylabami bez znacznika. Zwykła mowa też przechodzi bez zmian. Odczytany tekst pokazuje się jako zwykły tekst, nie jako kod strony. Autokorekta gry (wielka litera i kropka na końcu) nie przeszkadza.
- **Średnik `;`:** nie łącz komend `as`/`ash` ani `/arksylab` średnikiem w jednej linii. Przy `as powiedz jeden; as powiedz dwa` wtyczka zapisze w pierwszej wypowiedzi całą resztę `jeden; as powiedz dwa`. Wpisuj je po jednej. Zwykłe komendy gry działają ze średnikiem normalnie.

## Komendy `/arksylab`

Polecenia z tabeli wpisuj z prefiksem `/arksylab`. Są lokalne — nie trafiają do gry. Komunikaty wtyczki są po polsku.

| Funkcja | Polska forma / angielska forma |
|---|---|
| Ustaw hasło (może mieć spacje) | `haslo <hasło>` / `pass <hasło>` |
| Skasuj hasło | `haslo reset` / `pass reset` |
| Dialekt auto lub ręczny | `dialekt auto` / `dialect auto`, ręcznie `dialekt <nazwa>` / `dialect <nazwa>` |
| Okno kolorów | `kolory` / `colors` |
| Okno jednego koloru | `kolory otwarte` lub `haslowe` / `colors open` lub `keyed` |
| Kolor kodem i powrót do domyślnych | `kolory otwarte #35c4ff` / `colors keyed #b48cff`, potem `reset` |
| Szerokość ekranu | `szerokosc` / `width` oraz `szerokosc auto` lub `szerokosc reset` / `width auto` lub `width reset` |
| Stan wtyczki | `status` |
| Pomoc | `pomoc` / `help` |

Pełna pomoc z grą jest też pod `/arksylab pomoc`.

- **Dialekt:** do ręcznego wyboru masz `czlowiek`, `elf`, `polelf`, `ogr`, `gnom`, `krasnolud`, `halfling`, `mutant`. `auto` dobiera dialekt do rasy postaci (gdy rasa nieznana — na razie `czlowiek` i krótki komunikat). Ręczny wybór zawsze wygrywa z `auto`.
- **Kolory:** domyślne `#35c4ff` (otwarty) i `#b48cff` (hasłowy). Okno „ArkSylab — kolory” otworzysz też z menu `⋯` pod pozycją „Kolory mowy”. Ma pola wyboru, kody `#rrggbb` i podgląd; poprawny kod zapisuje się od razu.
- **Szerokość ekranu:** szerokość inna niż 0 łamie długie sylaby na kilka linii i psuje ich odczyt. Domyślne `auto` ustawia raz na sesję `opcje szerokosc 0`, pamiętając pierwotną wartość. `szerokosc reset` wyłącza to i przywraca pierwotną szerokość, jeśli była zapisana. Twoich ręcznych zmian szerokości w sesji wtyczka nie cofa, tylko ostrzega o łamaniu linii. Gdy nie odczyta początkowej szerokości, niczego nie zmienia.
- **Wielowyrazowe odbiorcy:** wtyczka odpytuje w tle grę o odmiany opisów z lokacji i chowa na ekranie tylko pełne odpowiedzi na własne pytania (oraz odmowy samej komendy). Twoje ręczne `odmien` i mowa graczy przechodzą bez zmian. Zapamiętane odmiany żyją tylko na czas sesji.

## Ostrzeżenia

1. **`as` to kamuflaż, nie szyfr.** Każdy z wtyczką lub samą biblioteką odczyta sylaby otwarte.
2. **Hasło jest zapisane lokalnie w przeglądarce.** Wtyczka go nie wypisuje ani nie wysyła do gry, ale wpis `/arksylab haslo <hasło>` trafia do lokalnej historii poleceń klienta (strzałka w górę). Wyczyścisz ją czyszcząc historię poleceń lub dane strony w przeglądarce (pełne czyszczenie danych strony kasuje też zapisane ustawienia wtyczki). Hasło nie przenosi się samo na inny komputer.
3. **Brak weryfikacji nadawcy.** Nie da się sprawdzić, kto naprawdę wysłał wypowiedź — kto zna hasło, może podszywać się pod inną osobę. Kto wcześniej zapisał przechwycone linie i pozna hasło, odczyta je później. Odkodowany tekst traktuj jak zwykłą mowę gracza.
4. **Zawinięte linie.** Wypowiedzi podzielonej na kilka linii wtyczka nie skleja — zostawia ją w oryginale.

## Licencja

Wtyczka ArkSylab jest na licencji **GNU Affero General Public License v3** (**AGPL-3.0**) — pełny tekst w pliku `LICENSE`. Dołączona biblioteka `arksylab-js` jest na licencji **MIT**. Licencje składowych są opisane w pliku `THIRD-PARTY-NOTICES.md`.
