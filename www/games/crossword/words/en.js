/* Crossword levels in English (#1590). The format is described at the top of
   www/games/crossword/index.html, and `node tools/crossword-check.js en` checks this file
   and draws every grid. Our own words and clues: no puzzle was copied from anywhere. */
(self.CROSSWORD_WORDS = self.CROSSWORD_WORDS || {}).en = {
  keys: ['qwertyuiop', 'asdfghjkl', 'zxcvbnm'],
  fold: { 'à': 'a', 'á': 'a', 'â': 'a', 'ä': 'a', 'ç': 'c', 'è': 'e', 'é': 'e', 'ê': 'e', 'ë': 'e', 'ì': 'i', 'í': 'i', 'î': 'i', 'ï': 'i', 'ñ': 'n', 'ò': 'o', 'ó': 'o', 'ô': 'o', 'ö': 'o', 'ù': 'u', 'ú': 'u', 'û': 'u', 'ü': 'u' },
  levels: `
## Fruit
apple | It keeps the doctor away, if you eat one a day
banana | Yellow fruit that comes in a bunch called a hand
grape | Small round fruit that becomes a raisin when dried
lemon | Sour yellow fruit squeezed over fish
cherry | Small red fruit with a long stem and a stone
pear | Fruit shaped like a light bulb

## Animals
lion | Big cat with a mane
tiger | Big cat with black stripes
rabbit | Long-eared hopper that loves carrots
horse | It neighs and wears shoes of iron
zebra | Striped animal of the African plains
camel | Desert animal that can go days without water

## At home
window | Glass in a wall that lets the light in
carpet | It covers the floor from wall to wall
table | Where plates are set for dinner
chair | Seat with four legs and a back
lamp | Switch it on to read at night
pillow | Soft thing under your head in bed

## The body
eye | You see with it
ear | You listen with it
tooth | Brush it twice a day
knee | Joint in the middle of the leg
finger | One of five on each hand
elbow | Joint in the middle of the arm

## Nature
mountain | A peak that climbers try to reach
ocean | The Pacific is the biggest one
forest | A great many trees growing together
river | Running water heading to the sea
cloud | White fluff floating across the sky
rain | Drops of water falling from the sky
snow | White flakes that make a winter landscape
star | It twinkles in the night sky

## Jobs
baker | Up before dawn to make the bread
teacher | Gives lessons in a classroom
doctor | Listens to your heart with a stethoscope
farmer | Grows wheat and keeps cows
pilot | Flies the plane
painter | Works with a brush and an easel
chef | Runs the kitchen of a restaurant
driver | Sits behind the steering wheel

## Food
bread | A loaf from the bakery
cheese | Made from milk; cheddar is one kind
rice | Grain served with curry
soup | Eaten hot with a spoon from a bowl
salad | Lettuce, tomato and cucumber in a bowl
yogurt | Thick, tangy food made from milk by good bacteria
cake | It gets candles on a birthday
honey | Sweet golden food made by bees

## Sports
football | Eleven players and one round ball
wrestling | Two athletes grapple on a mat
swimming | Sport in the pool
tennis | Racket sport with a fuzzy yellow ball
skiing | Gliding down snowy slopes on two long boards
running | A marathon is the longest race of this kind
chess | Board game of kings and queens
golf | A club, a small ball and eighteen holes

## Cities of the world
london | British capital city, on the river Thames
paris | City of the Eiffel Tower
tokyo | Capital of Japan
cairo | City near the pyramids of Giza
rome | Capital of Italy, home of the Colosseum
madrid | Capital of Spain
sydney | Australian city with a famous opera house
tehran | Capital of Iran

## Colours
red | Colour of a ripe tomato
blue | Colour of a clear sky
green | Colour of spring leaves
yellow | Colour of a sunflower
white | Colour of milk and snow
black | Colour of a night with no moon
purple | Colour of an aubergine
orange | Colour of a carrot

## Tools
hammer | Drives a nail into the wall
saw | Toothed blade for cutting wood
wrench | Turns a nut until it is tight
scissors | Two blades that cut paper
needle | Thread goes through its eye
ruler | Straight edge marked in centimetres
pliers | Two-handled tool for gripping
shovel | Digs a hole in the garden
ladder | Steps you can carry to reach the roof
key | It opens a lock

## Birds
pigeon | Bird of city squares that once carried letters
sparrow | Small brown bird of every backyard
peacock | Bird that fans out a colourful tail
eagle | Sharp-eyed hunter that soars high
owl | Wide-eyed bird that hunts at night
crow | Black bird that caws
stork | Long-legged bird that nests on chimneys
canary | Yellow songbird kept in a cage
parrot | Colourful bird that can copy words
duck | Bird that quacks on the pond

## Up in the sky
sun | The star that lights our day
moon | It goes from new to full in about two weeks
earth | Third planet from the sun, our home
mars | The red planet
galaxy | The Milky Way is one
astronaut | Travels to space in a pressure suit
rocket | Lifts a spacecraft off the launch pad
satellite | It circles the planet and sends back pictures
telescope | Big tube for watching distant stars
saturn | Planet with bright rings

## Music
guitar | Six strings and a sound hole
drum | Hit it with sticks to keep the beat
flute | Wind instrument held sideways
violin | Strings and a bow, tucked under the chin
piano | Black and white keys
trumpet | Brass instrument with three valves
harp | Big triangle of strings plucked by hand
cello | Large string instrument played sitting down
song | A tune with words to sing
choir | A group of singers

## In the kitchen
pot | Cooking pan with a lid
plate | Dinner is served on it
spoon | You eat soup with it
fork | It has prongs for spearing food
glass | You drink water from it
kettle | It whistles when the water boils
fridge | Keeps the milk cold
oven | Where the cake is baked
teapot | Pour from its spout into cups
ladle | Big spoon for serving soup

## The calendar
spring | Season when flowers bloom
summer | Season of long hot days
autumn | Season of falling leaves
winter | Season of snow and short days
week | Seven days in a row
january | First month of the year
december | Last month of the year
monday | First working day of the week
holiday | A day off school or work
birthday | Your own day each year, with cake
`,
  // the hard set (#1981): rarer words and less direct clues, no answer from the set above
  hard: `
## Orchard rarities
quince | Hard golden fruit that turns into a pink jelly
lychee | Its bumpy rind hides pearly flesh around a glossy seed
apricot | Velvety cousin of the peach, often sold dried
persimmon | Autumn globe that puckers the mouth when unripe
mulberry | Its leaves feed silkworms
guava | Tropical fruit, often pink inside, full of small hard seeds

## Wild neighbours
otter | River acrobat that floats on its back
badger | Striped-faced digger that lives in a sett
walrus | Whiskered bulk of the Arctic with two long tusks
lynx | Wild cat with tufted ears and a stubby tail
gazelle | Slender leaper of the savannah
hedgehog | Rolls into a prickly ball when worried

## Nooks and fittings
banister | Rail your hand follows on the way downstairs
attic | Storage space tucked under the rafters
hearth | Stone floor in front of the fire
pantry | Small room lined with shelves of provisions
skylight | Pane set into the ceiling
doormat | Where muddy boots are wiped

## Head to toe
knuckle | Bony bump that shows when you make a fist
shin | Front of the leg that finds the coffee table
navel | Souvenir in the middle of the tummy
wrist | Where a watch is worn
eyelash | One flutter of a tiny fringe
spine | Stack of vertebrae, or the back of a book

## Lie of the land
glacier | Frozen river that creeps downhill
estuary | Tidal mouth where fresh water meets salt
ravine | Narrow, steep-sided cut in the hills
lagoon | Calm shallow water sheltered by a reef
meadow | Grassland left to grow for hay
plateau | High ground as flat as a tabletop
delta | Fan of silt where a great waterway splits
dune | Hill that the wind keeps moving

## Skilled hands
cobbler | Gives worn soles a second life
mason | Shapes and lays stone
glazier | Fits new panes into frames
florist | Arranges bouquets for a living
potter | Throws clay on a spinning wheel
tailor | Measures you before cutting the cloth
curator | Decides what hangs in a museum
plumber | Called out when a pipe bursts

## From the pantry
ginger | Knobbly root with a warm bite
walnut | Its kernel looks like a tiny brain
lentil | Small flat pulse simmered into dal
vinegar | Sharp liquid that keeps cucumbers crunchy
dumpling | Little parcel of dough, steamed or boiled
saffron | Costly red threads picked from a crocus
almond | Oval nut at the heart of marzipan
parsley | Frilly green sprig beside the plate

## Fair play
fencing | Duel of foils in white jackets and masks
rowing | Race in which the crew faces backwards
curling | Sweepers polish the ice ahead of a sliding stone
hurdles | Sprint interrupted by barriers
referee | Carries the whistle and the cards
kayak | Slim boat driven by a double-bladed paddle
squash | Rallies off the walls of an enclosed court
relay | Race where a baton changes hands

## Postcards home
lisbon | Yellow trams climb its seven hills beside the Tagus
oslo | Nordic capital at the head of a fjord
nairobi | Capital where giraffes graze within sight of towers
lima | Coastal capital of Peru
venice | Its streets are canals and its taxis are boats
kyoto | Old Japanese capital of wooden lanes and gardens
prague | City of a hundred spires and the Charles Bridge
havana | Its sea wall, the Malecón, faces the Florida Straits

## Finer shades
crimson | Deep red with a hint of blue
indigo | Dye that first made jeans what they are
ivory | Creamy off-white of old piano keys
amber | Fossil resin, or the middle traffic light
turquoise | Greenish-blue gemstone that lends its name to the sea
lilac | Pale purple of a fragrant spring bush
ochre | Earthy yellow used by cave artists
teal | Small duck that shares its name with a blue-green

## In the workshop
chisel | Bevelled edge that pares wood from a joint
mallet | Wooden-headed striker
trowel | Flat blade for spreading mortar
anvil | Iron block that rings under the smith
pulley | Grooved wheel that makes lifting easier
clamp | Holds two boards while the glue sets
rivet | Metal pin flattened to join plates for good
sandpaper | Gritty sheet that smooths a rough edge
funnel | Wide mouth, narrow neck, no spills
hinge | What a door swings on

## Wings and beaks
heron | Patient grey wader that stabs at fish
puffin | Cliff-nester with a bright striped bill
magpie | Black-and-white collector of chattering fame
kestrel | Small falcon that hovers over roadside grass
swallow | Fork-tailed traveller that heralds warm days
pelican | Fisher with a pouch under its bill
cormorant | Dark diver that holds its wings out to dry
wren | Tiny brown singer with a cocked tail
toucan | Rainforest bird with an outsized beak
lark | Sings high above the fields at daybreak

## Night watch
comet | Icy wanderer trailing a glowing tail
meteor | Streak often called a shooting star
nebula | Vast cloud of gas where stars are born
eclipse | When one body steps into another’s shadow
orbit | Looping path held by gravity
crater | Bowl left behind by an impact
jupiter | Giant with a great red spot
venus | Brilliant planet of dawn and dusk
equinox | Date when day and night are nearly equal
zenith | Point of the sky straight overhead

## Concert hall
oboe | Double reed that gives the orchestra its tuning A
cymbal | Brass disc that crashes at the climax
banjo | Round-bodied twanger of bluegrass
tempo | Speed set by a metronome
chorus | Part everyone joins in after each verse
octave | Span from one do to the next
encore | Extra piece earned by long applause
lullaby | Soft melody to send a baby to sleep
bassoon | Tall woodwind with a deep, woody voice
rhythm | Pattern your foot taps along to

## Cook’s drawer
colander | Bowl full of holes for draining pasta
whisk | Wire loops that whip air into eggs
grater | Turns a block of cheddar into shreds
skillet | Heavy frying pan, often cast iron
apron | Tied on to guard your clothes
saucer | Little dish that catches the drips from a cup
sieve | Fine mesh for sifting flour
tongs | Hinged arms for turning hot food
pestle | Blunt partner of a mortar
napkin | Folded square resting on your lap

## Marking time
fortnight | Two weeks in a single word
century | A hundred years
decade | Ten trips round the sun
dusk | Last glimmer before night
solstice | Longest or shortest day of the year
almanac | Yearly book of tides and moon phases
sundial | Tells the hour with a shadow
hourglass | Sand slips through its narrow waist
midnight | When one date gives way to the next
february | Month that gains a day now and then
`
};
