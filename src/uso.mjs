// Leitura de uso padronizada para qualquer IA. Os programas informam o usado; aqui ele vira "livre", num lugar só.
export const JANELAS_PADRAO = [300, 10_080];

export function usoNaoInformado(lidoEm = null) { return { estado: 'não informado', limites: [], lidoEm }; }

export function nomeJanela(minutos) {
  if (minutos === 10_080) return 'Semana';
  if (minutos > 1440 && minutos % 1440 === 0) return `${minutos / 1440} dias`;
  if (minutos % 60 === 0) return minutos === 60 ? '1 hora' : `${minutos / 60} horas`;
  return `${minutos} minutos`;
}

// Arredonda para baixo: nunca promete mais do que há.
export function livreDe(usadoPercentual) { return Math.max(0, Math.floor(100 - usadoPercentual + 1e-9)); }

export function nivelUso(livre) {
  if (!Number.isFinite(livre)) return 'desconhecido';
  if (livre <= 0) return 'esgotado';
  if (livre < 10) return 'perto';
  if (livre < 20) return 'atencao';
  return 'normal';
}

// Cada limite: { usadoPercentual 0-100, janelaMinutos, renovaEm ISO ou nulo }. Limite inválido é descartado; os outros ficam.
export function normalizarLimites(limites, lidoEm = new Date().toISOString()) {
  if (!Array.isArray(limites)) return usoNaoInformado(lidoEm);
  const validos = [];
  for (const limite of limites) {
    if (!limite || !Number.isFinite(limite.usadoPercentual) || limite.usadoPercentual < 0 || limite.usadoPercentual > 100 || !Number.isInteger(limite.janelaMinutos) || limite.janelaMinutos <= 0) continue;
    if (limite.renovaEm != null && !Number.isFinite(Date.parse(limite.renovaEm))) continue;
    if (validos.some(item => item.janelaMinutos === limite.janelaMinutos)) continue;
    validos.push({ usadoPercentual: limite.usadoPercentual, janelaMinutos: limite.janelaMinutos, renovaEm: limite.renovaEm == null ? null : new Date(limite.renovaEm).toISOString(), lidoEm });
  }
  if (!validos.length) return usoNaoInformado(lidoEm);
  return { estado: 'informado', limites: validos.sort((a, b) => a.janelaMinutos - b.janelaMinutos), lidoEm };
}

// Formato único que a tela lê: as janelas padrão sempre aparecem, na mesma ordem, marcadas quando faltam.
export function apresentarUso(uso, agora = Date.now()) {
  const limites = Array.isArray(uso?.limites) ? uso.limites : [];
  const minutos = [...new Set([...JANELAS_PADRAO, ...limites.map(limite => limite.janelaMinutos)])].sort((a, b) => a - b);
  const janelas = minutos.map(janelaMinutos => {
    const base = { minutos: janelaMinutos, nome: nomeJanela(janelaMinutos), livre: null, renovaEm: null, nivel: 'desconhecido' };
    const limite = limites.find(item => item.janelaMinutos === janelaMinutos);
    if (!limite) return { ...base, estado: 'não informado' };
    if (limite.renovaEm && Date.parse(limite.renovaEm) <= agora) return { ...base, estado: 'atualize para ver' };
    const livre = livreDe(limite.usadoPercentual);
    return { ...base, estado: 'informado', livre, renovaEm: limite.renovaEm, nivel: nivelUso(livre) };
  });
  const informadas = janelas.filter(janela => janela.livre !== null);
  const apertada = informadas.reduce((menor, janela) => (menor && menor.livre <= janela.livre ? menor : janela), null);
  return {
    estado: apertada ? 'informado' : limites.length ? 'atualize para ver' : 'não informado',
    lidoEm: uso?.lidoEm ?? null,
    limites,
    janelas,
    apertada: apertada?.minutos ?? null,
    restantePercentual: apertada?.livre ?? null,
    renovaEm: apertada?.renovaEm ?? null,
    nivel: apertada?.nivel ?? 'desconhecido'
  };
}

export function criarCacheUso(carregar, agora = Date.now) {
  let ultima = -Infinity;
  let valor = usoNaoInformado();
  let pendente;
  return {
    ver() { return apresentarUso(valor, agora()); },
    // Eventos das respostas trazem um limite por vez: atualiza só as janelas recebidas, sem apagar as outras.
    guardar(novo) {
      if (!novo?.limites?.length) return;
      const outros = valor.limites.filter(limite => !novo.limites.some(item => item.janelaMinutos === limite.janelaMinutos));
      valor = { estado: 'informado', limites: [...outros, ...novo.limites].sort((a, b) => a.janelaMinutos - b.janelaMinutos), lidoEm: novo.lidoEm ?? valor.lidoEm };
    },
    async ler() {
      if (pendente) { await pendente; return apresentarUso(valor, agora()); }
      if (agora() - ultima < 60_000) return apresentarUso(valor, agora());
      ultima = agora();
      pendente = Promise.resolve().then(carregar).then(novo => { valor = novo ?? usoNaoInformado(new Date(agora()).toISOString()); }).catch(() => { valor = usoNaoInformado(new Date(agora()).toISOString()); }).finally(() => { pendente = null; });
      await pendente;
      return apresentarUso(valor, agora());
    }
  };
}
