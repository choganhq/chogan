/* Crossword levels in Brazilian Portuguese (#1590). The format is described at the top of
   www/games/crossword/index.html, and `node tools/crossword-check.js pt` checks this file
   and draws every grid. Our own words and clues: no puzzle was copied from anywhere.
   As in Brazilian crosswords, accents are not written and Ç counts as C. */
(self.CROSSWORD_WORDS = self.CROSSWORD_WORDS || {}).pt = {
  keys: ['qwertyuiop', 'asdfghjkl', 'zxcvbnm'],
  fold: { 'à': 'a', 'á': 'a', 'â': 'a', 'ã': 'a', 'ä': 'a', 'ç': 'c', 'è': 'e', 'é': 'e', 'ê': 'e', 'ë': 'e', 'ì': 'i', 'í': 'i', 'î': 'i', 'ï': 'i', 'ñ': 'n', 'ò': 'o', 'ó': 'o', 'ô': 'o', 'õ': 'o', 'ö': 'o', 'ù': 'u', 'ú': 'u', 'û': 'u', 'ü': 'u' },
  levels: `
## Frutas
maçã | Dizem que a queda de uma inspirou Newton
banana | Fruta amarela e comprida que se descasca com a mão
uva | Depois de seca, vira passa
limão | Fruta cítrica e azeda usada na caipirinha
manga | Fruta tropical de caroço grande, homônima de parte da camisa
pera | Fruta em forma de lâmpada

## Animais
leão | Grande felino de juba
tigre | Grande felino listrado
coelho | Orelhudo que adora cenoura
cavalo | Relincha e usa ferraduras
zebra | Animal africano de listras pretas e brancas
camelo | Animal do deserto com duas corcovas

## Em casa
janela | Abertura com vidro por onde entra a luz
tapete | Peça que se estende no chão da sala
mesa | Nela se põe a toalha do jantar
cadeira | Assento com encosto para uma pessoa
abajur | Luminária de cabeceira com cúpula
travesseiro | Apoio da cabeça na hora de dormir

## O corpo
olho | Serve para ver
orelha | Nela se pendura o brinco
dente | Deve ser escovado depois das refeições
joelho | Articulação no meio da perna
dedo | Cada mão tem cinco
cotovelo | Articulação no meio do braço

## Natureza
montanha | Os alpinistas sobem até o seu topo
oceano | O Pacífico é o maior deles
floresta | Grande área coberta de árvores
rio | Curso d'água que corre para o mar, um lago ou outro curso
nuvem | Massa branca ou cinzenta que flutua no céu
chuva | Água que cai do céu em gotas
neve | Cai em flocos brancos
estrela | Brilha no céu à noite

## Profissões
padeiro | Acorda cedo para tirar a primeira fornada
professor | Dá aulas na escola
médico | Escuta o seu coração com o estetoscópio
fazendeiro | Dono de terras com gado e plantações
piloto | Comanda o avião
pintor | Trabalha com pincel e tinta
cozinheiro | Prepara os pratos no restaurante
motorista | Vai ao volante

## Comida
pão | Sai quentinho da padaria
queijo | Feito de leite; o de Minas é famoso
arroz | Par do feijão no dia a dia do brasileiro
sopa | Caldo quente tomado de colher
salada | Alface e tomate temperados
iogurte | Leite fermentado vendido em potinhos
bolo | Leva velinhas no aniversário
mel | Doce feito pelas abelhas

## Esportes
futebol | Onze de cada lado e uma bola nos pés
judô | Luta japonesa no tatame, com quimono
natação | Esporte de piscina
tênis | Jogado com raquete e bolinha amarela
vôlei | A bola passa por cima da rede, tocada com as mãos
surfe | Deslizar nas ondas sobre uma prancha
xadrez | Jogo de tabuleiro com rei e rainha
golfe | Tacos, uma bolinha e dezoito buracos

## Cidades
Londres | Capital às margens do Tâmisa
Paris | Cidade da torre Eiffel
Tóquio | Capital do Japão
Lisboa | Capital de Portugal
Roma | Capital da Itália, com o Coliseu
Madri | Capital da Espanha
Recife | Capital de Pernambuco
Salvador | Capital da Bahia

## Cores
vermelho | Cor do tomate maduro
azul | Cor do céu sem nuvens
verde | Cor da grama
amarelo | Cor do girassol
branco | Cor do leite
preto | Cor de uma noite sem lua
roxo | Cor da berinjela
laranja | Cor da cenoura

## Ferramentas
martelo | Serve para bater pregos
serrote | Lâmina dentada com cabo para cortar madeira
chave | Abre a fechadura
tesoura | Duas lâminas que cortam papel
agulha | A linha passa pelo seu buraco
régua | Ajuda a traçar linhas retas e medir
alicate | Ferramenta de dois cabos para apertar e cortar arame
enxada | Usada para capinar a terra
escada | Seus degraus levam para cima
furadeira | Máquina que faz buracos na parede

## Aves
pombo | Ave das praças que já levou mensagens
pardal | Passarinho marrom muito comum nas cidades
pavão | Abre a cauda colorida em leque
águia | Ave de rapina de visão aguçada que voa muito alto
coruja | Caçadora noturna de olhos grandes
corvo | Pássaro preto que crocita
cegonha | Diz a lenda que ela traz os bebês
canário | Passarinho amarelo de belo canto
papagaio | Ave verde que repete palavras
pato | Faz quá-quá na lagoa

## No céu
sol | Estrela que ilumina o nosso dia
lua | Tem fases: nova, crescente, cheia e minguante
terra | O planeta onde vivemos
marte | O planeta vermelho
galáxia | A Via Láctea é uma
astronauta | Viaja ao espaço com um traje especial
foguete | Decola de uma base de lançamento
satélite | Aparelho em órbita que transmite sinais
telescópio | Instrumento para observar astros distantes
saturno | Planeta famoso pelos anéis

## Música
violão | Instrumento de seis cordas, presença certa no luau
tambor | Instrumento de percussão tocado com baquetas
flauta | Instrumento de sopro com furos
violino | Toca-se com arco, apoiado sob o queixo
piano | Tem teclas brancas e pretas
trompete | Instrumento de metal com três válvulas
harpa | Grande triângulo de cordas dedilhadas
pandeiro | Instrumento do samba com platinelas
canção | Música com letra para cantar
coral | Grupo de cantores

## Na cozinha
panela | Nela se cozinha o feijão
prato | Nele se serve a comida
colher | Usada para tomar sopa
garfo | Talher com dentes
copo | Nele se bebe água
chaleira | Ferve a água e às vezes apita
geladeira | Mantém o leite frio
forno | É onde o bolo assa
bule | Dele se serve o café ou o chá
concha | Utensílio fundo de cabo longo para servir feijão

## Calendário
primavera | Estação das flores
verão | Estação do calor e das praias
outono | Estação em que caem as folhas
inverno | A estação mais fria
semana | Sete dias seguidos
janeiro | Primeiro mês do ano
dezembro | Último mês do ano
domingo | Vem logo depois do sábado
férias | Período de descanso da escola ou do trabalho
aniversário | Dia de soprar as velinhas, uma vez por ano
`,
  // the hard set (#1981): rarer words and less direct clues, no answer from the set above
  hard: `
## Pomar diferente
caqui | Alaranjado do outono que pode amarrar a boca
goiaba | Rende a metade doce do Romeu e Julieta
figo | Por fora roxo, por dentro cheio de sementinhas
acerola | Frutinha vermelha campeã de vitamina C
maracujá | Sua flor é vistosa e seu suco acalma
caju | A castanha fica do lado de fora

## Bichos da mata
tamanduá | Usa a língua comprida no formigueiro
capivara | O maior roedor do mundo, adora um banho
preguiça | Vive pendurada e não tem pressa alguma
tucano | Ave de bico enorme e colorido
ouriço | Sobe em árvores e se defende com espinhos
lontra | Nadadora brincalhona de água doce

## Cantos da casa
sótão | Guarda baús debaixo do telhado
varanda | Lugar de rede, plantas e brisa
alpendre | Cobertura saliente diante da porta
corrimão | A mão desliza por ele na descida
rodapé | Faixa que arremata a parede junto ao piso
lareira | Aquece a sala com lenha

## Dos pés à cabeça
tornozelo | Torce num passo em falso
umbigo | Lembrança redonda do cordão
cílio | Fio curto que protege o olhar
pulso | Ali se prende o relógio
queixo | Onde a barbicha aparece
calcanhar | O ponto fraco de Aquiles

## Formas da paisagem
penhasco | Rocha alta que despenca sobre o mar
planalto | Terras elevadas e achatadas
geleira | Rio de gelo que anda bem devagar
mangue | Berçário lamacento entre o rio e o mar
duna | Morro que o vento muda de lugar
cachoeira | A água salta e ronca lá embaixo
enseada | Pequena baía de águas mansas
vereda | Caminho estreito no meio do mato

## Ofícios antigos
oleiro | Molda o barro na roda
ferreiro | Bate o metal em brasa na bigorna
alfaiate | Tira medidas antes de cortar o terno
relojoeiro | Conserta engrenagens minúsculas com lupa
marceneiro | Transforma tábuas em móveis
apicultor | Colhe favos protegido por um véu
jangadeiro | Pesca no mar sobre troncos amarrados
sapateiro | Troca solas e saltos

## Na despensa
lentilha | Grãozinho achatado da ceia de Ano-Novo
canela | Casca enrolada que perfuma o arroz-doce
farinha | Pó que sai do moinho
vinagre | Dá o azedo ao molho
mandioca | Raiz que vira tapioca
polvilho | Segredo do pão de queijo
cravo | Botão seco e aromático espetado em doces
rapadura | Tijolo doce feito do caldo da cana

## Vida no mar
polvo | Tem três corações e oito braços
lula | Prima esguia do polvo que solta tinta
ostra | Concha que às vezes fabrica pérola
baleia | Gigante que respira pelo alto da cabeça
caranguejo | Anda de lado exibindo as pinças
golfinho | Saltador simpático que assobia
tartaruga | Volta à praia onde nasceu para pôr ovos
foca | Desajeitada na areia, ágil na água

## Tempo que vira
granizo | Pedrinhas de gelo batendo na vidraça
geada | Manto branco das madrugadas geladas
orvalho | Gotinhas na grama ao amanhecer
garoa | Chuvinha fina, marca de São Paulo
relâmpago | Clarão que vem antes do trovão
neblina | Nuvem rente ao chão que esconde a estrada
mormaço | Calor abafado de céu encoberto
ventania | Sopro furioso que arranca chapéus

## Caixa de costura
dedal | Capinha que protege das picadas
novelo | Bola de lã que o gato adora
carretel | Cilindro onde a linha fica enrolada
bainha | Barra dobrada e costurada da calça
remendo | Pedaço de pano que salva a roupa rasgada
renda | Tecido vazado e delicado
veludo | Pano macio de pelo curto
linho | Fibra vegetal fresca que amassa fácil
zíper | Dentinhos que se abraçam ao puxar
alfinete | Prende o molde antes da costura

## Na oficina
bigorna | Bloco maciço que aguenta as marteladas
torquês | Arranca pregos com suas pontas curvas
formão | Lâmina chata e afiada para entalhar
lixa | Folha áspera que deixa tudo liso
parafuso | Avança dando voltas
porca | Par sextavado que se rosqueia
plaina | Tira aparas e alisa a tábua
marreta | Parente pesada do martelo
trena | Fita que mede e se recolhe sozinha
prumo | Peso num fio que confere a vertical

## Miudezas do quintal
vagalume | Carrega uma lanterna no abdômen
libélula | Quatro asas transparentes sobre o brejo
joaninha | Vermelha de bolinhas pretas
gafanhoto | Salta no capim com pernas longas
grilo | Serenata das noites quentes
formiga | Carrega migalhas bem maiores que ela
caracol | Viaja devagar com a casa nas costas
minhoca | Areja a terra sem ninguém ver
lagarta | Infância comilona da borboleta
besouro | Inseto de carapaça dura que zumbe

## Arvoredo
ipê | Perde as folhas e se cobre de flores amarelas
cacaueiro | Dá o fruto de onde sai o chocolate
seringueira | Dela se tira o látex
palmeira | Tronco sem galhos e folhas em leque ou penas
carvalho | Dá bolotas e madeira nobre
pinheiro | Conífera de copa larga que nos dá sementes para comer no inverno
salgueiro | Deixa os ramos chorarem sobre a água
jabuticaba | Bolinha escura que brota colada ao tronco
bambu | Colmo oco que verga sem quebrar
cedro | Madeira perfumada que está na bandeira do Líbano

## Pé na estrada
bússola | Sua agulha insiste em apontar o norte
mochila | Bagagem que viaja nas costas
cantil | Leva a água de quem caminha
trilha | Caminho aberto pelos passos na mata
pousada | Hospedagem simples e acolhedora
rodoviária | Lugar de onde partem os ônibus
passaporte | Caderneta carimbada nas fronteiras
mala | Arrumada na véspera, nunca fecha
travessia | Cruzar um rio ou um deserto
lanterna | Abre um círculo de luz no escuro

## Jeito de ser
sovina | Sofre a cada moeda que gasta
teimoso | Não muda de ideia por nada
ingênuo | Acredita em qualquer lorota
altruísta | Cuida dos outros sem esperar retorno
calado | Fala pouco e guarda tudo para si
jovial | Espalha alegria por onde passa
prudente | Olha duas vezes antes de atravessar
preguiçoso | Deixa até o descanso para amanhã
audaz | Arrisca onde os outros hesitam
sensato | Tem os pés no chão

## Sobre a escrivaninha
caderno | Folhas presas para anotações
cola | Une o que foi recortado
apontador | Devolve a ponta ao lápis
estojo | Guarda canetas na mochila
compasso | Desenha círculos perfeitos
fichário | Argolas que seguram folhas soltas
tinteiro | Frasco onde se molhava a pena
borracha | Apaga o erro a lápis
carimbo | Deixa sua marca depois da almofada
rascunho | Primeira versão de um texto
`
};
