// Biblioteka stacji. Nową stację dopisujesz tutaj, a wszyscy dostają ją przy następnym uruchomieniu.
// typ toru: "main" = główny (przelotowy), "side" = boczny z obu stron, "dead" = ślepy (wjazd z lewej)
// UWAGA: układy torów poniżej są PRZYKŁADOWE, do zastąpienia prawdziwymi schematami.
window.STATIONS = {
  jacek:   { name: "Stacja Jacka",    example: true, tracks: [["2","side"],["1","main"],["3","side"],["5","dead"]] },
  grzesiek:{ name: "Stacja Grześka",  example: true, tracks: [["2","side"],["1","main"],["3","side"]] },
  marcin:  { name: "Mijanka Marcina", example: true, tracks: [["1","main"],["2","side"]] },
  czwarta: { name: "Czwarta stacja",  example: true, tracks: [["1","main"],["2","side"],["4","dead"]] }
};
