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
tetera | Del seu broc surt la infusió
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
`,
  // the hard set (#1981): rarer words and less direct clues, no answer from the set above
  hard: `
## Fruita poc vista
codony | Groc i aspre, acaba en dolç per al formatge
magrana | Amaga centenars de grans vermells
nespra | Petita, ataronjada i amb pinyols lluents
figa | La que és ben madura fa una gota de mel
caqui | Fruit de tardor, ataronjat, que pot deixar la boca aspra
maduixa | Porta les llavors per fora

## Bèsties del bosc
llúdriga | Nedadora juganera dels rius nets
teixó | Excavador nocturn amb la cara ratllada
senglar | Parent salvatge del porc, amb ullals
linx | Felí amb pinzells a les orelles
eriçó | Es fa una bola de punxes
esquirol | Enterra glans i després se n'oblida

## Racons de casa
golfes | Guarden baguls sota la teulada
rebost | Cambreta on esperen les conserves
ampit | Base de la finestra on posem testos
replà | Descans entre dos trams de graons
llindar | El trepitges en travessar la porta
safareig | Pica gran on abans es rentava la roba

## De cap a peus
turmell | Es torça amb un mal pas
melic | Record rodó del cordó
pestanya | Serrell diminut que protegeix la mirada
canell | Allà es corda el rellotge
barbeta | On neix la perilla
taló | Part del darrere del peu

## Formes del paisatge
penyasegat | Paret de roca que cau a plom sobre les onades
altiplà | Plana que viu a les altures
barranc | Tall profund que obren les aigües
glacera | Riu de gel que avança molt a poc a poc
aiguamoll | Terreny entollat, paradís d'ocells
duna | Turó que el vent canvia de lloc
cascada | L'aigua fa un salt i brama
cala | Petita entrada de mar entre roques

## Oficis de sempre
terrissaire | Dona forma al fang al torn
ferrer | Pica metall roent sobre l'enclusa
sastre | Pren mides abans de tallar la roba
rellotger | Adoba engranatges minúsculs amb lupa
fuster | Fa mobles a cops de ribot i serra
pastor | Guia el ramat amb el gos
apicultor | Recull bresques protegit amb un vel
sabater | Canvia soles i talons

## Al rebost
llentia | Llegum menuda amb forma de lupa
cigró | Protagonista de l'hummus
safrà | Brins vermells que valen com l'or
canyella | Escorça enrotllada que perfuma la crema
vinagre | Dona el punt àcid a l'amaniment
ametlla | Ingredient principal del massapà
farina | Pols blanca que surt del molí
fesol | Llegum que molts anomenen mongeta

## Vida marina
medusa | Paraigua transparent que pica
pop | Té tres cors i vuit braços
balena | Gegant que respira per un espiracle
cloïssa | Mol·lusc que s'amaga a la sorra
cranc | Camina de costat amb dues pinces
dofí | Saltador simpàtic que xiula
tortuga | Torna a la platja on va néixer per pondre
foca | Maldestra a terra, àgil dins l'aigua

## Cel canviant
calamarsa | Boletes de gel que repiquen als vidres
gebre | Capa blanca de les matinades fredes
rosada | Perles sobre l'herba a trenc d'alba
plugim | Aigua tan fina que gairebé no mulla
llampec | Esclat de llum que anuncia el tro
boira | Núvol que baixa arran de terra
xàfec | Remullada curta i violenta
xafogor | Calor enganxosa sense gens d'aire

## El cosidor
didal | Caputxó que protegeix de les punxades
cabdell | Bola de llana que encanta al gat
bobina | Rodet petit dins la màquina de cosir
vora | Doblec cosit al baix dels pantalons
trau | Escletxa per on passa el botó
punta | Randa delicada feta amb boixets
vellut | Roba suau de pèl curt i espès
lli | Fibra vegetal que s'arruga de seguida
pedaç | Tros que allarga la vida d'una peça
cremallera | Dents que s'abracen en pujar el tirador

## Al taller
enclusa | Bloc massís que aguanta els cops de la forja
tenalles | Arrenquen claus
enformador | Fulla plana i esmolada per buidar la fusta
llima | Barra rugosa per desgastar metall
cargol | Avança tot fent voltes
femella | Parella hexagonal que s'hi enrosca
ribot | Treu encenalls i allisa el tauló
maça | Cap gros de fusta per picar sense deixar marca
nivell | La seva bombolla diu si tot és recte
barrina | Eina de mà per foradar la fusta

## Bestioles
escarabat | Insecte de closca dura que brunzeix
libèl·lula | Quatre ales transparents sobre la bassa
marieta | Vermella amb pics negres
saltamartí | Brinca entre l'herba amb potes llargues
grill | Serenata de les nits d'estiu
formiga | Traginera d'engrunes més grosses que ella
llimac | Cosí del cargol que va sense casa
cuc | Airejador amagat de la terra
eruga | Infància golafre d'una papallona
vespa | Cintura estreta i fibló

## Arbreda
alzina | Arbre mediterrani que fa glans
bedoll | Es reconeix per l'escorça blanca
xiprer | Silueta verda, alta i punxeguda
salze | Deixa caure les branques fins a l'aigua
olivera | De soca cargolada, pot viure segles
castanyer | El seu fruit ve embolicat en punxes
noguera | Dona un fruit de closca arrugada
avet | Conífera que s'adorna al desembre
pollancre | Arbre esvelt de les riberes
ametller | Floreix quan encara fa fred

## Camí i equipatge
brúixola | La seva agulla s'entossudeix a mirar al nord
motxilla | Farcell que viatja a l'esquena
cantimplora | Porta l'aigua de l'excursionista
sender | Camí estret enmig de les mates
hostal | Allotjament modest per a viatgers
andana | S'hi espera el tren
passaport | Llibreta que segellen a les fronteres
maleta | Es fa la vigília i mai no tanca
travessa | Caminada llarga d'una banda a l'altra
llanterna | Obre un cercle de llum en la fosca

## Manera de ser
garrepa | Li dol deixar anar cada moneda
tossut | No canvia d'idea per res
ingenu | S'empassa qualsevol conte
altruista | Es desviu pels altres sense esperar res
taciturn | De poques paraules i posat ombrívol
jovial | Encomana alegria allà on va
prudent | Mira dues vegades abans de travessar
gandul | Fins i tot llevar-se ho deixa per a demà
agosarat | Es llança on els altres dubten
assenyat | Toca de peus a terra

## Sobre l'escriptori
llibreta | Fulls cosits per prendre notes
grapadora | Uneix papers amb una mossegada metàl·lica
maquineta | Torna la punta al llapis
estoig | Guarda els bolígrafs a la motxilla
compàs | Dibuixa cercles perfectes
carpeta | Guarda fulls entre dues tapes
tinter | Flascó on es mullava la ploma
goma | Esborra els errors
segell | Deixa la marca o viatja enganxat al sobre
esborrany | Primera versió d'un text
`
};
