// Nomes de abertura em português a partir dos nomes em inglês do lichess-org/chess-openings.
// "Sicilian Defense: Najdorf Variation, English Attack" -> "Defesa Siciliana: Variante Najdorf, Ataque Inglês".
// Nome próprio (Najdorf, Winawer, Ruy Lopez) fica como está.

// Tipo -> [nome em português, gênero].
const TYPES = {
  Variation: ['Variante', 'f'], Defense: ['Defesa', 'f'], Attack: ['Ataque', 'm'], Gambit: ['Gambito', 'm'], Line: ['Linha', 'f'],
  System: ['Sistema', 'm'], Countergambit: ['Contragambito', 'm'], Opening: ['Abertura', 'f'], Game: ['Partida', 'f'],
  Formation: ['Formação', 'f'], Counterattack: ['Contra-ataque', 'm'], Trap: ['Armadilha', 'f'], Bind: ['Amarra', 'f'],
  Invitation: ['Convite', 'm'],
};

// Adjetivos: [feminino, masculino]. Expressões fixas ficam iguais nos dois.
const fixed = (s) => [s, s];
const WORDS = {
  Sicilian: ['Siciliana', 'Siciliano'], French: ['Francesa', 'Francês'], English: ['Inglesa', 'Inglês'], Italian: ['Italiana', 'Italiano'],
  Dutch: ['Holandesa', 'Holandês'], Indian: ['Índia', 'Índio'], Scandinavian: ['Escandinava', 'Escandinavo'], Scotch: ['Escocesa', 'Escocês'],
  Spanish: ['Espanhola', 'Espanhol'], Danish: ['Dinamarquesa', 'Dinamarquês'], Latvian: ['Letã', 'Letão'], Polish: ['Polonesa', 'Polonês'],
  Hungarian: ['Húngara', 'Húngaro'], Russian: ['Russa', 'Russo'], Catalan: ['Catalã', 'Catalão'], Czech: ['Tcheca', 'Tcheco'],
  Austrian: ['Austríaca', 'Austríaco'], German: ['Alemã', 'Alemão'], Swedish: ['Sueca', 'Sueco'], Swiss: ['Suíça', 'Suíço'],
  American: ['Americana', 'Americano'], Mexican: ['Mexicana', 'Mexicano'], Portuguese: ['Portuguesa', 'Português'],
  Australian: ['Australiana', 'Australiano'], Norwegian: ['Norueguesa', 'Norueguês'], Yugoslav: ['Iugoslava', 'Iugoslavo'],
  Classical: ['Clássica', 'Clássico'], Modern: ['Moderna', 'Moderno'], Symmetrical: ['Simétrica', 'Simétrico'], Closed: ['Fechada', 'Fechado'],
  Open: ['Aberta', 'Aberto'], Accelerated: ['Acelerada', 'Acelerado'], Reversed: ['Invertida', 'Invertido'], Orthodox: ['Ortodoxa', 'Ortodoxo'],
  Old: ['Antiga', 'Antigo'], Quiet: ['Tranquila', 'Tranquilo'], Traditional: fixed('Tradicional'), Normal: fixed('Normal'),
  Main: fixed('Principal'), London: fixed('Londres'), Vienna: fixed('de Viena'), Center: fixed('do Centro'), Exchange: fixed('das Trocas'),
  Advance: fixed('do Avanço'), Fianchetto: fixed('do Fianchetto'), Wing: fixed('da Ala'), Dragon: fixed('Dragão'), Double: ['Dupla', 'Duplo'],
  "Bishop's": fixed('do Bispo'), "King's": fixed('do Rei'), "Queen's": fixed('da Dama'), Slav: ['Eslava', 'Eslavo'],
  'Semi-Slav': ['Semi-Eslava', 'Semi-Eslavo'], 'Nimzo-Indian': ['Nimzo-Índia', 'Nimzo-Índio'], 'Anglo-Indian': ['Anglo-Índia', 'Anglo-Índio'],
  'Bogo-Indian': ['Bogo-Índia', 'Bogo-Índio'], 'Anti-Modern': ['Anti-Moderna', 'Anti-Moderno'], Delayed: ['Adiada', 'Adiado'],
  Budapest: fixed('Budapeste'), Berlin: fixed('Berlim'), Moscow: fixed('Moscou'),
  Declined: ['Recusada', 'Recusado'], Accepted: ['Aceita', 'Aceito'], Deferred: ['Adiada', 'Adiado'],
  King: fixed('do Rei'), Queen: fixed('da Dama'), Bishop: fixed('do Bispo'), Knight: fixed('do Cavalo'),
  Knights: fixed('dos Cavalos'), Pawn: fixed('do Peão'),
  Reversed: ['Invertida', 'Invertido'], Accelerated: ['Acelerada', 'Acelerado'],
};
const PHRASES = {
  "King's Indian": ['Índia do Rei', 'Índio do Rei'], "Queen's Indian": ['Índia da Dama', 'Índio da Dama'],
  "Queen's Gambit": fixed('do Gambito da Dama'), "King's Pawn": fixed('do Peão do Rei'), "Queen's Pawn": fixed('do Peão da Dama'),
  "King's Knight": fixed('do Cavalo do Rei'), "Queen's Knight": fixed('do Cavalo da Dama'), 'Two Knights': fixed('dos Dois Cavalos'),
  'Three Knights': fixed('dos Três Cavalos'), 'Four Knights': fixed('dos Quatro Cavalos'), "Petrov's": fixed('Petrov'),
  'Old Indian': ['Índia Antiga', 'Índio Antigo'], 'Accelerated Dragon': fixed('Dragão Acelerado'),
  'Old Benoni': fixed('Benoni Antiga'), 'Poisoned Pawn': fixed('do Peão Envenenado'), 'Sicilian Knight': fixed('do Cavalo Siciliano'),
  'Double Fianchetto': fixed('do Fianchetto Duplo'), 'Double Pawn Sacrifice': fixed('Sacrifício Duplo de Peão'),
  'Delayed Bishop Sacrifice': fixed('Sacrifício de Bispo Adiado'), 'Delayed Castling': fixed('do Roque Adiado'),
  'Accelerated Move Order': fixed('Ordem de Lances Acelerada'), 'Ultra-Delayed Exchange': fixed('das Trocas Ultra-Adiada'),
  'Delayed .. Nc6': fixed('.. Nc6 Adiado'), 'Double Duck': fixed('Double Duck'),
  'Reversed Mokele Mbembe': ['Mokele Mbembe Invertida', 'Mokele Mbembe Invertido'],
};
const WHOLE = {
  "Queen's Gambit": 'Gambito da Dama', "King's Gambit": 'Gambito do Rei', "Queen's Gambit Accepted": 'Gambito da Dama Aceito',
  "Queen's Gambit Declined": 'Gambito da Dama Recusado', "King's Gambit Accepted": 'Gambito do Rei Aceito',
  "King's Gambit Declined": 'Gambito do Rei Recusado', 'Main Line': 'Linha Principal', 'Closed': 'Fechada', 'Open': 'Aberta', 'Old Benoni': 'Benoni Antiga',
  'Modern Variations': 'Variantes Modernas', 'Paulsen Attack Variation': 'Variante do Ataque Paulsen',
};
const SUFFIXES = { Accepted: ['Aceita', 'Aceito'], Declined: ['Recusada', 'Recusado'], Deferred: ['Adiada', 'Adiado'], Reversed: ['Invertida', 'Invertido'] };
// Junto de um nome próprio ("Delayed Alapin", "Kunin Double"), estes vão para depois dele.
const MOVABLE = ['Reversed', 'Accelerated', 'Delayed', 'Double'];

function modifier(text, gender) {
  const i = gender === 'f' ? 0 : 1;
  if (PHRASES[text]) return PHRASES[text][i];
  const words = text.split(' ');
  // Todas conhecidas: em português o qualificativo vem na ordem inversa ("Modern Exchange" -> "das Trocas Moderna").
  if (words.every((w) => WORDS[w])) return words.reverse().map((w) => WORDS[w][i]).join(' ');
  if (words.length === 2) {
    const at = words.findIndex((w) => MOVABLE.includes(w)), name = words[1 - at];
    if (at >= 0 && !WORDS[name]) return `${name} ${WORDS[words[at]][i]}`;
  }
  return text.replace(/'s\b/g, '');
}

function phrase(text) {
  if (WHOLE[text]) return { text: WHOLE[text], gender: /^Gambito/.test(WHOLE[text]) ? 'm' : 'f' };
  if (text.startsWith('with ')) return { text: `com ${phrase(text.slice(5)).text}`, gender: 'f' };
  const words = text.split(' '), last = words[words.length - 1];
  if (SUFFIXES[last] && words.length > 1) {
    const rest = phrase(words.slice(0, -1).join(' '));
    return { text: `${rest.text} ${SUFFIXES[last][rest.gender === 'f' ? 0 : 1]}`, gender: rest.gender };
  }
  if (TYPES[last] && words.length > 1) {
    const [name, gender] = TYPES[last];
    return { text: `${name} ${modifier(words.slice(0, -1).join(' '), gender)}`, gender };
  }
  return { text: modifier(text, 'f'), gender: 'f' };
}

export function traduzir(name) {
  const cut = name.indexOf(': ');
  const family = cut < 0 ? name : name.slice(0, cut), rest = cut < 0 ? '' : name.slice(cut + 2);
  // Sem substantivo ("Two Knights", "Exchange"), o qualificativo sozinho ficava solto: "dos Dois Cavalos".
  const join = (part) => part.split(', ').map((p) => {
    const t = phrase(p).text;
    return /^(do|da|dos|das|de) /.test(t) ? `Variante ${t}` : t;
  }).join(', ');
  return join(family) + (rest ? `: ${join(rest)}` : '');
}
