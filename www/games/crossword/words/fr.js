/* Crossword levels in French (#1590). The format is described at the top of
   www/games/crossword/index.html, and `node tools/crossword-check.js fr` checks this file
   and draws every grid. Our own words and clues: no puzzle was copied from anywhere.
   As in French crosswords, accents and the cedilla are not written and Œ is O then E. */
(self.CROSSWORD_WORDS = self.CROSSWORD_WORDS || {}).fr = {
  keys: ['azertyuiop', 'qsdfghjklm', 'wxcvbn'],
  fold: { 'à': 'a', 'á': 'a', 'â': 'a', 'ä': 'a', 'ç': 'c', 'è': 'e', 'é': 'e', 'ê': 'e', 'ë': 'e', 'ì': 'i', 'í': 'i', 'î': 'i', 'ï': 'i', 'ñ': 'n', 'ò': 'o', 'ó': 'o', 'ô': 'o', 'ö': 'o', 'ù': 'u', 'ú': 'u', 'û': 'u', 'ü': 'u', 'ÿ': 'y', 'œ': 'oe', 'æ': 'ae' },
  levels: `
## Les fruits
pomme | On en fait du cidre et de la compote
banane | Fruit jaune et courbé qui pousse en régime
raisin | Il pousse en grappes et donne le vin
citron | Agrume jaune et très acide
cerise | Petit fruit rouge à noyau, au bout d'une longue queue
poire | Fruit à pépins, plus large en bas qu'en haut

## Les animaux
lion | Grand félin à crinière
tigre | Grand félin rayé
lapin | Il a de longues oreilles et grignote des carottes
cheval | Il hennit et porte des fers
zèbre | Cousin rayé de l'âne, qui vit en Afrique
chameau | Animal du désert à deux bosses

## À la maison
fenêtre | Ouverture vitrée qui laisse entrer le jour
tapis | Étoffe épaisse qu'on étend sur le sol
table | On y dresse le couvert
chaise | Siège à dossier, sans accoudoirs
lampe | On l'allume pour lire le soir
oreiller | On y pose la tête pour dormir

## Le corps
œil | Il sert à voir
oreille | Elle sert à entendre
dent | On la brosse matin et soir
genou | Articulation au milieu de la jambe
doigt | Chaque main en compte cinq
coude | Articulation au milieu du bras

## La nature
montagne | Les alpinistes grimpent jusqu'à son sommet
océan | Le Pacifique en est un
forêt | Grande étendue couverte d'arbres
rivière | Cours d'eau qui se jette dans un autre ou dans un lac
nuage | Masse blanche ou grise qui flotte dans le ciel
pluie | Eau qui tombe du ciel en gouttes
neige | Elle tombe en flocons blancs
étoile | Elle scintille dans la nuit

## Les métiers
boulanger | Il se lève tôt pour faire le pain
professeur | Il donne des cours en classe
médecin | Il vous ausculte avec un stéthoscope
fermier | Il cultive ses terres et élève des vaches
pilote | Il est aux commandes de l'avion
peintre | Il travaille au pinceau
cuisinier | Il prépare les plats au restaurant
chauffeur | On le paie pour tenir le volant

## À table
pain | La baguette en est une forme
fromage | Le camembert en est un
riz | Céréale souvent cultivée les pieds dans l'eau
soupe | On la mange chaude à la cuillère
salade | Laitue arrosée de vinaigrette
yaourt | Lait fermenté vendu en petits pots
gâteau | On y plante des bougies d'anniversaire
miel | Douceur fabriquée par les abeilles

## Les sports
football | Onze joueurs par équipe et un ballon rond
lutte | Combat au corps à corps, sans coups
natation | Sport qui réunit le crawl et la brasse
tennis | Sport de raquette à balle jaune
ski | Glisse sur la neige avec deux planches aux pieds
course | Le marathon en est une très longue
échecs | Jeu de plateau avec un roi et une dame
golf | Il se joue avec des clubs sur dix-huit trous

## Les villes
Londres | Capitale traversée par la Tamise
Paris | La ville de la tour Eiffel
Tokyo | Capitale du Japon
Rome | La Ville éternelle, avec son Colisée
Madrid | Capitale de l'Espagne
Lyon | Ville française au confluent du Rhône et de la Saône
Genève | Ville suisse célèbre pour son jet d'eau
Dakar | Capitale du Sénégal

## Les couleurs
rouge | Couleur de la tomate mûre
bleu | Couleur d'un ciel sans nuages
vert | Couleur des feuilles au printemps
jaune | Couleur du tournesol
blanc | Couleur du lait
noir | Couleur d'une nuit sans lune
violet | Couleur de l'aubergine
orange | Couleur de la carotte

## Les outils
marteau | Il enfonce les clous
scie | Lame dentée pour couper le bois
clé | Elle ouvre une serrure
ciseaux | Deux lames pour découper le papier
aiguille | On passe le fil dans son chas
règle | Elle aide à tracer des traits droits
pince | Outil à deux branches pour saisir
pelle | On s'en sert pour ramasser la terre ou le sable
échelle | Ses barreaux permettent de monter sur le toit
tournevis | Sa pointe plate ou cruciforme serre et desserre

## Les oiseaux
pigeon | Oiseau des villes qui portait jadis des messages
moineau | Petit oiseau brun qui picore les miettes
paon | Il fait la roue avec ses plumes colorées
aigle | Grand rapace au regard perçant, emblème de Napoléon
hibou | Rapace nocturne à aigrettes
corbeau | Oiseau noir qui croasse
cigogne | Grand échassier emblème de l'Alsace
canari | Petit oiseau jaune qu'on élève en cage
perroquet | Oiseau coloré capable de répéter des mots
canard | Il cancane sur la mare

## Dans le ciel
soleil | L'étoile qui nous éclaire le jour
lune | Elle change de forme au fil du mois
terre | La planète où nous vivons
mars | La planète rouge
galaxie | La Voie lactée en est une
astronaute | Voyageur de l'espace en combinaison
fusée | Elle décolle de son pas de tir
satellite | Engin en orbite qui relaie la télévision
télescope | Instrument pour observer les astres lointains
saturne | Planète célèbre pour ses anneaux

## La musique
guitare | Instrument à six cordes pincées
tambour | On le frappe avec des baguettes
flûte | Instrument à vent, traversière ou à bec
violon | Instrument à archet tenu sous le menton
piano | Il a des touches noires et blanches
trompette | Cuivre à trois pistons
harpe | Grand instrument triangulaire à cordes pincées
violoncelle | Grand instrument à archet, joué assis
chanson | Paroles mises en musique
chorale | Groupe de personnes qui chantent ensemble

## La cuisine
casserole | Récipient à manche pour chauffer la soupe
assiette | On y sert le repas
cuillère | On s'en sert pour manger le potage
fourchette | Couvert à dents pour piquer
verre | On y boit de l'eau
bouilloire | Elle fait chauffer l'eau du thé
frigo | Il garde le lait au frais
four | Le gâteau y cuit
théière | On y laisse infuser les feuilles avant de servir
louche | Ustensile creux à long manche pour servir le potage

## Le calendrier
printemps | Saison où les fleurs éclosent
été | La saison la plus chaude
automne | Saison des feuilles mortes
hiver | La saison la plus froide
semaine | Elle compte sept jours
janvier | Premier mois de l'année
décembre | Dernier mois de l'année
lundi | Jour qui suit le dimanche
vacances | Temps de repos sans école ni travail
anniversaire | Ce jour-là, on souffle ses bougies
`,
  // the hard set (#1981): rarer words and less direct clues, no answer from the set above
  hard: `
## Fruits moins courants
coing | Dur et âpre cru, il devient une pâte dorée
figue | Ses fleurs se cachent à l'intérieur
abricot | Il donne deux oreillons une fois coupé
mûre | On la cueille dans les ronces en fin d'été
kaki | Orange vif, il pend encore aux branches nues d'automne
grenade | Sa peau cache des centaines de grains rubis

## Bêtes des bois et d'ailleurs
loutre | Nageuse joueuse qui mange sur le dos
blaireau | Creuseur au museau rayé, il donne son nom à la brosse à raser
lynx | Félin aux oreilles ornées de touffes noires
hérisson | Il se met en boule quand on l'approche
castor | Bûcheron à queue plate
morse | Gros moustachu des glaces armé de défenses

## Recoins du logis
grenier | On y oublie des malles sous les poutres
rampe | La main la suit dans l'escalier
cheminée | Le bois y crépite en hiver
cellier | Petite pièce fraîche pour les provisions
lucarne | Petite ouverture dans le toit
perron | Quelques marches devant la porte d'entrée

## De la tête aux pieds
cheville | Elle se foule sur un trottoir
nombril | Certains croient que le monde tourne autour du leur
poignet | On y attache sa montre
paupière | Petit volet de la vue
talon | Celui d'Achille était fragile
tempe | Côté du front où l'on sent battre le sang

## Paysages
glacier | Fleuve gelé qui avance au ralenti
ravin | Entaille profonde creusée par les eaux
dune | Colline de sable que le vent déplace
marais | Terrain spongieux où chantent les grenouilles
lagune | Eau calme séparée du large par un cordon de sable
clairière | Trouée lumineuse au milieu des arbres
falaise | Muraille de roche face à la mer
estuaire | Large embouchure soumise aux marées

## Savoir-faire
cordonnier | On le dit toujours le plus mal chaussé
vitrier | Il remplace les carreaux cassés
potier | Il façonne l'argile sur son tour
tailleur | Il prend vos mesures avant de couper
apiculteur | Il enfume ses ruches sous un voile
plombier | On l'appelle en cas de fuite
libraire | Il vous conseille votre prochain roman
horloger | Il répare des mécanismes minuscules

## Dans le garde-manger
gingembre | Racine piquante que l'on râpe
noix | Ses cerneaux rappellent un petit cerveau
lentille | Petite légumineuse, ou verre posé sur l'œil
vinaigre | Il conserve les cornichons
safran | Filaments précieux tirés d'un crocus
amande | Elle parfume la galette sous forme de pâte
cannelle | Écorce roulée qui relève la compote
farine | Poudre blanche sortie du moulin

## Défis sportifs
escrime | Art de toucher au fleuret
aviron | On avance en tournant le dos à l'arrivée
haies | Le sprinteur les enjambe une à une
relais | Le témoin y passe de main en main
arbitre | Il siffle les fautes
luge | Descente couché sur des patins
voile | Sport où l'on tire des bords
escalade | On grimpe assuré par une corde

## Cartes postales
Lisbonne | Des tramways jaunes gravissent ses collines face au Tage
Oslo | Capitale nichée au fond d'un fjord
Prague | Ville aux cent clochers, traversée par la Vltava
Venise | On y prend le bateau comme ailleurs l'autobus
Nantes | Un éléphant mécanique s'y promène
Lima | Capitale péruvienne au bord du Pacifique
Bruges | Cité flamande de canaux et de dentelle
Montréal | Métropole québécoise posée sur une île

## Nuances
pourpre | Teinte jadis réservée aux empereurs
indigo | La teinture des premiers jeans
ivoire | Blanc cassé des vieilles touches de clavier
ambre | Résine fossile aux reflets chauds
ocre | Terre jaune des peintres préhistoriques
turquoise | Pierre qui donne son nom à l'eau des lagons
lilas | Arbuste parfumé d'avril, d'un mauve tendre
écarlate | Rouge éclatant qui monte parfois aux joues

## À l'atelier
burin | Il grave le métal sous les coups
rabot | Il fait voler les copeaux
enclume | Le forgeron y frappe le fer rouge
étau | Ses mâchoires serrent la pièce à travailler
entonnoir | Large en haut, étroit en bas, rien à côté
charnière | La porte pivote dessus
truelle | Le maçon y prend son mortier
poulie | Roue à gorge qui soulage l'effort
boulon | Il va de pair avec son écrou
perceuse | Elle fait des trous en tournant

## Plumes
héron | Échassier patient, immobile au bord de l'eau
mésange | Petite acrobate qui vient aux boules de graisse
faucon | Rapace qui fond sur sa proie à toute vitesse
hirondelle | Une seule ne fait pas le printemps
pélican | Il porte une poche sous le bec
pivert | Oiseau au cri rieur, grand amateur de fourmis
alouette | Elle grisolle très haut au-dessus des blés
pie | Bavarde en noir et blanc
coucou | Il pond dans le nid des autres
cygne | Vilain petit canard devenu majestueux

## Nuit claire
comète | Voyageuse glacée à longue chevelure
météore | Trait lumineux qui fait formuler un vœu
nébuleuse | Pouponnière d'astres faite de gaz
éclipse | Un corps céleste passe dans l'ombre d'un autre
orbite | Trajet bouclé imposé par la gravité
cratère | Cicatrice d'un impact
jupiter | Géante à la grande tache rouge
vénus | On l'appelle l'étoile du berger
zénith | Point situé juste au-dessus de la tête
mercure | La plus petite planète, tout près de l'astre du jour

## Salle de concert
hautbois | Il donne le la à l'orchestre
basson | Bois grave au long tuyau
cymbale | Disque de cuivre qui éclate au bouquet final
cadence | Allure régulière d'un morceau
octave | Intervalle d'un do au suivant
rappel | Le public l'obtient à force d'applaudir
refrain | On le reprend en chœur
berceuse | Air doux qui aide bébé à s'endormir
banjo | Caisse ronde du bluegrass
rythme | Le pied le bat tout seul

## Tiroirs de cuisine
passoire | Elle retient les pâtes et laisse filer l'eau
fouet | Il monte les blancs en neige
râpe | Elle réduit le gruyère en filaments
poêle | On y fait sauter les crêpes
tablier | Noué autour de la taille contre les taches
mortier | Le pilon y écrase les épices
tamis | On y passe la farine
serviette | Posée sur les genoux à table
soucoupe | Petite compagne de la tasse
couvercle | Il coiffe la marmite

## Au fil du temps
aurore | Lueur rose qui précède le lever du soleil
siècle | Cent ans
décennie | Dix tours autour du soleil
soirée | Elle commence quand le jour décline
solstice | Jour le plus long ou le plus court
almanach | Recueil annuel de lunes et de dictons
cadran | Solaire, il indique l'heure grâce à une ombre
sablier | Le temps y coule grain par grain
minuit | Heure où le carrosse redevient citrouille
février | Mois qui gagne parfois un jour
`
};
