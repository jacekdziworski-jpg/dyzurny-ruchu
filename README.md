# Dyżurny ruchu

Aplikacja do zapowiadania pociągów między stacjami na makiecie. Pełny opis: [SPECYFIKACJA.md](SPECYFIKACJA.md).

- **W przeglądarce:** https://jacekdziworski-jpg.github.io/dyzurny-ruchu/
- **Android (APK):** [najnowsze wydanie](https://github.com/jacekdziworski-jpg/dyzurny-ruchu/releases/latest), plik `dyzurny-ruchu.apk`. Telefon zapyta raz o zgodę na instalację z tego źródła.

Dopóki w `config.js` nie ma kluczy Firebase, aplikacja działa w trybie demo: na jednym urządzeniu, kod imprezy `DEMO`.

## Podłączenie Firebase (raz)

1. Na https://console.firebase.google.com utwórz projekt (plan Spark, bezpłatny).
2. **Authentication > Sign-in method:** włącz *Anonymous* oraz *Email/Password*.
3. **Authentication > Users:** dodaj swoje konto administratora i skopiuj jego *User UID*.
4. **Realtime Database:** utwórz bazę (Belgia, `europe-west1`) w trybie zablokowanym.
5. Zakładka **Rules:** wklej zawartość `database.rules.json` i opublikuj.
6. Zakładka **Data:** dodaj `admins` > *twój User UID* > `true` (wartość logiczna).
7. **Ustawienia projektu > Twoje aplikacje > Web:** zarejestruj aplikację i wklej podane wartości do `config.js`.

## Stacje

Układy torów są w `stations.js`. Obecne są przykładowe. Po zmianie pliku wszyscy dostają nową wersję przy następnym uruchomieniu.

## Nowe APK

Potrzebne rzadko, bo APK wczytuje aplikację ze strony. Zwiększ numer w `capacitor.config.json` (`DyzurnyApp/2`), uruchom **Actions > APK > Run workflow**, a po wydaniu ustaw ten sam numer w `config.js` (`APK_LATEST`). Każde budowanie używa innego klucza podpisu, więc przed instalacją nowego APK trzeba odinstalować stare.

## Dla programisty

`logic.js` to przejścia stanów pociągu, `store.src.js` dostęp do danych (`npm i && npm run build` tworzy `store.js`), `app.js` ekrany.
