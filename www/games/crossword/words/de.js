/* Crossword levels in German (#1590). The format is described at the top of
   www/games/crossword/index.html, and `node tools/crossword-check.js de` checks this file
   and draws every grid. Our own words and clues: no puzzle was copied from anywhere.
   Ä, Ö and Ü are letters of their own with their own keys; ß is written as SS, as German
   crosswords do, so it needs no key. */
(self.CROSSWORD_WORDS = self.CROSSWORD_WORDS || {}).de = {
  keys: ['qwertzuiopü', 'asdfghjklöä', 'yxcvbnm'],
  fold: { 'ß': 'ss', 'à': 'a', 'á': 'a', 'â': 'a', 'ç': 'c', 'è': 'e', 'é': 'e', 'ê': 'e', 'ë': 'e', 'î': 'i', 'ï': 'i', 'ñ': 'n', 'ô': 'o', 'û': 'u' },
  levels: `
## Obst
Apfel | Wilhelm Tell schoss ihn vom Kopf seines Sohnes
Birne | Nach ihrer Form ist die alte Glühlampe benannt
Banane | Gelbe, krumme Frucht, die man schält
Kirsche | Kleine rote Steinfrucht, oft paarweise am Stiel
Zitrone | Ihr saurer Saft passt gut zu Fisch
Traube | Aus ihr wird Wein gepresst

## Tiere
Löwe | Großkatze mit Mähne
Tiger | Großkatze mit Streifen
Esel | Grautier mit langen Ohren, das «iah» ruft
Pferd | Es wiehert und wird mit Hufeisen beschlagen
Zebra | Schwarz-weiß gestreiftes Tier Afrikas
Kamel | Wüstentier mit Höckern

## Zu Hause
Fenster | Durch seine Scheibe fällt Licht ins Zimmer
Teppich | Weicher Belag, der auf dem Fußboden liegt
Tisch | Daran sitzt man beim Essen
Stuhl | Sitzmöbel mit Lehne für eine Person
Lampe | Man knipst sie an, um abends zu lesen
Kissen | Darauf ruht der Kopf beim Schlafen

## Der Körper
Auge | Damit sieht man
Ohr | Damit hört man
Zahn | Man putzt ihn morgens und abends
Knie | Gelenk in der Mitte des Beins
Finger | Jede Hand hat fünf davon
Ellbogen | Gelenk in der Mitte des Arms

## Natur
Berg | Kletterer wollen seinen Gipfel erreichen
Meer | Salziges Gewässer, an dessen Strand man Urlaub macht
Wald | Viele Bäume dicht beieinander
Fluss | Fließendes Gewässer, das ins Meer mündet
Wolke | Weißes Gebilde, das am Himmel zieht
Regen | Wassertropfen, die vom Himmel fallen
Schnee | Er fällt im Winter in weißen Flocken
Stern | Er funkelt am Nachthimmel

## Berufe
Bäcker | Schiebt frühmorgens Brötchen in den Ofen
Lehrer | Unterrichtet eine Schulklasse
Arzt | Hört mit dem Stethoskop das Herz ab
Bauer | Bestellt Felder und hält Kühe
Pilot | Steuert das Flugzeug
Maler | Arbeitet mit Pinsel und Farbe
Koch | Steht im Restaurant am Herd
Fahrer | Sitzt hinter dem Lenkrad

## Essen
Brot | Einen Laib davon holt man beim Bäcker
Käse | Wird aus Milch gemacht; Gouda ist eine Sorte
Reis | Körner, die man in Asien oft mit Stäbchen isst
Suppe | Man löffelt sie heiß aus dem Teller
Salat | Grüne Blätter, mit Essig und Öl angemacht
Joghurt | Säuerliches Milchprodukt, das durch Bakterien entsteht
Kuchen | Süßes Gebäck zum Nachmittagskaffee
Honig | Süße Gabe der Bienen

## Sport
Handball | Mannschaftssport, bei dem der Ball ins Tor geworfen wird
Schwimmen | Kraulen ist eine Art davon
Tennis | Schlägersport mit gelbem Filzball
Rudern | Ein Boot mit Riemen oder Skulls vorantreiben
Boxen | Kampf mit dicken Handschuhen im Ring
Schach | Brettspiel mit König und Dame
Golf | Schläger, kleiner Ball und achtzehn Löcher
Turnen | Sport an Reck und Barren

## Städte
Berlin | Stadt mit dem Brandenburger Tor
Hamburg | Deutschlands größter Seehafen, an der Elbe
Wien | Hauptstadt Österreichs
Paris | Stadt des Eiffelturms
Rom | Die Ewige Stadt mit dem Kolosseum
Madrid | Hauptstadt Spaniens
Kairo | Stadt am Nil, nahe den Pyramiden von Gizeh
Tokio | Hauptstadt Japans

## Farben
Rot | Farbe einer reifen Tomate
Blau | Farbe des wolkenlosen Himmels
Grün | Farbe frischer Blätter
Gelb | Farbe der Sonnenblume
Lila | Farbe der Lavendelblüte
Braun | Farbe der Schokolade
Grau | Farbe der Elefanten und der Mäuse
Schwarz | Farbe einer Nacht ohne Mondschein

## Werkzeug
Hammer | Damit schlägt man Nägel ein
Säge | Gezahntes Blatt, das Holz zerteilt
Zange | Zwei Griffe, um etwas zu packen und zu ziehen
Schere | Zwei Klingen, die Papier schneiden
Nadel | Durch ihr Öhr zieht man den Faden
Lineal | Damit zieht man gerade Striche und misst Zentimeter
Spaten | Damit gräbt man im Garten ein Loch
Leiter | Auf ihren Sprossen steigt man nach oben
Schlüssel | Er öffnet ein Schloss
Feile | Damit glättet man Metall durch Reiben

## Vögel
Taube | Stadtvogel, der früher auch Briefe brachte
Spatz | Kleiner brauner Frechdachs, auch Sperling genannt
Pfau | Er schlägt mit bunten Federn ein Rad
Adler | Greifvogel, der das deutsche Wappen ziert
Eule | Nachtjäger mit großen Augen
Krähe | Schwarzer Vogel, der krächzt
Storch | Langbeiniger Vogel, der angeblich die Babys bringt
Amsel | Singvogel; das Männchen ist schwarz mit gelbem Schnabel
Papagei | Bunter Vogel, der Wörter nachplappert
Ente | Wasservogel, dessen Männchen Erpel heißt

## Am Himmel
Sonne | Der Stern, der uns den Tag bringt
Mond | Er nimmt zu und wieder ab
Erde | Unser Heimatplanet
Mars | Der Rote Planet
Galaxie | Die Milchstraße ist eine
Astronaut | Reist im Raumanzug ins All
Rakete | Sie startet donnernd von der Abschussrampe
Satellit | Künstlicher Trabant, der etwa Fernsehsignale überträgt
Teleskop | Damit betrachtet man ferne Himmelskörper
Saturn | Planet, der für seine Ringe berühmt ist

## Musik
Gitarre | Zupfinstrument mit meist sechs Saiten
Trommel | Man schlägt sie mit Stöcken
Flöte | Blasinstrument mit Grifflöchern
Geige | Streichinstrument, das man unters Kinn klemmt
Klavier | Es hat schwarze und weiße Tasten
Trompete | Blechblasinstrument mit drei Ventilen
Harfe | Großes Zupfinstrument in Dreiecksform
Cello | Großes Streichinstrument, im Sitzen gespielt
Lied | Melodie mit Text zum Singen
Chor | Gruppe von Sängern

## In der Küche
Topf | Darin kocht man Nudeln
Teller | Darauf wird das Essen serviert
Löffel | Damit isst man Suppe
Gabel | Besteck mit Zinken
Glas | Daraus trinkt man Wasser
Kessel | Darin kocht das Wasser, bis es pfeift
Herd | Auf seinen Platten wird gekocht
Ofen | Darin wird der Kuchen gebacken
Kanne | Aus ihrer Tülle gießt man Tee
Kelle | Schöpfgerät mit langem Stiel

## Der Kalender
Frühling | Jahreszeit, in der die Blumen erwachen
Sommer | Jahreszeit der langen, heißen Tage
Herbst | Jahreszeit, in der das Laub fällt
Winter | Die kälteste Jahreszeit
Woche | Sieben Tage am Stück
Januar | Erster Monat des Jahres
Dezember | Letzter Monat des Jahres
Montag | Kommt gleich nach dem Sonntag
Ferien | Schulfreie Zeit
Geburtstag | Dein Ehrentag mit Kerzen auf der Torte
`
};
