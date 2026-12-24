export function usoNaoInformado(lidoEm = null) { return { estado: 'não informado', limites: [], lidoEm }; }

export function normalizarLimites(limites, lidoEm = new Date().toISOString()) {
  if (!Array.isArray(limites) || !limites.length) return usoNaoInformado(lidoEm);
  const validos = limites.filter(Boolean).map(limite => {
    if (!Number.isFinite(limite.usadoPercentual) || limite.usadoPercentual < 0 || limite.usadoPercentual > 100 || !Number.isFinite(limite.janelaMinutos) || limite.janelaMinutos <= 0 || !Number.isFinite(Date.parse(limite.renovaEm))) return null;
    return { nome: String(limite.nome ?? 'Limite').slice(0, 60), usadoPercentual: limite.usadoPercentual, janelaMinutos: limite.janelaMinutos, renovaEm: new Date(limite.renovaEm).toISOString(), lidoEm };
  });
  if (validos.some(limite => !limite) || !validos.length) return usoNaoInformado(lidoEm);
  return { estado: 'informado', limites: validos, lidoEm };
}

export function apresentarUso(uso, agora = Date.now()) {
  if (!uso?.limites?.length) return { ...usoNaoInformado(uso?.lidoEm), restantePercentual: null };
  if (uso.limites.some(limite => Date.parse(limite.renovaEm) <= agora)) return { ...uso, estado: 'atualize para ver', restantePercentual: null };
  const maisApertado = uso.limites.reduce((anterior, atual) => atual.usadoPercentual > anterior.usadoPercentual ? atual : anterior);
  return { ...uso, restantePercentual: 100 - maisApertado.usadoPercentual, renovaEm: maisApertado.renovaEm };
}

export function criarCacheUso(carregar, agora = Date.now) {
  let ultima = -Infinity;
  let valor = usoNaoInformado();
  let pendente;
  return {
    ver() { return apresentarUso(valor, agora()); },
    guardar(novo) { if (novo?.limites?.length) valor = novo; },
    async ler() {
      if (pendente) return pendente;
      if (agora() - ultima < 60_000) return apresentarUso(valor, agora());
      ultima = agora();
      pendente = Promise.resolve().then(carregar).then(novo => { valor = novo ?? usoNaoInformado(new Date(agora()).toISOString()); }).catch(() => { valor = usoNaoInformado(new Date(agora()).toISOString()); }).finally(() => { pendente = null; });
      await pendente;
      return apresentarUso(valor, agora());
    }
  };
}
