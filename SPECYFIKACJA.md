# Dyżurny ruchu: specyfikacja

Wersja 1, 23 grudnia 2026. Aplikacja na telefony i tablety z Androidem dla klubu modelarskiego. Dyżurni stacji na makiecie zapowiadają sobie pociągi w czasie rzeczywistym.

## Założenia

- Około 4 stacji, liczba zmienna. Każdy dyżurny obsługuje jedną stację.
- Na imprezach jest internet, więc aplikacja nie musi działać bez niego.
- Za wolny szlak odpowiada dyżurny. Aplikacja ostrzega, ale niczego nie blokuje.
- Schemat stacji pokazuje tylko, który pociąg stoi na którym torze. Bez semaforów i zwrotnic.
- Szlaki mają jeden albo dwa tory.

## Role

| Rola | Co robi | Logowanie |
|---|---|---|
| Administrator (Jacek) | Tworzy imprezę, ustawia stacje, szlaki, ludzi i listę pociągów | e-mail i hasło |
| Dyżurny | Prowadzi ruch na swojej stacji | kod imprezy, imię z listy |
| Maszynista | Zgłasza gotowy pociąg i widzi, czy ma drogę | kod imprezy, imię z listy albo wpisane |

## Życie pociągu

1. **Na liście.** Administrator wpisał numer przed imprezą.
2. **Gotowy na stacji.** Zgłasza go maszynista albo dyżurny, z torem lub bez.
3. **Pytanie o drogę.** Dyżurny A wybiera sąsiednią stację B i tor szlakowy, może zaznaczyć przelot.
4. **Droga wolna albo odmowa.** Odpowiada B. Po odmowie A może zapytać ponownie.
5. **Odjazd.** A zgłasza odjazd, B go potwierdza.
6. **Przyjazd.** B wybiera tor i przyjmuje pociąg. Tor świeci na schemacie jako zajęty.
7. **Dalej albo koniec biegu.** Pociąg wraca na listę i można go użyć ponownie.

**Przelot:** gdy pociąg jest jeszcze w drodze do B, dyżurny B może już zapytać C. Po zgodzie jednym przyciskiem zgłasza przejazd przez stację.

**Brak odpowiedzi:** po 60 sekundach karta pociągu miga na czerwono, a u dyżurnego, który ma odpowiedzieć, dźwięk powtarza się co około 15 sekund.

## Układ makiety

Administrator wybiera stacje z biblioteki i łączy je parami (szlak A–B). Z par wynika każdy układ: linia, odgałęzienie, pętla. Podgląd rysuje się sam. Dyżurny widzi tylko swoich sąsiadów.

## Budowa techniczna

- Aplikacja webowa na GitHub Pages. APK to jej opakowanie (Capacitor), więc poprawki docierają bez instalowania.
- Firebase Realtime Database i Authentication, plan Spark.
- Zmiana stanu pociągu to transakcja: gdy dwie osoby klikną naraz, przejdzie jedna, a druga dostanie komunikat.

```
events/{kod}/
  meta      nazwa, data
  stations  które stacje z biblioteki są na imprezie
  lines     a, b, n (liczba torów)
  people    name, role (disp | driver), st
  trains    no, note, driver, at {st, tr} | leg {from, to, lt, pass, ack, t}, clr {from, to, lt, pass, s, t}
  presence  kto jest połączony
  log       dziennik ruchu
admins/{uid}: true
```

## Analiza krytyczna pomysłu

**Mocne strony**

- Prosty, zamknięty przepływ: pytanie, zgoda, odjazd, potwierdzenie, przyjazd.
- Jeden stan pociągu widoczny dla wszystkich zamiast wiadomości, które można przeoczyć.
- Stała biblioteka stacji skraca przygotowanie imprezy do kilku minut.

**Słabe strony**

- **Bez internetu nie działa nic.** Na imprezę warto mieć telefon z hotspotem i umówiony powrót do zapowiadania głosem.
- **Aplikacja wie tylko to, co ktoś kliknie.** Jeśli dyżurny zapomni zgłosić odjazd, ekran rozjedzie się z makietą.
- **Kod imprezy to jedyna ochrona dla uczestników.** Kto go zna, może wejść jako dowolna osoba i zmieniać stan pociągów. W klubie to wystarcza, ale kodu nie należy publikować.
- **Uśpiony telefon nie zadzwoni.** Ekran musi być włączony; APK go podtrzymuje, dyżurny potrzebuje ładowarki.
- **Dużo klikania przy gęstym ruchu.** Przed wystawą warto zrobić próbę na dwóch stacjach.

## Do ustalenia

1. Prawdziwe schematy torów stacji Jacka i Grześka oraz mijanki Marcina. Obecne są przykładowe.
2. Nazwa i schemat czwartej stacji.
3. Czy 60 sekund do alarmu to dobry czas.
