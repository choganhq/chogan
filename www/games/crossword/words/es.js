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
panadero | Madruga para hornear el pan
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
tetera | Por su pitorro se sirve el té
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
`
};
