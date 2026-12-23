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
// Typy pociągów: [skrót, nazwa]. Pasażerskie to kategorie z rozkładów jazdy, pozostałe to dwie pierwsze litery oznaczeń technicznych z przepisów kolejowych.
window.TYPES = [
  ["IC", "InterCity"], ["TLK", "pospieszny TLK"], ["EIC", "Express InterCity"], ["EIP", "Express InterCity Premium"], ["EC", "EuroCity"], ["EN", "EuroNight"],
  ["IR", "interREGIO, przyspieszony"], ["R", "REGIO, regionalny"], ["Os", "osobowy"],
  ["TB", "towarowy priorytetowy"], ["TD", "towarowy intermodalny (kontenery)"], ["TP", "towarowy pospieszny"], ["TN", "towarowy niemasowy (różne wagony)"], ["TM", "towarowy masowy (np. węgiel)"], ["TL", "towarowy liniowy"], ["TK", "zdawczy (stacje i bocznice)"],
  ["LP", "lokomotywa luzem, do pociągu pasażerskiego"], ["LT", "lokomotywa luzem, do pociągu towarowego"], ["PW", "próżny skład pasażerski"],
  ["ZG", "ratunkowy"], ["ZX", "gospodarczy"]
];
// Lokomotywy i zespoły na start; administrator zmienia tę listę w zakładce Pociągi.
window.LOCOS = ["EU07", "EP07", "EP08", "EP09", "EU44", "EU160", "ET22", "ET41", "ET42", "SM30", "SM31", "SM42", "SU42", "SU45", "SU46", "SP32", "ST43", "ST44", "Ol49", "Pt47", "TKt48", "Ty2", "EN57", "EN71", "ED74", "ED160", "ED250", "SA134"];
