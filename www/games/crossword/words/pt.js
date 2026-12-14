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
padeiro | Acorda cedo para fazer o pão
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
`
};
