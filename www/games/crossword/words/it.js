/* Crossword levels in Italian (#1590). The format is described at the top of
   www/games/crossword/index.html, and `node tools/crossword-check.js it` checks this file
   and draws every grid. Our own words and clues: no puzzle was copied from anywhere. */
(self.CROSSWORD_WORDS = self.CROSSWORD_WORDS || {}).it = {
  keys: ['qwertyuiop', 'asdfghjkl', 'zxcvbnm'],
  fold: { 'à': 'a', 'è': 'e', 'é': 'e', 'ì': 'i', 'í': 'i', 'ò': 'o', 'ó': 'o', 'ù': 'u', 'ú': 'u' },
  levels: `
## Frutta
mela | Il frutto avvelenato di Biancaneve
banana | Frutto tropicale giallo e ricurvo
uva | Cresce a grappoli e diventa vino
limone | Agrume giallo dal succo molto aspro
ciliegia | Piccolo frutto rosso con il nocciolo e il picciolo lungo
pesca | Frutto estivo dalla buccia vellutata

## Animali
leone | Il re della savana, con la criniera
tigre | Grande felino dal mantello a strisce
coniglio | Ha le orecchie lunghe e va matto per le carote
cavallo | Nitrisce e porta i ferri agli zoccoli
zebra | Sembra un puledro con il pigiama a righe
cammello | Ha due gobbe e attraversa il deserto

## In casa
finestra | Apertura nel muro con i vetri, da cui entra la luce
tappeto | Si stende sul pavimento per scaldare la stanza
tavolo | Ci si apparecchia sopra per mangiare
sedia | Ha quattro gambe e uno schienale
divano | Mobile imbottito del salotto, per più persone
cuscino | Morbido appoggio per la testa a letto

## Il corpo
occhio | Serve per vedere
orecchio | Serve per sentire i suoni
dente | Si lava con lo spazzolino
ginocchio | Snodo a metà della gamba
gomito | Snodo a metà del braccio
naso | Annusa i profumi

## Natura
montagna | Gli alpinisti ne scalano la vetta
mare | Il Mediterraneo, per esempio
bosco | Tanti alberi, e magari funghi e scoiattoli
fiume | Corso d'acqua come il Po
nuvola | Batuffolo bianco che galleggia nel cielo
pioggia | Gocce che cadono dal cielo
neve | Scende d'inverno a fiocchi bianchi
isola | Terra circondata dall'acqua da ogni lato

## Mestieri
fornaio | Si alza di notte per cuocere il pane
maestro | Insegna ai bambini della scuola primaria
medico | Visita i malati e scrive le ricette
contadino | Coltiva i campi
pilota | Guida l'aereo dalla cabina
pittore | Lavora con pennelli e tavolozza
cuoco | Comanda tra pentole e fornelli
idraulico | Lo si chiama quando perde un tubo

## Cibo
pane | Si compra in pagnotte o a fette
formaggio | Si ricava dal latte: il pecorino, per esempio
riso | Chicchi bianchi con cui si preparano i supplì
minestra | Si mangia calda col cucchiaio, con verdure o pasta
insalata | Lattuga e pomodori conditi con olio e aceto
gelato | Si gusta in cono o in coppetta
torta | Dolce con le candeline al compleanno
miele | Dolcezza dorata prodotta dalle api

## Sport
calcio | Undici contro undici e un pallone da mandare in rete
nuoto | In piscina si pratica a bracciate
tennis | Racchette, rete e pallina gialla
sci | Si scende sulla neve con due assi ai piedi
pugilato | Due atleti con i guantoni sul ring
corsa | La maratona è una gara di questo tipo
scacchi | Gioco di re e regine su 64 caselle
golf | Diciotto buche, mazze e una pallina

## Città del mondo
roma | La città del Colosseo
parigi | Vi svetta la Torre Eiffel
londra | Capitale bagnata dal Tamigi
tokyo | Capitale del Giappone
napoli | Sorge ai piedi del Vesuvio ed è la patria della pizza
madrid | Capitale della Spagna
atene | Vi si trova il Partenone
venezia | La città dei canali e delle gondole

## Colori
rosso | Il colore del pomodoro maturo
azzurro | Il colore del cielo sereno
verde | Il colore dell'erba
giallo | Il colore del girasole
bianco | Il colore del latte
nero | Il colore del carbone
viola | Il colore della melanzana
arancione | Il colore della carota
grigio | Il colore della cenere
marrone | Il colore del cioccolato

## Attrezzi
martello | Batte i chiodi nel muro
sega | Lama dentata per tagliare il legno
pinza | Si stringe per afferrare o tirare
forbici | Due lame incrociate che tagliano la carta
ago | Nella sua cruna passa il filo
righello | Listello graduato per tracciare linee dritte
pala | Serve a spostare terra o sabbia
scala | Ha i pioli per salire in alto
chiave | Apre la serratura
cacciavite | Gira le viti

## Uccelli
piccione | Uccello delle piazze che un tempo portava messaggi
passero | Uccellino marrone comunissimo nei giardini
pavone | Apre a ventaglio la sua coda colorata
aquila | Grande rapace dalla vista acutissima, presente in molti stemmi
gufo | Rapace notturno con due ciuffi di penne sul capo
corvo | Uccello nero che gracchia
cicogna | La leggenda dice che porti i neonati
canarino | Uccellino giallo e canterino tenuto in gabbia
pappagallo | Può ripetere le parole
anatra | Nuota nello stagno e fa qua qua

## Nel cielo
sole | La stella che ci dà la luce del giorno
luna | Di notte può essere piena o a falce
terra | Il terzo pianeta a partire dal Sole
marte | Il pianeta rosso
galassia | La Via Lattea è una di queste
astronauta | Viaggia nello spazio con la tuta
razzo | Porta le sonde fuori dall'atmosfera
cometa | Astro con una lunga coda luminosa
telescopio | Strumento per osservare le stelle lontane
saturno | Pianeta celebre per i suoi anelli

## Musica
chitarra | Sei corde e una cassa con il foro
tamburo | Si percuote per tenere il ritmo
flauto | Strumento a fiato sottile, dolce o traverso
violino | Si tiene sotto il mento e si suona con l'archetto
pianoforte | Ha tasti bianchi e neri
tromba | Ottone con tre pistoni
arpa | Grande strumento triangolare a corde pizzicate
violoncello | Grande strumento ad arco suonato da seduti
canzone | Melodia con le parole da cantare
coro | Gruppo di persone che cantano insieme

## In cucina
pentola | Ci bolle l'acqua per la pasta
piatto | Stoviglia in cui si serve il cibo
cucchiaio | La posata per il brodo
forchetta | La posata con i rebbi
bicchiere | Ci si beve l'acqua
padella | Tegame basso con il manico, per friggere
frigo | Tiene il latte al fresco
forno | Ci si cuociono le lasagne
teiera | Dal suo beccuccio si versa il tè
mestolo | Grosso cucchiaio per servire la zuppa

## Il calendario
primavera | La stagione in cui sbocciano i fiori
estate | La stagione più calda
autunno | La stagione delle foglie che cadono
inverno | La stagione più fredda
settimana | Sette giorni di fila
gennaio | Il primo mese dell'anno
dicembre | L'ultimo mese dell'anno
lunedì | Il primo giorno lavorativo dopo il fine settimana
domenica | Giorno di riposo che segue il sabato
mese | In un anno ce ne sono dodici
`
};
