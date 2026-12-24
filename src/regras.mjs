function normalizar(texto) { return texto.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase(); }

export function validarRegras(regras, conectores) {
  if (!Array.isArray(regras) || regras.length > 100) throw new Error('Use uma lista de até 100 regras.');
  for (const regra of regras) {
    if (!regra || typeof regra.nome !== 'string' || regra.nome.length > 100 || !conectores.some(conector => conector.id === regra.ia) || !Number.isFinite(regra.peso) || regra.peso <= 0 || regra.peso > 100 || !Array.isArray(regra.palavras) || !regra.palavras.length || regra.palavras.length > 100 || regra.palavras.some(palavra => typeof palavra !== 'string' || !palavra.trim() || palavra.length > 100)) throw new Error('Regra inválida. Confira nome, IA, palavras e peso.');
  }
  return regras.map(({ nome, ia, palavras, peso }) => ({ nome, ia, palavras, peso }));
}

export function escolherConector(texto, regras, conectores, ultimaIa) {
  if (!conectores.length) throw new Error('Nenhuma IA configurada.');
  const pedido = normalizar(texto);
  const pontos = new Map(conectores.map(conector => [conector.id, 0]));
  const motivos = new Map(conectores.map(conector => [conector.id, []]));
  for (const regra of regras) {
    if (!pontos.has(regra.ia)) continue;
    let acertos = 0;
    for (const palavra of regra.palavras) {
      const expressao = normalizar(palavra).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      if (new RegExp(`(?<![\\p{L}\\p{N}_])${expressao}(?![\\p{L}\\p{N}_])`, 'u').test(pedido)) acertos++;
    }
    if (acertos) { pontos.set(regra.ia, pontos.get(regra.ia) + acertos * regra.peso); motivos.get(regra.ia).push(regra.nome); }
  }
  const maior = Math.max(...pontos.values());
  const vencedores = conectores.filter(conector => pontos.get(conector.id) === maior);
  const anterior = conectores.find(conector => conector.id === ultimaIa);
  const continuar = maior === 0 || vencedores.length !== 1;
  if (continuar && ultimaIa && !anterior) throw new Error('IA anterior inválida. Escolha uma IA disponível.');
  const escolhido = continuar ? anterior ?? conectores[0] : vencedores[0];
  const motivo = continuar && anterior ? 'continuando a conversa' : maior === 0 ? 'Nenhuma regra encontrada; IA padrão.' : vencedores.length > 1 ? 'Empate nas regras; IA padrão.' : `Regras: ${motivos.get(escolhido.id).join(', ')}.`;
  return { id: escolhido.id, motivo, pontos: pontos.get(escolhido.id) };
}

// Pedido de construção, por regras locais e sem gastar IA: verbo de construir junto de algo que se constrói.
// "sim": vai para o agente Dev. "talvez": fica no chat e oferece "Construir com o Dev". "nao": chat normal.
const verbosConstruir = /\b(cri(e|ar|a|ando)|constru(a|ir|indo|ção|cao)|fa(ça|ca|zer|z|zendo)|mont(e|ar|a|ando)|desenvolv(a|er|e|endo)|program(e|ar|a|ando)|ajude a (criar|construir|fazer|montar|desenvolver|programar))\b/;
const coisasConstruidas = /\b(jogo|game|site|pagina|landing page|sistema|app|aplicativo|ferramenta|painel|dashboard|script|extensao|calculadora|bot)s?\b/;
const coisasDeTexto = /\b(roteiro|copy|texto|post|legenda|e-?mail|artigo|resumo|titulo|headline|descricao|slogan|carta|mensagem|ideias?|nome|lista de)\b/;
const pedidoDeExplicacao = /^(como|o que|oque|por que|porque|qual|quais|quando|onde|explique|me explique|me mostre|mostre)\b|\bcomo funciona\b|\bme mostre o codigo\b|\bmostre o codigo\b|\?$/;

export function pedidoDeConstrucao(texto) {
  const pedido = normalizar(String(texto ?? '')).replace(/\s+/g, ' ').trim();
  if (!pedido) return 'nao';
  const objeto = coisasConstruidas.test(pedido);
  if (!objeto) return 'nao';
  if (coisasDeTexto.test(pedido) || pedidoDeExplicacao.test(pedido)) return 'nao';
  return verbosConstruir.test(pedido) ? 'sim' : 'talvez';
}

// Pedido de arquivo (tarefa 08a), por regras locais: criar arquivo ou organizar pasta. Quem escreve continua sendo a IA escolhida.
export function pedidoDeArquivo(texto) {
  const pedido = normalizar(String(texto ?? '')).replace(/\s+/g, ' ').trim();
  if (/\b(organiz[ae]r?|arrum[ae]r?)\b.*\bpasta\b|\bpasta\b.*\b(organiz|arrum)/.test(pedido)) return 'organizar';
  if (/\b(salv[ae]r?|grav[ae]r?)\b.*\b(arquivo|pasta|documentos|area de trabalho|downloads|isso|em)\b|\b(cri[ae]r?|mont[ae]r?|ger[ae]r?|fa(ca|zer))\b (um |uma )?(arquivo|planilha|documento|csv)\b|\bcoloqu?e\b.*\bna pasta\b/.test(pedido)) return 'criar';
  return null;
}
