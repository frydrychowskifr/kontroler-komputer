# Kontroler na komputer

Aplikacja Windows dla Kontrolera: oś dnia przy krawędzi ekranu (Twoje sprawy i plan agentów),
ikona przy zegarze, powiadomienia z przyciskami, start razem z Windows i samoczynne aktualizacje.

To tylko skorupka: wygląd i dane osi pochodzą z Twojego serwera Kontrolera (tryb `?komputer=os`),
więc zmieniają się razem z nim. Przy pierwszym uruchomieniu aplikacja pyta o adres Kontrolera;
logujesz się tak jak w przeglądarce. Ustawienia (co pokazywać, agenci, krawędź, cisza) są
zapisane tylko na danym komputerze.

## Rozwój

    npm install
    npm start          # uruchamia aplikację
    npm test           # testy ustawień

Podgląd osi bez otwierania okien: `ADRES=http://localhost:8097/?komputer=os ZRZUT=os.png npx electron narzedzia/podglad-osi.js`.

## Wydanie

Podnieś `version` w `package.json`, zrób commit i wypchnij znacznik `vX.Y.Z` — automat zbuduje
instalator i opublikuje wydanie.
