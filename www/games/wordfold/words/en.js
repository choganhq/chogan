/* Word Fold puzzles and word list in English (#2080).

   HOW TO ADD A LANGUAGE
   1. Write www/games/wordfold/words/<lang>.js in the shape below (<lang> is a code from
      LOCALES in www/lib/chogan.js).
   2. Add '<lang>' to the HAVE list in www/games/wordfold/index.html.
   3. Add "games/wordfold/words/<lang>.js" to the "files" of wordfold in www/games.json, so
      the page works offline.
   4. Run `node tools/wordfold-check.js <lang>` until it says ok (`--show` prints how each
      level is solved).
   Nothing else: tests, the settings and the fallback to English follow the HAVE list.

   THE FILE
   fold    optional: which letters share a tile, for example { 'é': 'e', 'ß': 'ss' }. A letter
           that is not named here keeps its own tile (ñ, ç, ä). Case, spaces, hyphens,
           apostrophes and Arabic vowel marks are dropped by the game itself.
   levels  three parts, "## easy", "## medium" and "## hard", at least 8 levels each (this file
           has 12). One level per line, four fields between "|":
             starting words | answer | pose and prop | sentence with ___ where the answer goes
           Easy has 3 starting words, medium 3, hard 4. A word is folded away when its
           letters (3 or more) stand side by side, the gap closes, and the answer must be what
           is left. In a good level the easy one hides a whole starting word between the two
           halves, and the others need words that appear only once a fold has closed.
           The answer may not be a starting word, nor stand whole in the first row.
           Write the answer as the sentence needs it, accents and capitals included; the tiles
           fold them.
           The hedgehog says or thinks the sentence: short, kind and funny, under 90
           characters, never translated word for word and never taken from anywhere.
             poses: happy sleepy surprised grumpy proud worried
             props: none cake umbrella phone book clock snow sofa gift cup plant ladder boat
                    balloon socks pan moon letter broom tent fridge mirror door trophy
   demo    the tutorial's example in three pieces: folding the middle one must join the outer
           two into a word, e.g. "mo cup on" -> moon. Up to 8 letters.
   words   every word that can be folded, with spaces or line breaks between: common words of
           3 letters or more, plurals and everyday verb forms too, 2000 or more. The starting
           words must be in it. Write the list yourself; do not copy a dictionary file. */
(self.WORDFOLD_WORDS = self.WORDFOLD_WORDS || {}).en = {
  demo: 'mo cup on',
  levels: `
## easy
also cup warm | alarm | sleepy clock | I did not sleep in. My ___ clock was being polite.
spin tea order | spider | proud broom | The ___ can stay. It has already hung up curtains.
show bus axes | shoes | surprised none | The shop sold me two ___. I have four feet.
salt egg head | salad | happy cake | I ordered the ___. The cake must have ordered itself.
sofa jam decks | socks | worried socks | One of my ___ has left to see the world.
total pig last | toast | proud pan | The ___ is not burnt. It is wearing its evening coat.
fear map three | free | happy none | Hugs are ___. Bring your own plasters.
carve sun trots | carrots | grumpy snow | The snowman lost his nose. I had ___ for lunch.
nose cat wise | noise | surprised cup | That ___ was my tummy reading the menu out loud.
page get trade | parade | proud balloon | It is not a traffic jam. It is a very slow ___.
shop opt tower | shower | happy phone | I sing in the ___. The soap always leaves early.
twig bus sent | tent | worried tent | The ___ came with instructions. The wind took them first.

## medium
what asks tickle | whale | worried boat | The ___ wants to know who splashed first.
friend shop edge | fridge | sleepy fridge | I only opened the ___ to say good night.
glad olive doves | gloves | proud plant | I knitted ___ for the cactus. Now it wants a hat.
party pear trot | parrot | grumpy none | The ___ repeats everything except the apology.
snow hens here | snore | sleepy moon | I do not ___. That was a small bear passing through.
pure turns paddle | puddle | happy umbrella | It is only a ___ until you lose a boot.
robe chop root | robot | sleepy broom | My ___ swept half the floor, then asked for a holiday.
laid easy enter | later | sleepy sofa | I will tidy up ___. The mess and I have made friends.
quit hats ticket | quiet | worried cake | It is far too ___ in there. That is how cakes disappear.
south rows lamp | soup | surprised letter | The ___ was hot. My tongue has written a complaint.
lose edge nest | lost | grumpy ladder | I am not ___. The map and I just disagree.
miles shop error | mirror | surprised mirror | The ___ and I had a staring contest. I blinked second.

## hard
pilot here elbow slow | pillow | sleepy moon | My ___ and I have a meeting at ten. And at eleven.
clap pears pasta bean | clean | worried door | My room is ___. Please do not open the wardrobe.
mistake near them using | missing | proud cup | One biscuit is ___. I feel it is safe with me.
time long also dared | tired | sleepy none | I was so ___ that I let the stairs go first.
star angel flea firs | stairs | grumpy umbrella | I took the ___. The lift took my umbrella.
soap pears hero berry | sorry | worried gift | I said ___ to the vase. It went to pieces.
this inks unit chef | thief | grumpy cake | The cake ___ left crumbs. Oddly, they match my pyjamas.
nest arts into over | never | proud trophy | I ___ lose at hide and seek. They simply go home.
spin chest hero bikes | spikes | surprised balloon | Blowing up the balloon was easy. Then it met my ___.
chest arts pasta geese | cheese | surprised socks | I followed the smell of ___ and found my own socks.
pick nights hops panic | picnic | happy letter | The ants sent a thank-you card for the ___.
earth inks once really | early | proud gift | I arrived ___. The party was still a shopping list.
`,
  words: `
able about above abroad absent accept ace ache aches acid acorn acre across act acted acting action active
actor acts actual acute adapt add added adding adds adept admit ado adopt adore adorn adult adventure advice
afraid after afternoon again against age aged agent agile aging aglow ago agree ahead aid aide ail aim aimed
aiming aims air aisle ajar akin alarm alarms album albums ale alert alerting alerts alien align alike alive
all allot allow alloy almond almost aloft alone along aloof aloud already also altar alter altering although
alto always amber amen amend amid amiss among ample and angel anger angle angry animal animals ankle annex
annoy answer answers ant ante antic ants anvil any anyone anything apart ape apes apology appear apple apples
apron aprons apt aptly arc arch arctic are area arena argue aria arid arise ark arm armor arms army aroma
arose array arrive arrow art arts artsy ascot ash ashen aside ask asked asking asks asleep asp aspen asset
aster astronaut ate atlas atom atone atoners attic audio audit aunt author auto autumn avail avert avid avoid
await awake award aware awash away awe awful awkward axe axes axis axle aye baby back backpack bacon bad bade
badge badly bag bagel baggage bags bail bait bake baked baker bakers bakery bakes baking bald bale ball
balloon balloons balls balm balmy ban banal banana bananas band bandage bands bane bang banjo bank banks bar
barber bare bargain barge bark barked barking barks barn barns baron barrel basal base bash basic basil basin
basis bask basket baskets bass baste bat batch bath bathe baths baton bats battery bay bays beach beaches bead
beads beady beak beam bean beans bear beard beards bears beast beat beautiful beaver because bed bedroom beds
bee beef been beer bees before beg began begged begging begin begs begun behind beige being belie believe bell
bells belly below belt belts bench bend bending bends beneath bent beret berries berry berth beset beside best
bet bets better betting between beyond bib bible bibs bicep bid bide bidet big bigot bike bikes bile bilge
bill billet bin bind bins birch bird birds birth birthday biscuit bison bit bite bites biting bitten bitter
black blade blame bland blank blanket blankets blare blast blaze bleak bleat bled bleed blend blender bless
blew blimp blind blink bliss blitz bloat block bloke blond blood bloom blossom blot blow blowing blown blows
blue bluebird blues bluff blunt blur blurb blurt blush boa boar board boards boast boat boats bob bodies body
bog bogus boil boiled boiling boils bold bolt bolts bond bone bones bonus boo book books boom boon boost boot
booth boots booty bore boring born borne borrow borrowed borrowing borrows boss bosses bossy botch both bottle
bottles bottom bough bought bounce bounced bounces bouncing bound bout bouts bow bowed bower bowing bowl bowls
bows bowtie box boxer boxes boy boys brace brad brag bragged bragging brags braid brain brains brake bran
branch branches brand brash brass brat brave bravo brawl brawn bread break breakfast breaking breaks breath
breathe breathed breathes breathing bred breed breeze brew brewed brewing brews briar bribe brick bricks bride
brides bridge bridges brief bright brilliant brim brine bring bringing brings brink briny brisk broad broccoli
broil broke bronze brood brook broom brooms broth brother brothers brought brow brown brush brushed brushes
brushing brute bubble buck bucket buckets bud buddy budge budget buds buffet bug buggy bugle bugs build
building buildings builds built bulb bulge bulk bulky bull bully bump bumped bumping bumps bun bunch bunk
bunny buns buoy burger burly burn burned burning burns burnt burp burst bury bus buses bush bushes bushy busk
bust busy but butcher butt butter butterfly button buttons buy buyer buying buys buzz bye cab cabin cabins
cable cables cabs cacao cache cactus cactuses cad caddy cadet cafe cage cages cagey cairn cake cakes calendar
calf call called calling calls calm calves cam came camel camels cameo camera camp camped camping camps can
canal canary candle candles candy cane canny canoe canon cans canyon cap cape caper caps captain car carat
card cards care cared careful careless cares cargo caring carol carp carpet carried carries carrot carrots
carry carrying cars cart cartons cartoon carts carve carved carves carving case cash cask cast caste castle
cat catch catches catching cater cats catty caught caulk cause cave caves cavil caw cease cedar ceiling celery
cell cello cent center cereal certain chafe chaff chain chains chair chairs chalk champ champion chance change
chant chaos chap chapter chapters char chard charm chart chase chased chases chasing chasm chat chats chatted
chatting cheap cheat cheaters check cheek cheeks cheer cheese chef chefs cherry chess chest chests chew chewed
chewing chews chi chick chicken chicks chide chief child children chili chill chilly chime chimney chin china
chip chirp chive chocolate choice choir choke chop chopped chopping chops chord chore chose chuck chum chump
chunk church churches churn chute cider cigar cinch circa circle circus cite city civic civil clad claim clam
clamp clams clan clang clank clap clapped clapping claps clash clasp class claw claws clay clean cleaned
cleaning cleans clear cleat cleft clerk clever click cliff climb climbed climbing climbs cling clink clip
clips cloak clock clocks clod clog clone close closed closes closing clot cloth cloud clouds clout clove clown
clowns club clubs cluck clue clues clump clumsy clung coach coaches coal coals coast coat coats coax cob cobra
cobs cocoa coconut cod code cods coffee cog coil coin coins cola cold collar colon color colt comb combed
combing combs come comet comic comma con concert conch condo cone coo cook cooked cookie cookies cooking cooks
cool coop cop cope copied copies copy copying coral cord cords core corer cork corks corn corner corny correct
cost cosy cot cots cotton couch couches cough coughed coughing coughs could count counted counting country
counts coupe courage court cousin cousins cove cover covered covering covers covet cow cower cowl cows coy
coyly cozy crab crabs crack cracked cracker crackers cracking cracks craft cram cramp crane cranes crank
cranky crash crashed crashes crashing crass crate crave crawl crawled crawling crawls crayon crayons craze
crazy creak cream creams creation credo creed creek creep crept crest crew crews crib cribs cried crier cries
crime crimp crisp croak crock crone crook croon crop crops cross crossed crosses crossing crow crowd crown
crowns crows crude cruel crumb crunchy crush crust cry crying crypt crystal cub cube cubic cubs cucumber cue
cuff cull cult cumin cup cupboard cupcake cups cur curb curd cure curio curious curl curls curly curry curse
curtain curtains curve curvy cushion cushions customer cut cute cuts cutting cycle cynic dab dad daddy dads
daily dairy daisy dale dally dam dame damp dams dance danced dancers dances dancing dandy danger dare dared
dares daring dark darn dart darts dash dashed dashes dashing data date dated dates datum daughter daunt dawn
dawns day days dazed dead deaf deal dealing deals dealt dean deans dear dears death debar debit debt debug
debut decade decal decay december decide decided decides deciding deck decks decor decoy decry deed deeds deem
deems deep deer deft deity delay deli delicious dell delta delve demo demon demur den dens dense dent dentist
dentists deny depot depth derby desert desk desks dessert detail deter detox detrains deuce devil dew dial
diamond diary dice diced did die died dies diet diets dig digging digit digs dim dime dimly din dine diner
ding dingo dingy dinner dinosaur dint diode dip dipped dipping dips dire dirge dirt dirty disc disco dish
dishes disk ditch ditty dive dived diver dives diving divot divvy dizzy dock doctor doctors dodge dodgy doe
does dog dogma dogs doing doll dollar dolls dolly dolphin dome domed don done donkey donkeys donor donut doom
door doormat doors doped dopey dose dot dote dots double doubt dough dour dove doves dowdy dowel down downs
downy dowry doze dozed dozen drab draft drag dragon dragons drags drain drains drake drama drank drape drapery
draw drawer drawers drawing drawl drawn draws dread dream dreamed dreaming dreams dreary dregs dress dressed
dresses dressing drew dried drier dries drift drill drink drinking drinks drip dripped dripping drips drive
driver drivers drives driving droll drone drool droop drop dropped dropping drops dross drove drown drum drums
drunk dry dryer dryers drying dryly dual duals dub duck ducks duct dud dude due duel dues duet dug duke dull
duly dumb dummy dump dumps dumpy dunce dune dunes dunk duo dusk dusky dust dusted dusting dusts dusty duty
duvet dwarf dwell dwelt dye dying each eager eagle eagles ear earl early earn earnest ears earth ease easel
east eastern easy eat eaten eater eating eats eaves ebb ebony echo edge edged edges edict edify edit eel eerie
egg eggs ego egret eight either eject eke elate elbow elbows elder elect electric elegy elephant elf elfin
elite elk elm elope else elude elves email ember emcee emery emit emits empty emu enact end ended ending endow
ends enemy energy engine engines enjoy enlarge ennui enough ensue enter entered entering enters entry envelope
envoy envy eon epic epoch epoxy equal equip era erase erect erode error erupt essay ether ethic evade eve even
evening event ever every evict evil evoke ewe exact exalt exam excel excuse exert exile exist exit expel
expert extol extra exult eye eyes fab fable fabric face faced faces facet fact facts fad fade faded fades
fading fail fails fain faint fair fairy faith fake faked fall falling falls false fame famed family famous fan
fancy fang fangs fans far farce fare fared farm farmer farmers farms fashion fast fasts fat fatal fate fated
fates father fathers fatty fault fauna favor favorite fawn fawns fax fear feast feat feather feathers feats
fed fee feed feeding feeds feel feeling feels fees feet feign feint fell fella felon felt fen fence fences
fend feral fern ferns ferry fetch fetched fetches fetching fetid feud fever few fewer fib fiber ficus field
fiend fiery fifth fifty fig fight fighting fights figs filch file filed filer files filet fill filled filling
fills filly film films filmy filth fin final find finding finds fine fined finer fines finger fingers finish
finny fins fir fire fired fires firm firms firs first fish fishy fist fists fit fitly five fiver fix fixed
fixer fixes fixing fizzy fjord flack flag flags flail flair flak flake flaky flame flames flan flank flap
flapped flapping flaps flare flash flashes flask flat flats flavor flaw flaws flax flea fleas fleck fled flee
flees fleet flesh flew flex flick flier flies flight fling flint flip flipped flipping flips flirt flit float
floated floating floats flock floes flog flood floor floors flop flops flora floss flour flout flow flowed
flower flowers flowing flown flows flu fluff fluffy fluid fluke flume flung flunk flush flute flutes fly flyer
flying foal foals foam foams foamy focal focus foe fog foggy foil foils fold folded folding folds folio folk
folks follow followed following follows folly fond font fonts food foods fool fools foot football for foray
force ford fore forest forever forge forget forgets forgetting forgive forgo forgot fork forks form forms fort
forte forth forts forty forum fossil fought foul fouls found fount four fours fowl fowls fox foxes foyer
fragile frail frame franc frank fraud freak free freed freer freeze freezer freezers freezes freezing fresh
fret friar fridge fridges fried friend friends frier fries frill frisk frock frog frogs from frond front frost
froth frown froze frozen fruit fruits fry fryer frying fudge fuel fuels fugue full fully fume fumed fumes fun
fund funds fungi funks funky funny fur furor furry fuse fused fuses fuss fussy fuzzy gab gag gain gait gal
gala galaxy gale gall gallery game games gang gap gape garage garb garbage garden gardens garlic gas gasp gate
gates gave gaze gear geese gel gem gems gene general genes genius gentle germ get gets getting ghost ghosts
giant giants gift gifts gig gill gilt ginger giraffe girl girls gist give given gives giving glacier glad
glass glasses glee glen glib glitter globe glory glove gloves glow glowed glowing glows glue glued glues
gluing glum gnat gnaw gnu goad goal goals goat goats gob god goes going gold golf gone gong goo good goose
gore gorilla gory gosh got gown gowns grab grabbed grabbing grabs grace grade grades grain gram grammar grand
grandma granite grape grapes grass gratine gravity gravy gray great green greet greeted greeting greets grew
grey grid grill grim grin grinned grinning grins grip grit grocery group groups grove grow growing grown grows
grub grumpy guard guards guess guessed guesses guessing guest guests guide guitar guitars gulf gull gulls gulp
gum gums gun guns gust gut guy gym gyms habit habits hack had hag hail hair haircut haircuts hale half hall
halo halt halves ham hammer hammers hams hand hands hang hanging hangs happy hard hare harm harp harvest has
hash haste hat hate hated hates hating hats haul have having hawk hawks hay haze hazy head heads heal health
heap hear heard hearing hears heart hearts heat heated heating heats heavy hectares hedge hedgehog hedges heed
heel heels held hello helm helmet helmets help helped helping helps hem hen hens her herb herbs herd here hero
hers hew hewn hex hey hid hidden hide hides hiding high hike hiked hikes hiking hill hills hilt him hind hint
hints hip hips hire his hiss history hit hits hitting hive hoax hob hock hockey hoe hoed hog hold holding
holds hole holes holiday holidays holy home homes homework hone honest honey honk honor hood hoods hoof hook
hooks hoop hoot hop hope hoped hopes hoping hopped hopping hops horn horns horse horses hose hoses host hot
hotel hotels hour house houses how howl hub hue hug huge hugged hugging hugs hulk hull hum human hummed
humming humor hump hums hundred hung hungry hunt hunted hunting hunts hurl hurried hurries hurry hurrying hurt
husband hush husk hut huts hymn ice iced icicle icon icy idea ideal ideas idle idol igloo ill image imp
impossible inch inches ink inks inn inner inns inside instead integral into invent invented inventing invents
invite ion ire iris irk iron ironned ironning irons island islands isle itch itched itches itching item its
itself ivory ivy jab jacket jackets jade jail jam jams january jar jars jaw jay jazz jean jeep jeer jelly jest
jet jets jewel jewels jig jilt job jobs jog jogged jogger jogging jogs join joined joining joins joint joke
joked jokes joking jolt jot journey joy judge judges jug juggle juggled juggles juggling jugs juice jump
jumped jumper jumping jumps june jungle junior junk jury just justice jut kangaroo keel keen keep keeper
keepers keeping keeps keg ken kept kettle kettles key keys kick kicked kicking kicks kid kids kill kiln kilt
kin kind kindness king kingdom kings kiss kissed kisses kissing kit kitchen kitchens kite kites kitten kittens
knee knees knew knife knight knights knit knits knitted knitting knives knob knobs knock knocked knocking
knocks knot knots know knowing known knows koala lab label labels labs lace lack lad ladder ladders ladle lady
ladybug lag lagoon laid lain lair lake lakes lamb lambs lame lamp lamps lances land landed landing lands lane
lanes language lank lap laps lard large largely lark laser lash lass last lasted lasting lasts late later
latrine laugh laughed laughing laughs laundry lava law lawn lawns laws lawyer lawyers lax lay layer laze lazy
lea lead leading leads leaf leak leaked leaking leaks lean leaned leaning leans leap leaped leaping leaps
learn learned learning learns least leather leave leaves leaving led left leg legend legends legs lemon lemons
lend lending lends lens lent lesions less lesson lessons lest let lets letter letters letting lettuce level
liar libraries library lice lick licked licking licks lid lids lie lied lien lies lieu life lift lifted
lifting lifts light lightning lights like liked likes liking lilt lily limb limbs lime limit limp line linen
lines link lint lion lions lip lips lisp list listen listened listening listens lists lit little live lived
lives living lizard load loaded loading loads loaf loam loan loaves lob lobe lobster local lock locked locking
locks loft log logic logs lone lonely long loo look looked looking looks loom loon loop loose loot lop lope
lord lore lose loses losing loss lost lot loud lout love loved lovely loves loving low luck lucky lull lullaby
lump lumpy lunch lunches lung lure lurk lush lust lute lye lying mace machine machines mad made magic magnet
magnets maid mail mailed mailing mails maim main major make makes making male mall malt man manager managers
mane mango many map maple maps mar marble march marched marches marching mare mark market markets mars mart
mash mask masks mass mast master mat match matched matches matching mate math mats maul maw max may maybe
mayor maze mead meadow meal meals mean meant measure meat medal medals medicine meek meet meeting meetings
meets meld melon melons melt melted melting melts memo memory men mend mended mending mends menu menus meow
mercy mere merry mesh mess message messages met metal meter mice mid middle midnight mien might mild mile
miles milk mill mills mime mind minds mine mink minor mint mints minus minute minutes mire mirror mirrors miss
missed misses missing mist mistake mistakes mite mitt mitten mittens mix mixed mixes mixing moan moaned
moaning moans moat mob mock mod mode model modern mold mole moles molt mom moment monday money monk monkey
monkeys monster monsters month months mood moody moon moons moor moot mop mope mopped mopping mops moral more
morn morning mornings moss most moth mother mothers moths motor motors mount mountain mouse mouth mouths move
moved moves movie moving mow mowed mowing mown mows much muck mud muddy muff muffin muffins mug mugs mule mull
mum muscle museum mush mushroom music musk must mustard mute mystery myth nab nag nail nailed nailing nails
name names nap nape napped napping naps narrow nastier nature naughty navy nay near nearest nearly neat neck
necks need needed needing needle needles needs neighbor neighbors neon nephew nerd nerve nervous nest nests
net nets never new news newt next nib nice nick nickel night nights nil nine nip nit noble nobody nod nodded
nodding node nods noise noises none nonsense noodle noodles nook noon nope nor norm normal north nose noses
not notarise note notebook notes nothing notice noticed notices noticing noun novel now nowhere null numb
number numbers nun nuns nurse nurses nut nuts oak oaks oar oars oat oath oatmeal obey obeyed obeying obeys
oboe ocean oceans octopus odd odds ode off offer office offices oft often oil oils oily okay old olive omen
omit once one onion onions only onto ooze opal open opened opening opens opera opposite opt oral orange
oranges orb orbit orbits orca ordains order ordered ordering orders ore organ oriental other otter otters our
ours oust out outer outside oven ovens over owe owed owl owls own owner oyster pace pack packed packing packs
pact pad paddle paddled paddles paddling page pages paid pail pails pain paint painted painter painters
painting paints pair pairs pajamas pal palace pale pall palm palms pan pancake pancakes panda pandas pane
panel pang panic pans pant pantile pap paper papers par parade parades pare parent parents park parked parking
parks parleys parrot parrots parsley part parties partner parts party pass passed passenger passengers passes
passing past pasta paste pasted pastes pasting pastries pastry pat patch patches pate path paths patient pats
patted pattern patting pause paused pauses pausing pave paw pawn paws pay paying pays pea peace peach peaches
peacock peak peaks peal peanut pear pearl pears peas peat pebble peck peel peeled peeling peels peep peeped
peeping peeps peer peg pelt pen pencil pencils pend penguin penguins pens pent people pep pepper peppers per
perfect perhaps perk perm person persons pert pertains pest pet pets petted petting pew phone phones photo
photos piano pianos pick picked picking picks picnic picnics picture pictures pie piece pier pies pig pigeon
pigeons pigs pike pile pill pillow pillows pills pilot pilots pin pinch pine pineapple ping pink pinned
pinning pins pint pip pipe pipes pirate pirates pit pitch pith pits pity pizza place plain plaited plan plane
planes planet planets planned planning plans plant planted planting plants plaster plastic plat plate plates
platinum play played player players playing plays plaza plea plead pleaded pleading pleads pleasant please
pled plenty pliers plod plop plot plow ploy plug plugs plum plumber plumbers plums plus ply pocket pockets pod
poem poems poet point pointed pointing points poke poked pokes poking polar pole poles polish polished
polishes polishing polite poll polo pomp pond ponds ponies pony pool pools poor pop popcorn pope popped
popping pops popular porch pore pork porridge port ports pose posh post posy pot potato potatoes pots pound
pounds pour poured pouring pours pout powder power pox pram pray prayed praying prays present press pressed
presses pressing pretend pretended pretending pretends pretty prey price pride prim prime prince princes print
printed printing prints private prize prizes pro problem prod prom promise promised promises promising proof
prop proud prow pry pub pudding puddle puddles puff pug pull pulled pulling pulls pulp pulse puma pump pumped
pumping pumpkin pumpkins pumps pun punch punt puny pup pupil puppet puppets puppies puppy pups pure purple
purr purse push pushed pushes pushing put puts putting puzzle puzzles quack quay queen queens question quick
quiet quilt quilts quit quite quits quitting quiz quizes quote rabbit rabbits race raced races racing rack
radio radios raft rafts rag rage rags raid rail rails rain rainbow rainbows rained raining rains rainy raise
raised raises raisin raising raisins rake rakes rally ram ramp ramps rams ran ranch rang range rank rant rap
rapid rare rash rasp rat rate rather ratio ratline rats rave raw ray rays raze reach reached reaches reaching
reaction read reader readers reading reads ready real really realm ream reap rear reason reasons recipe
recipes red reed reef reek reel ref refuse refused refuses refusing regally rein relating relation relative
relax relaxed relaxes relaxing reliant rely remember remembered remembering remembers rend rent rented renting
rents rep repaints repeat repeated repeating repeats replays reply rescue rest rested resting restrain rests
retains retinas return returned returning returns rhyme rhythm rib ribbon ribs rice rich rid ridden ride rider
rides ridge riding rife rift rig right rile rill rim rime rind ring ringing rings rink rinse rinsed rinses
rinsing riot rip ripe ripped ripping rips rise risen rises rising risk rite rival river rivers road roads roam
roar roared roaring roars roast roasted roasting roasts rob robbed robbing robe robes robot robots robs rock
rocked rocket rockets rocking rocks rod rode rods roe role roll rolled rolling rolls romance rome romp roof
roofs rook room rooms rooster root roots rope ropes rose roses rosy rot rote rotten rough round rout route
rove row rowed rowing rows royal rub rubbed rubber rubbing rubs ruby rude rug rugs ruin rule ruled ruler rules
ruling rump run rune rung running runs runt rural ruse rush rushed rushes rushing rust rut rye sac sack sacks
sad safe safety sag saga sage sagged sagging sags said sail sailed sailing sailor sailors sails sake salad
salads sale salmon salt salute saluted salutes saluting same sand sandal sandwich sandwiches sane sang sank
sap sash sat satellite saturday sauce saucer saucers sausage save saved saves saving saw saws say saying says
scab scale scales scan scar scarf scarves scene scent school schools science scissors scoops score scout
scratch screen sea seal seals seam sear seas season seasons seat seats second seconds secret secrets sect
section see seed seeds seeing seek seem seemed seeming seems seen seep seer sees seesaw self sell selling
sells semi senator send sending sends senorita sense sent sentence sentences serf serve set sets setting seven
sew sewed sewing sewn sews shade shadow shadows shag shake shakes shaking sham shape share shared shares
sharing shark sharks sharp shave shaved shaves shaving she shed sheep sheet sheets shelf shell shells shelves
shield shin shine shines shining shiny ship ships shirt shirts shiver shivered shivering shivers shock shoe
shoelace shoelaces shoes shone shook shop shopped shopping shops shore short shot shoulder shoulders shout
shouted shouting shouts shovel shovels show shower showers showing shown shows shrank shrimp shrug shrugged
shrugging shrugs shun shut shuts shutting shy sick side sift sigh sighed sighing sighs sight sign signs
silence silent silk sill silly silo silt silver simple sin since sincere sine sing singer singers singing
sings sink sinking sinks sip sipped sipping sips sir sire sis sister sisters sit site sits sitting six size
skate skated skates skating skew ski skid skill skim skin skip skipped skipping skips skirt skirts skis sky
slab slag slam slammed slamming slams slap slat slaw slay sled sleds sleep sleeping sleeps sleepy sleeve
sleeves slept slew slice slid slide slides sliding slim slime slip slipped slipper slippers slipping slips
slit slob slog slop slot slow slowed slowing slowly slows slug slum slur sly small smart smell smelled
smelling smells smile smiled smiles smiling smog smoke smooth smug snack snacks snag snail snails snake snakes
snap snapped snapping snaps sneeze sneezed sneezes sneezing sniff sniffed sniffing sniffs snip snit snob
snooze snore snored snores snoring snot snow snowed snowflake snowing snowman snowmans snows snub snug soak
soaked soaking soaks soap soar sob sobbed sobbing sobs soccer social sock socks sod soda sofa sofas soft soil
solar sold soldier soldiers sole solid solo solve solved solves solving some someone son song songs soon soot
sop sore sorry sort sorted sorting sorts sot sought soul sound soup soups sour south sow sown soy spa space
spade spades span spar spare sparely spark sparks sparrow spas spat speak special sped speech speed spell
spelled spelling spells spend spending spends spent spew spice spicy spider spiders spies spill spilled
spilling spills spin spinach spine spinning spins spiral spirit spit split splits splitting spoke spoken spoon
spoonful spoonfuls spoons sport spot spots spray sprayed spraying sprays spring spry spud spun spur spy squad
square squares squeak squeaked squeaking squeaks squirrel squirrels stab stack stacked stacking stacks staff
stag stage stages stainer stair stairs stamp stamps stand standing stands stapler staplers star stare stared
stares staring stars start started starting starts state station stations statue statues stay stayed staying
stays steak steaks steal stealing steals steam steel steep steer steered steering steers stem stems step
stepped stepping steps stew stick sticker stickers sticking sticks sticky still sting stir stirred stirring
stirs stole stolen stomach stone stones stood stool stools stop stopped stopping stops store stories stork
storm storms stormy story stove stoves stow strained strange stranger straw strawberry straws stream street
streets stretch stretched stretches stretching strict string strings strong stub stubborn stuck stud student
students studied studies study studying stuff stun stung sty style sub such sudden suds sue sugar suit
suitcase suitcases sulk sulked sulking sulks sum summer summers sun sundae sunday sung sunk sunny sunrise suns
sunset sunsets sunshine super supper sure surf surprise surprises swab swallow swallowed swallowing swallows
swam swan swans swap swat sway sweat sweater sweaters sweep sweeping sweeps sweet swept swift swim swimmer
swimmers swimming swims swing swinging swings switch switched switches switching swore swum swung syrup tab
table tables tack taco tact tad tag tail tails take taken taking talcing tale talent talk talked talking talks
tall tame tamed tames taming tan tang tank tap tape tapes tapped tapping taps tar tart task tasks taste tasted
tastes tasting tat taught taut tax taxi taxis tea teach teacher teachers teaches teaching teak teal team teams
teapot teapots tear tearing tears teas tease teased teases teasing teaspoon tee teem teen teenager teeth
telescope tell telling tells temper ten tend tennis tent tents term tern terrains terrible test tests text
than thank thanked thanking thanks that thaw the theater thee their them theme then there these they thick
thief thieves thin thing think thinking thinks third thirsty thirteen thirty this those thought thousand three
threw throat throne throw throwing thrown throws thud thug thumb thunder thus thy tic tick ticked ticket
tickets ticking tickle tickled tickles tickling ticks tide tidy tie tied tier ties tiger tigers tight tile
tiles till tilt time timer tin tine tins tint tiny tip tipped tipping tips tire tired tissue title toad toads
toast toasted toaster toasters toasting toasts today toe toed toes together toil told toll tomato tomatoes
tomb tome tomorrow ton tone tong tongue tonight too took tool tools toot tooth top topic tops torch tore torn
torpedo tort toss tot total tote touch touched touches touching tough tour toured touring tourist tourists
tours tout tow towel towels tower towers town towns toy toys trace track tracks tractor tractors trade traded
trades trading traffic trail train trained training trains traipse tram trap trapped trapping traps travels
tray trays treason treasure treat tree trees trek trend trial triangle tribe trick tricks tried tries trim
trio trip tripped tripping trips trod trooped trophies trophy trot trots trotted trotting trouble truck trucks
true trumpet trunk trunks trust trusted trusting trusts truth try trying tsar tub tube tubes tubs tuck tuft
tug tugged tugging tugs tulip tuna tune tunes tunnel tunnels turf turkey turkeys turn turned turning turns
turtle turtles tusk tutu tuxedo tuxedos twelve twenty twice twig twigs twin twins twist twisted twisting
twists twit two tying type typed types typing ugly umbrella umbrellas uncle uncles under understood undo union
unit unity until unto uphill upon upper upset upstairs urban urge urn use used useful user uses using usual
vacation vacations vacuum vain vale valentine valid valley valleys value van vane vanilla vans vary vase vases
vast vat veal veer vegetable veil vein velvet vend vent verb very vest vests vet veto vex via vial vice
victory video vie vied view views vile village villages vim vine vinegar violin violins visa vise visit
visited visiting visits vital vitamin vitamins vivid vocal voice voices void volcano volcanos volt vote vow
voyage wad wade waffle waft wag wage wagon wagons wail wait waited waiter waiters waiting waits wake wakes
waking walk walked walking walks wall wallet wallets walls walnut wand wands wane want wanted wanting wants
war ward ware warm warmed warming warms warn warp wart wary was wash washed washes washing wasp waste wasted
wastes wasting watch watched watches watching water watered watering waters wave waved waves waving wavy wax
waxes waxy way weak wealth wean wear wearing wears weather web webs wed wedding wee weed week weekend weekends
weeks weep weigh weighed weighing weighs weird welcome weld well welt went wept were west wet wets wetting
whale whales what wheat wheel wheels when where whet which while whim whip whir whisper whispered whispering
whispers whistle whistled whistles whistling whit white whiz who whole whom why wick wide wife wig wigs wild
wile will willow wilt wily wimp win wind window windows winds wine wing wings wink winked winking winks winner
winners winning wins winter winters wipe wiped wipes wiping wire wiry wise wish wished wishes wishing wisp wit
with without wits wives wizard wizards woe wok woke wolf wolves woman women won wonder wonderful wont woo wood
wooden woods wool word wore work worked working works world worm worms worn worried worries worry worrying
worse worst worth wove wow wrap wrapped wrapping wraps wreath wreaths wren wrench wrestling wrinkle wrist writ
write writer writers writes writing written wrong wrote wry yak yaks yam yank yanked yanking yanks yap yard
yards yarn yaw yawn yawned yawning yawns yay yea year years yell yelled yelling yellow yells yelp yen yes
yesterday yet yew yip yoga yogurt yoke yolk yore you young your yours youth yum zany zap zeal zebra zebras
zero zest zigzag zinc zip zipped zipper zippers zipping zips zone zoo zoom zoomed zooming zooms zoos
`
};
