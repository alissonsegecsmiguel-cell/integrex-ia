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
