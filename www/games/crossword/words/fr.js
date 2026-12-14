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
tournevis | Il sert à serrer les vis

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
`
};
