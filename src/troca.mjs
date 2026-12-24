// Troca de IA pelo nome (tarefa 11g), por regras locais e sem gastar: nomes e apelidos vêm de cada conector.
// Devolve { tipo, ia, nome } ou null. Tipos: refazer (última pergunta com outra IA), enviar (esta mensagem vai para ela),
// fixar (daqui pra frente), os-dois (modo comparar). Pergunta sobre as IAs ("o que é o Codex?") ou comparação não troca.

const normalizar = texto => String(texto ?? '').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()
  .replace(/[,;:]/g, ' , ').replace(/[^\p{L}\p{N}@ ,]+/gu, ' ').replace(/\s+/g, ' ').trim();

export const apelidosDe = conector => [conector.nome, ...(conector.apelidos ?? [])].filter(Boolean);

// Distância com troca de letras vizinhas (chatgtp → chatgpt conta 1).
function distancia(a, b) {
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) {
    d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
  }
  return d[a.length][b.length];
}
const parecido = (palavra, apelido) => palavra === apelido || (apelido.length >= 5 && Math.abs(palavra.length - apelido.length) <= 1 && distancia(palavra, apelido) <= 1);

// Troca cada nome encontrado (1 a 3 palavras juntas, com erro de uma letra) por "@ia" e guarda quais IAs apareceram.
function marcarNomes(texto, conectores) {
  const palavras = normalizar(texto).split(' ').filter(Boolean);
  const apelidos = conectores.flatMap(conector => apelidosDe(conector).map(apelido => ({ id: conector.id, nome: conector.nome, junto: normalizar(apelido).replace(/[\s,]+/g, '') }))).filter(item => item.junto);
  const saida = []; const achados = new Map();
  for (let i = 0; i < palavras.length;) {
    let achou = null;
    for (const tamanho of [3, 2, 1]) {
      if (i + tamanho > palavras.length) continue;
      const pedaco = palavras.slice(i, i + tamanho);
      if (pedaco.includes(',')) continue;
      const junto = pedaco.join('');
      const item = apelidos.find(apelido => parecido(junto, apelido.junto));
      if (item) { achou = { item, tamanho }; break; }
    }
    if (achou) { saida.push('@ia'); achados.set(achou.item.id, achou.item.nome); i += achou.tamanho; }
    else { saida.push(palavras[i]); i++; }
  }
  return { frase: saida.join(' ').replace(/ ,/g, ','), achados };
}

const opiniao = /\b(acham|acha|pensam|opinam|opiniao|opinioes|respondam|dizem|diriam|sugerem|recomendam|falam)\b/;
const dois = /\b(os dois|as duas|ambos|ambas|cada um)\b/;
const tempoFixo = /\b(daqui (pra|para|em) frente|a partir de agora|de agora em diante|de agora pra frente|sempre|so|somente|apenas|o tempo todo)\b/;
const verboFixo = /\b(usa|use|usar|fica|fique|ficar|fixa|fixe|fixar|responde|responda|responder|quero|vai|vamos|segue|siga|continua|continue|com)\b/;
const refazer = [
  /\b(quero|queria|gostaria|prefiro|pode)( que| q)? (o |a )?@ia\b.*\b(respond\w*|fal\w*|tent\w*|faca|fazer|veja|ver|opin\w*|expli\w*|agora)\b/,
  /\b(passa|passe|passar|manda|mande|mandar|joga|jogue|envia|envie|enviar|leva|leve|repassa|repasse|pergunta|pergunte|perguntar)\b.*\b(pro|pra|para|ao|pros)\b (o |a )?@ia\b/,
  /^(e |agora |entao |e agora )*(o |a )?@ia,?( agora)?( responde| responda)?( agora)?( por favor)?$/,
  /\b(deixa|deixe|faz|faca)\b (o |a )?@ia (respond\w*|tentar|tente|falar)\b/,
  /\b(usa|use|usar|tenta|tente|testa|teste|chama|chame|troca|troque|trocar|muda|mude|mudar)\b( (para|pra|pro))? (o |a )?@ia\b/,
  /\b(responde|responda|responder) (com|pelo|pela) (o |a )?@ia\b/,
  /^(o |a )?@ia,? (responde|responda|responder|tenta|tente)( (agora|essa|isso|a ultima|tambem|voce))*$/
];
const enviar = /^(ei |oi |ola )?@ia\s*,\s*\S+(\s+\S+)+|^(ei |oi |ola )?@ia (escreva|faca|crie|me |responda|diga|explique|resuma|traduza|liste|analise|revise|qual|quais|como|o que|por que|pode|poderia|voce|sugira|monte|gere)\b/;

export function pedidoDeTroca(texto, conectores) {
  const bruto = String(texto ?? '').trim();
  if (!bruto || bruto.length > 300 || conectores.length < 2) return null;
  const { frase, achados } = marcarNomes(bruto, conectores);
  if (/\bcompar\w*/.test(frase)) return null;
  if (achados.size === 0) return dois.test(frase) && opiniao.test(frase) ? { tipo: 'os-dois' } : null;
  if (achados.size > 1) return opiniao.test(frase) && /\be\b/.test(frase) ? { tipo: 'os-dois' } : null;
  const [[ia, nome]] = [...achados];
  const curta = bruto.length <= 90;
  if (curta && tempoFixo.test(frase) && verboFixo.test(frase)) return { tipo: 'fixar', ia, nome };
  if (curta && refazer.some(regra => regra.test(frase)) && !enviarComTarefa(frase)) return { tipo: 'refazer', ia, nome };
  if (enviar.test(frase)) return { tipo: 'enviar', ia, nome };
  return null;
}
// "ChatGPT, escreva uma headline": é tarefa nova, não refazer.
const enviarComTarefa = frase => /^(ei |oi |ola )?@ia\s*,?\s*(escreva|faca|crie|diga|explique|resuma|traduza|liste|analise|revise|qual|quais|como|o que|por que|sugira|monte|gere)\b/.test(frase);
