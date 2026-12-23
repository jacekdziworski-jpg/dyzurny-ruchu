// Biblioteka stacji. Nową stację dopisujesz tutaj, a wszyscy dostają ją przy następnym uruchomieniu.
// tor: [numer, typ, opis]; opis można pominąć
// typ toru: "main" = przelotowy (jeden na stację), "side" = połączony z obu stron, "dead" = ślepy (wjazd z lewej)
window.STATIONS = {
  jacek:   { name: "Jackowo",    tracks: [["1","side","główny"],["2","main","główny"],["3","side","główny"],["4","side","odstawny"],["5","side","odstawny"],["6","side","odstawny"],["7","dead","bocznica tow."]] },
  marcin:  { name: "Marcionowo", tracks: [["1","main"],["2","side","mijanka"]] },
  grzesiek:{ name: "Grześkowo",  tracks: [["1","side"],["2","main"],["3","side"]] },
  kamil:   { name: "Kamilowo",   tracks: [["1","side"],["2","main"],["3","side"],["4","side"]] },
  piotrek: { name: "Piotrkowo",  tracks: [["1","side"],["2","side"],["3","side"],["4","main"],["5","side"],["6","side"],["7","side"]] },
  bogdan:  { name: "Bogdanowo",  tracks: [["1","side"],["2","main"],["3","side"]] }
};
