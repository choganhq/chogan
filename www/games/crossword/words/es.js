/* Crossword levels in Spanish (#1590). The format is described at the top of
   www/games/crossword/index.html, and `node tools/crossword-check.js es` checks this file
   and draws every grid. Our own words and clues: no puzzle was copied from anywhere.
   As in Spanish crosswords, Ñ is a letter of its own and accents are not written. */
(self.CROSSWORD_WORDS = self.CROSSWORD_WORDS || {}).es = {
  keys: ['qwertyuiop', 'asdfghjklñ', 'zxcvbnm'],
  fold: { 'à': 'a', 'á': 'a', 'â': 'a', 'ä': 'a', 'ç': 'c', 'è': 'e', 'é': 'e', 'ê': 'e', 'ë': 'e', 'ì': 'i', 'í': 'i', 'î': 'i', 'ï': 'i', 'ò': 'o', 'ó': 'o', 'ô': 'o', 'ö': 'o', 'ù': 'u', 'ú': 'u', 'û': 'u', 'ü': 'u' },
  levels: `
## Frutas
manzana | Con ella se hace la sidra
plátano | Fruta amarilla y curva que crece en racimos
uva | Al secarse se convierte en pasa
limón | Cítrico amarillo y muy ácido
cereza | Fruta roja y pequeña, con hueso y rabo largo
pera | Fruta con forma de bombilla

## Animales
león | Gran felino con melena
tigre | Gran felino rayado
conejo | Orejudo que roe zanahorias
caballo | Relincha y lleva herraduras
cebra | Animal africano de rayas blancas y negras
camello | Animal del desierto con dos jorobas

## En casa
ventana | Hueco con cristal por donde entra la luz
alfombra | Cubre el suelo y se pisa
mesa | Sobre ella se pone el mantel
silla | Asiento con respaldo para una persona
lámpara | Se enciende para leer de noche
almohada | Allí apoyas la cabeza al dormir

## El cuerpo
ojo | Sirve para ver
oreja | En ella se cuelga el pendiente
diente | Se cepilla después de comer
rodilla | Articulación en medio de la pierna
dedo | Cada mano tiene cinco
codo | Articulación en medio del brazo

## La naturaleza
montaña | Los alpinistas suben hasta su cima
océano | El Pacífico es el más grande
bosque | Muchos árboles juntos
río | Corriente de agua que desemboca en el mar o en un lago
nube | Masa blanca o gris que flota en el cielo
lluvia | Agua que cae en gotas desde el cielo
nieve | Cae en copos blancos
estrella | Brilla en el cielo nocturno

## Oficios
panadero | Madruga para tener listas las barras y los bollos
maestro | Enseña en la escuela
médico | Te ausculta con el estetoscopio
granjero | Cuida vacas y gallinas
piloto | Maneja los mandos del avión
pintor | Trabaja con pincel y caballete
cocinero | Prepara los platos en un restaurante
conductor | Va sentado al volante

## La comida
pan | Se vende en barras y hogazas
queso | Se hace con leche; el manchego es famoso
arroz | Es la base de la paella
sopa | Caldo caliente que se toma con cuchara
ensalada | Lechuga y tomate aliñados
yogur | Leche fermentada que se vende en vasitos
tarta | En ella se ponen las velas del cumpleaños
miel | Dulce que fabrican las abejas

## Deportes
fútbol | Once jugadores por equipo y un balón que se chuta
lucha | Combate cuerpo a cuerpo sobre un tapiz
natación | Deporte de piscina
tenis | Se juega con raqueta y pelota amarilla
esquí | Deslizarse por la nieve con dos tablas
atletismo | Reúne carreras, saltos y lanzamientos
ajedrez | Juego de tablero con rey y dama
golf | Palos, una bolita y dieciocho hoyos

## Ciudades
Londres | Capital a orillas del Támesis
París | Ciudad de la torre Eiffel
Tokio | Capital de Japón
Lima | Capital del Perú
Roma | Capital de Italia, con su Coliseo
Madrid | Capital de España
Bogotá | Capital de Colombia
Sevilla | Ciudad andaluza de la Giralda

## Colores
rojo | Color del tomate maduro
azul | Color del cielo despejado
verde | Color de la hierba
amarillo | Color del girasol
blanco | Color de la leche
negro | Color de una noche sin luna
morado | Color de la berenjena
naranja | Color de la zanahoria

## Herramientas
martillo | Sirve para meter clavos a golpes
sierra | Hoja dentada para cortar madera
llave | Abre una cerradura
tijeras | Dos hojas que cortan papel
aguja | El hilo pasa por su ojo
regla | Sirve para trazar líneas rectas y medir
alicates | Con sus dos brazos se sujeta y se dobla alambre
pala | Con ella se recoge tierra o arena
escalera | Por sus peldaños se sube
taladro | Hace agujeros en la pared

## Aves
paloma | Ave de las plazas que antes llevaba mensajes
gorrión | Pequeño pájaro pardo que anda a saltitos
pavo | Ave de corral que se sirve en muchas cenas de Navidad
águila | Rapaz de vista aguda que planea muy alto
búho | Rapaz nocturna de grandes ojos y penachos
cuervo | Pájaro negro que grazna
cigüeña | Ave zancuda que anida en los campanarios
canario | Pajarito amarillo que canta en su jaula
loro | Ave de colores que repite palabras
pato | Nada en el estanque y hace cuac

## En el cielo
sol | La estrella que nos da luz de día
luna | Cambia de fase a lo largo del mes
tierra | El planeta en que vivimos
marte | El planeta rojo
galaxia | La Vía Láctea es una
astronauta | Viaja al espacio con traje presurizado
cohete | Despega desde una rampa de lanzamiento
satélite | Aparato en órbita que transmite señales
telescopio | Tubo para observar astros lejanos
saturno | Planeta famoso por sus anillos

## Música
guitarra | Tiene seis cuerdas que se rasguean
tambor | Se toca golpeándolo con baquetas
flauta | Instrumento de viento con agujeros
violín | Se toca con arco, apoyado bajo la barbilla
piano | Tiene teclas blancas y negras
trompeta | Instrumento de metal con tres pistones
arpa | Gran marco triangular con cuerdas que se pulsan
violonchelo | Instrumento de arco grande que se toca sentado
canción | Música con letra para cantar
coro | Grupo que canta a varias voces

## La cocina
olla | Recipiente hondo con tapa para guisar
plato | En él se sirve la comida
cuchara | Con ella se toma la sopa
tenedor | Cubierto con púas para pinchar
vaso | En él se bebe agua
sartén | En ella se fríen los huevos
nevera | Mantiene fría la leche
horno | Allí se cuece el bizcocho
tetera | Por su pitorro se sirve la infusión
cazo | Recipiente pequeño con mango para calentar leche

## El calendario
primavera | Estación en que brotan las flores
verano | Estación del calor y las playas
otoño | Estación en que caen las hojas
invierno | La estación más fría
semana | Siete días seguidos
enero | Primer mes del año
diciembre | Último mes del año
lunes | Día que sigue al domingo
vacaciones | Días de descanso sin clase ni trabajo
cumpleaños | Día en que soplas velas y te felicitan
`,
  // the hard set (#1981): rarer words and less direct clues, no answer from the set above
  hard: `
## Huerta menos vista
membrillo | Dorado y áspero, acaba convertido en dulce para el queso
granada | Guarda cientos de rubíes bajo su corteza
níspero | Pequeño, anaranjado y con huesos brillantes
alcachofa | Se deshoja hasta llegar al corazón
puerro | Pariente alargado de la cebolla, base de la vichyssoise
higo | Se abre en otoño y deja ver su pulpa granulosa

## Fauna del monte
nutria | Nadadora juguetona de los ríos limpios
tejón | Excavador nocturno con antifaz a rayas
jabalí | Pariente salvaje del cerdo, con colmillos
lince | Felino de orejas con pinceles
erizo | Se hace una bola de púas si lo molestan
ardilla | Entierra bellotas y a veces las olvida

## Rincones de la casa
zaguán | Pieza de entrada, justo tras el portón
desván | Guarda baúles bajo las vigas del tejado
alféizar | Repisa donde descansan las macetas, por fuera del cristal
rellano | Respiro entre dos tramos de peldaños
despensa | Cuartito donde esperan las conservas
chimenea | Por ella se escapa el humo

## De pies a cabeza
nudillo | Con él se llama suavemente a la puerta
tobillo | Se tuerce con un mal paso
ombligo | Recuerdo redondo del cordón
pestaña | Flequillo diminuto que protege la mirada
muñeca | Allí se abrocha el reloj
pulgar | El gordo de la mano

## Formas del paisaje
acantilado | Pared rocosa que cae a pico sobre las olas
meseta | Llanura que vive en las alturas
barranco | Tajo hondo que abren las aguas en el terreno
glaciar | Lengua de hielo que avanza muy despacio
marisma | Terreno bajo que la marea encharca
duna | Colina que el viento muda de sitio
cascada | El agua da un salto y ruge
istmo | Cintura de tierra que une dos grandes porciones

## Oficios de siempre
alfarero | Da forma al barro sobre el torno
herrero | Golpea metal al rojo sobre el yunque
cestero | Trenza mimbre hasta lograr canastos
sastre | Toma medidas antes de cortar el paño
relojero | Arregla engranajes diminutos con una lupa al ojo
pastor | Guía el rebaño con su perro
apicultor | Recoge panales protegido con velo
ebanista | Artesano de maderas finas y muebles delicados

## En la despensa
lenteja | Legumbre menuda con forma de lupa
garbanzo | Protagonista del cocido y del hummus
azafrán | Hebras rojas que valen casi como el oro
canela | Corteza enrollada que perfuma el arroz con leche
vinagre | Da su toque ácido al aliño
almendra | Ingrediente principal del mazapán
harina | Polvo blanco que sale del molino
comino | Semilla aromática muy presente en adobos

## Vida marina
medusa | Paraguas transparente que escuece
pulpo | Tiene tres corazones y ocho brazos
tortuga | Vuelve a la playa donde nació para desovar
ballena | Gigante que respira por un soplador
almeja | Molusco que se esconde en la arena
cangrejo | Camina de lado con dos pinzas
coral | Sus esqueletos levantan arrecifes
foca | Torpe en la playa, ágil bajo el agua

## Cielo cambiante
granizo | Bolitas de hielo que repiquetean en los cristales
escarcha | Manto blanco de las madrugadas heladas
rocío | Perlas sobre la hierba al amanecer
llovizna | Agua tan fina que casi no moja
relámpago | Destello que anuncia el trueno
ventisca | Nieve que azota con fuerza en la montaña
niebla | Nube que baja a ras de suelo
bochorno | Calor pegajoso y sin una brisa

## El costurero
dedal | Capuchón que protege de los pinchazos
ovillo | Bola de lana con la que juega el gato
bobina | Carrete pequeño dentro de la máquina de coser
dobladillo | Borde vuelto y cosido del pantalón
ojal | Ranura por donde asoma el botón
encaje | Tejido calado y delicado de bolillos
terciopelo | Tela suave de pelo corto y denso
lino | Fibra vegetal que se arruga con facilidad
remiendo | Parche que alarga la vida de una prenda
cremallera | Dientes que se abrazan al subir un tirador

## En el taller
yunque | Bloque macizo que aguanta los golpes de la forja
tenazas | Sacan clavos o agarran piezas calientes
berbiquí | Manivela antigua para perforar a mano
formón | Hoja plana y afilada para labrar la madera
lija | Papel áspero que deja todo suave
tornillo | Avanza dando vueltas
tuerca | Pareja hexagonal que se enrosca
cepillo | Arranca virutas o quita el polvo
mazo | Cabezota de madera para golpear sin marcar
nivel | Su burbuja dice si algo está derecho

## Bichos diminutos
luciérnaga | Lleva un farolillo en el abdomen
mosca | Se frota las patas y zumba junto a la fruta
mariquita | Roja con lunares negros
saltamontes | Brinca entre las hierbas con largas patas
grillo | Serenata de las noches de verano
hormiga | Acarrea migas mucho mayores que ella
caracol | Viaja despacio con la casa a cuestas
lombriz | Airea la tierra del jardín sin que la vean
oruga | Infancia glotona de una mariposa
avispa | Cintura estrecha y aguijón

## Arboleda
encina | Árbol de la dehesa que da bellotas
abedul | Destaca por su corteza blanca
ciprés | Silueta verde, alta y afilada como una lanza
sauce | Deja caer sus ramas hasta el agua
olivo | De tronco retorcido, puede vivir siglos
castaño | Su fruto llega envuelto en un erizo
nogal | Da un fruto de cáscara arrugada y madera apreciada
abeto | Conífera que suele adornarse en diciembre
chopo | Árbol esbelto que bordea las riberas
almendro | Se viste de flores cuando aún hace frío

## Ruta y equipaje
mapa | Se despliega y casi nunca se vuelve a doblar bien
mochila | Bulto que viaja a la espalda
cantimplora | Lleva el agua del excursionista
sendero | Camino estrecho entre matorrales
posada | Antiguo alojamiento de viajeros
andén | Allí se espera a que llegue el tren
pasaporte | Libreta que se sella en las fronteras
maleta | Se hace la víspera y siempre falta sitio
travesía | Viaje largo cruzando mar o montañas
linterna | Abre un círculo de luz en la oscuridad

## Manera de ser
tacaño | Le duele soltar cada moneda
terco | Nunca da su brazo a torcer
ingenuo | Se cree cualquier cuento
altruista | Se desvive por los demás sin esperar nada
taciturno | De pocas palabras y gesto apagado
jovial | Contagia alegría allí donde va
prudente | Mira dos veces antes de cruzar
holgazán | Deja para mañana hasta levantarse
audaz | Se lanza donde otros dudan
sensato | Tiene los pies en la tierra

## Sobre el escritorio
cuaderno | Hojas cosidas o en espiral para anotar
goma | Se frota para que desaparezca lo escrito a lápiz
pegamento | Junta lo que se ha roto o recortado
carpeta | Guarda folios entre dos tapas
compás | Dibuja círculos perfectos
sacapuntas | Devuelve el filo al lápiz
tintero | Frasco donde mojaba la pluma
archivador | Mueble o tomo para ordenar documentos
rotulador | Traza letras gruesas y de color vivo
borrador | Versión previa de un texto
`
};
