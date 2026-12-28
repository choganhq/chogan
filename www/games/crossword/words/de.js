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
`,
  // the hard set (#1981): rarer words and less direct clues, no answer from the set above
  hard: `
## Seltene Früchte
Quitte | Roh steinhart, gekocht ein duftendes Gelee
Pflaume | Getrocknet kennt man sie als Backobst, frisch mit blauer Haut
Aprikose | In Österreich heißt sie Marille
Holunder | Seine Blütendolden werden gern zu Sirup
Feige | Sie trägt ihre Blüten gut versteckt im Inneren
Mirabelle | Kleine gelbe Verwandte der Zwetschge aus Lothringen

## Heimliche Waldbewohner
Dachs | Grimbart mit schwarz-weiß gestreiftem Kopf
Marder | Nächtlicher Kabelbeißer unter der Motorhaube
Luchs | Pinselohren und Stummelschwanz
Biber | Baumeister mit platter Kelle am Hinterteil
Igel | Bei Gefahr eine stachelige Kugel
Hermelin | Im Winter weiß, nur die Schwanzspitze bleibt dunkel

## Ecken im Haus
Speicher | Staubiges Reich direkt unter den Ziegeln
Geländer | Daran hält sich die Hand auf der Treppe
Kamin | Darin knistert es, und oben raucht es
Diele | Erster Raum hinter der Haustür, oder ein Brett im Boden
Schwelle | Über sie trägt man traditionell die Braut
Erker | Vorgebauter Fensterplatz an der Fassade

## Von Kopf bis Fuß
Wimper | Ausgefallen darf man sie wegpusten und sich etwas wünschen
Knöchel | Runder Knubbel, der nach dem Umknicken anschwillt
Schienbein | Stößt im Dunkeln schmerzhaft an die Bettkante
Nabel | Kleine Erinnerung an die Zeit vor der Geburt
Schläfe | Dünne Stelle neben der Stirn
Ferse | Hinterster Punkt, auf den man auftritt

## Landschaften
Gletscher | Eisstrom, der im Zeitlupentempo talwärts kriecht
Schlucht | Tiefer, enger Einschnitt zwischen Felswänden
Düne | Sandberg auf Wanderschaft
Moor | Hier wird Torf gestochen
Delta | Fächerförmige Mündung mit vielen Armen
Lichtung | Heller Fleck mitten zwischen den Stämmen
Watt | Zweimal täglich Meeresboden zum Spazieren
Aue | Feuchtes Grünland, das der Strom gelegentlich überschwemmt

## Handwerk und Beruf
Schuster | Er soll angeblich bei seinen Leisten bleiben
Glaser | Setzt neue Scheiben in alte Rahmen
Töpfer | Formt Ton auf rotierender Scheibe
Schneider | Nimmt Maß, bevor er den Stoff zerlegt
Winzer | Lebt vom Ertrag der Rebstöcke
Imker | Trägt Schleier und räuchert seine Völker
Klempner | Retter beim Rohrbruch
Förster | Hüter über Bäume und Wild

## Aus der Speisekammer
Ingwer | Scharfe Knolle für winterlichen Tee
Walnuss | Ihr Kern erinnert an ein kleines Gehirn
Linse | Flache Hülsenfrucht, in Schwaben zu Spätzle
Essig | Saure Flüssigkeit, die Gurken haltbar macht
Knödel | In Bayern die runde Beilage zum Braten
Safran | Kostbare rote Fäden aus einem Krokus
Mandel | Herzstück von Marzipan
Zimt | Gewürz aus gerollter Baumrinde

## Bewegung und Wettkampf
Fechten | Duell mit Florett und Gittermaske
Rodeln | Auf Kufen liegend die Eisbahn hinab
Hürden | Hindernisse, über die Sprinter fliegen
Staffel | Vier teilen sich die Strecke und reichen ein Holz weiter
Ringen | Kräftemessen auf der Matte, Griff um Griff
Kegeln | Wer alle neune trifft, jubelt
Segeln | Kreuzen gegen den Wind
Klettern | Mit Seil und Karabiner die Wand hinauf

## Postkarten
Lissabon | Gelbe Straßenbahnen quälen sich über sieben Hügel
Oslo | Nordische Metropole am Ende eines Fjords
Prag | Karlsbrücke und hundert Türme an der Moldau
Venedig | Hier parkt man die Gondel vor der Haustür
Bern | Hier sitzt die Schweizer Regierung, der Bär ziert das Wappen
Dresden | Elbstadt mit Zwinger und Semperoper
Lima | Von hier wird Peru regiert
Bremen | Ziel von Esel, Hund, Katze und Hahn

## Feine Farbtöne
Purpur | Einst aus Schnecken gewonnen, Königen vorbehalten
Indigo | Der Farbstoff der ersten Jeans
Bernstein | Versteinertes Harz, warm wie Honiggold
Ocker | Erdiger Gelbton der Höhlenmaler
Türkis | Edelstein zwischen Himmel und Lagune
Flieder | Zartvioletter Strauch, der im Mai betört
Silber | Zweiter Platz auf dem Treppchen
Oliv | Gedämpftes Grün, benannt nach einer Steinfrucht

## In der Werkstatt
Meißel | Mit ihm schlägt der Bildhauer Stück für Stück ab
Hobel | Wo er arbeitet, fallen Späne
Amboss | Klingende Unterlage des Schmieds
Zwinge | Hält Bretter fest, bis der Leim trocken ist
Trichter | Weit oben, eng unten, nichts geht daneben
Scharnier | Daran schwingt die Tür
Bohrer | Dreht sich Loch um Loch ins Holz
Spachtel | Damit streicht man Ritzen und Löcher glatt
Niete | Metallstift, der Bleche dauerhaft verbindet
Schraube | Hat Gewinde und oft einen Kreuzschlitz

## Gefiederte Gäste
Reiher | Grauer Fischer, der reglos im Flachwasser wartet
Elster | Schwarz-weiß und angeblich auf Glänzendes aus
Falke | Er rüttelt über der Wiese, bevor er zustößt
Schwalbe | Allein macht sie noch keinen Sommer
Pelikan | Trägt seinen Einkaufsbeutel unter dem Schnabel
Specht | Zimmert mit dem Kopf voran
Lerche | Ihr Trillern begrüßt die Frühaufsteher
Meise | Kleiner Gast am winterlichen Futterknödel
Kuckuck | Lässt seine Jungen von anderen großziehen
Schwan | Vom hässlichen Entlein zur weißen Schönheit

## Sternstunden
Komet | Eisiger Wanderer mit leuchtendem Schweif
Meteor | Aufblitzende Spur, bei der man sich etwas wünscht
Nebel | Geburtswolke junger Sonnen, oder trübe Herbstluft
Krater | Narbe eines Einschlags
Jupiter | Gasriese mit dem großen roten Fleck
Venus | Wird Abendstern genannt
Zenit | Punkt genau über dem Scheitel
Umlauf | Eine volle Runde um das Zentralgestirn
Merkur | Flinkster und kleinster unter den Planeten
Neptun | Ferner blauer Riese am Rand des Sonnensystems

## Im Konzertsaal
Oboe | Sie gibt dem Orchester den Stimmton
Fagott | Tiefer Holzbläser mit Doppelrohrblatt
Pauke | Kessel mit Fell, der donnern kann
Takt | Der Dirigent schlägt ihn
Oktave | Abstand von einem c zum nächsten
Zugabe | Lohn für anhaltenden Applaus
Refrain | Teil, bei dem alle wieder mitsingen
Posaune | Blechbläser mit beweglichem Zug
Zither | Alpenländisches Saiteninstrument, flach auf dem Tisch
Akkord | Mehrere Töne gleichzeitig angeschlagen

## Küchenschublade
Sieb | Lässt das Wasser durch und die Nudeln nicht
Reibe | Verwandelt Muskat in feinen Staub
Pfanne | Darin brutzeln Spiegeleier
Schürze | Umgebunden gegen Kleckse
Mörser | Gefäß, in dem der Stößel Körner zerstampft
Quirl | Dreht sich zwischen den Händen durch den Teig
Waage | Ohne sie wird das Backrezept zum Ratespiel
Serviette | Liegt gefaltet neben dem Gedeck
Nudelholz | Walze mit zwei Griffen für den Teig
Schaber | Holt den letzten Rest Teig aus der Schüssel

## Im Lauf der Zeit
Epoche | Abschnitt der Geschichte mit ganz eigenem Gesicht
Dämmerung | Zwielicht zwischen Tag und Nacht
Pendel | Schwingt gemächlich in der Standuhr
Sanduhr | Durch ihre enge Taille rieselt Korn um Korn
Quartal | Ein Viertel vom Geschäftsjahr
Lenz | Dichterwort für die Zeit der ersten Blüten
Chronik | Hält Ereignisse schön der Reihe nach fest
Kalender | Seine Blätter werden Monat für Monat gewendet
Frist | Bis hierhin und keinen Tag später
Zeiger | Er wandert übers Zifferblatt
`
};
