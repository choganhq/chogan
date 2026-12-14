/* Crossword levels in Catalan (#1590). The format is described at the top of
   www/games/crossword/index.html, and `node tools/crossword-check.js ca` checks this file
   and draws every grid. Our own words and clues: no puzzle was copied from anywhere. */
(self.CROSSWORD_WORDS = self.CROSSWORD_WORDS || {}).ca = {
  keys: ['qwertyuiop', 'asdfghjklç', 'zxcvbnm'],
  fold: { 'à': 'a', 'á': 'a', 'è': 'e', 'é': 'e', 'í': 'i', 'ï': 'i', 'ò': 'o', 'ó': 'o', 'ú': 'u', 'ü': 'u' },
  levels: `
## Fruita
poma | La fruita que va enverinar la Blancaneu
plàtan | Fruit tropical, groc i corbat
raïm | Creix en penjolls i se'n fa el vi
llimona | Cítric groc i molt àcid
cirera | Fruit petit i vermell, amb pinyol i cua llarga
préssec | Fruit d'estiu de pell vellutada

## Animals
lleó | El rei de la selva, amb crinera
tigre | Gran felí de pelatge ratllat
conill | Té les orelles llargues i li agraden les pastanagues
cavall | Renilla i porta ferradures
zebra | Animal africà amb ratlles blanques i negres
camell | Té dos geps i travessa el desert

## A casa
finestra | Obertura amb vidres per on entra la llum
catifa | Cobreix el terra i s'hi camina per sobre
taula | Hi parem els plats per dinar
cadira | Seient amb quatre potes i respatller
sofà | Moble tou on poden seure uns quants
coixí | Hi reposes el cap al llit

## El cos
ull | Serveix per veure-hi
orella | Serveix per sentir-hi
dent | Es neteja amb el raspall
genoll | Articulació del mig de la cama
colze | Articulació del mig del braç
nas | Amb ell olorem

## Natura
muntanya | Els alpinistes n'escalen el cim
mar | El Mediterrani n'és un
bosc | Molts arbres junts, amb bolets i esquirols
riu | L'Ebre o el Ter, per exemple
núvol | Cotó blanc que sura pel cel
pluja | Gotes d'aigua que cauen del cel
neu | Cau a flocs blancs a l'hivern
illa | Terra envoltada d'aigua per tot arreu

## Oficis
forner | Es lleva de matinada per fer el pa
mestre | Ensenya els infants a l'escola
metge | Visita els malalts i fa receptes
pagès | Conrea els camps
pilot | Condueix l'avió
pintor | Treballa amb pinzells i paleta
cuiner | Mana entre olles i fogons
lampista | El crides quan una canonada perd aigua

## Menjar
pa | Se'n fan llesques per sucar-hi tomàquet
formatge | Producte fet amb llet, com el manxec
arròs | El gra del risotto
sopa | Es pren calenta amb cullera
amanida | Enciam i tomàquet amb oli i vinagre
gelat | Es menja en cucurutxo o en terrina
pastís | Dolç on posem les espelmes d'aniversari
mel | Dolçor daurada que fan les abelles

## Esports
futbol | Onze contra onze i una pilota que ha d'entrar a la porteria
natació | A la piscina es practica a braçades
tennis | Raquetes, xarxa i una pilota groga
esquí | Es baixa per la neu amb dues taules llargues als peus
boxa | Dos púgils amb guants dalt d'un ring
cursa | La marató n'és una de molt llarga
escacs | Joc de reis i reines en un tauler
golf | Divuit forats, pals i una pilota petita

## Ciutats del món
barcelona | La ciutat de la Sagrada Família
parís | La ciutat de la torre Eiffel
londres | Capital travessada pel Tàmesi
tòquio | Capital del Japó
roma | La ciutat del Colosseu
madrid | Capital d'Espanya
atenes | Hi ha el Partenó
venècia | La ciutat dels canals i les góndoles

## Colors
vermell | El color d'un tomàquet madur
blau | El color del cel serè
verd | El color de l'herba
groc | El color del gira-sol
blanc | El color de la llet
negre | El color del carbó
morat | El color de l'albergínia
taronja | El color de la pastanaga
gris | El color de la cendra
marró | El color de la xocolata

## Eines
martell | Eina de cap pesant que serveix per picar
serra | Fulla dentada per tallar fusta
alicates | Eina de dos mànecs per agafar i doblegar filferro
tisores | Dues fulles que tallen paper
agulla | Té un forat per on passa el fil
regle | Serveix per traçar línies rectes i mesurar
pala | Amb ella es treu terra o sorra
escala | Té graons per pujar a dalt
clau | Obre el pany
tornavís | Fa girar els cargols

## Ocells
colom | Ocell de les places que abans portava missatges
pardal | Ocellet marró molt comú a les ciutats
paó | Desplega la cua de colors com un ventall
àguila | Gran rapinyaire de vista molt aguda
mussol | Petit rapinyaire nocturn d'ulls grossos
corb | Ocell gros i tot negre del famós poema de Poe
cigonya | La llegenda diu que porta els nadons
canari | Ocellet groc i cantaire que es té en gàbia
lloro | Pot repetir paraules
ànec | Neda a l'estany i fa «quac»

## Al cel
sol | L'estrella que ens dona la llum del dia
lluna | El satèl·lit natural de la Terra
terra | El tercer planeta des del Sol
mart | El planeta vermell
galàxia | La Via Làctia n'és una
astronauta | Viatja per l'espai amb un vestit especial
coet | Impulsa les naus cap a l'espai
cometa | Astre amb una cua brillant
telescopi | Aparell per observar estrelles llunyanes
saturn | Planeta famós pels seus anells

## Música
guitarra | Sis cordes i una caixa amb un forat
tambor | El piquem per marcar el ritme
flauta | Instrument de vent prim, dolç o travesser
violí | Va sota la barbeta i es toca amb arquet
piano | Té tecles blanques i negres
trompeta | Instrument de metall amb tres pistons
arpa | Gran triangle de cordes que es pincen amb els dits
violoncel | Instrument d'arc gros que es toca assegut
cançó | Melodia amb lletra per cantar
coral | Grup de gent que canta plegada

## A la cuina
olla | S'hi bull l'escudella
plat | S'hi serveix el menjar
cullera | El cobert de la sopa
forquilla | El cobert amb pues
got | Hi bevem l'aigua
paella | Estri pla amb mànec per fregir
nevera | Manté la llet fresca
forn | S'hi couen les pizzes
tetera | Del seu broc surt el te
cullerot | Estri fondo de mànec llarg per servir el brou

## El calendari
primavera | L'estació en què floreixen les plantes
estiu | L'estació més calorosa
tardor | L'estació en què cauen les fulles
hivern | L'estació més freda
setmana | Set dies seguits
gener | El primer mes de l'any
desembre | El darrer mes de l'any
dilluns | El primer dia laborable després del cap de setmana
diumenge | Dia de descans que ve després de dissabte
aniversari | El teu dia especial, amb espelmes
`
};
