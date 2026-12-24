// Textos da leitura de uso, iguais para qualquer IA. Recebe o formato de apresentarUso (src/uso.mjs). Sem DOM: os testes usam direto.
const DIAS = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado'];
const doisDigitos = numero => String(numero).padStart(2, '0');

// Hoje: só a hora. Próximos 6 dias: dia da semana. Depois: a data. Horário do computador.
export function textoQuando(iso, agora = new Date()) {
  const data = iso ? new Date(iso) : null;
  if (!data || !Number.isFinite(data.getTime())) return null;
  const hora = doisDigitos(data.getHours()) + ':' + doisDigitos(data.getMinutes());
  const dia = valor => new Date(valor.getFullYear(), valor.getMonth(), valor.getDate()).getTime();
  const distancia = Math.round((dia(data) - dia(new Date(agora))) / 86_400_000);
  if (distancia === 0) return 'às ' + hora;
  if (distancia > 0 && distancia <= 6) return DIAS[data.getDay()] + ' às ' + hora;
  return 'em ' + doisDigitos(data.getDate()) + '/' + doisDigitos(data.getMonth() + 1) + ' às ' + hora;
}

// Texto da janela sem o nome, para as células do painel.
export function textoJanelaCurto(janela, agora = new Date()) {
  if (janela.estado === 'atualize para ver') return 'atualize para ver';
  if (janela.livre === null) return 'não informado';
  const volta = textoQuando(janela.renovaEm, agora);
  const alerta = janela.nivel === 'esgotado' ? ' (esgotado)' : janela.nivel === 'perto' ? ' (perto do fim)' : '';
  return janela.livre + '% livre' + (volta ? ', volta ' + volta : '') + alerta;
}

export function textoJanela(janela, agora = new Date()) { return janela.nome + ': ' + textoJanelaCurto(janela, agora); }

// Linhas da dica: nome da IA e uma linha por janela, na mesma ordem para todas.
export function linhasUso(nome, uso, agora = new Date()) {
  return [nome, ...(uso?.janelas ?? []).map(janela => textoJanela(janela, agora))];
}

export function textoLeitura(lidoEm, agora = new Date()) {
  const quando = textoQuando(lidoEm, agora);
  return quando ? 'lido ' + quando : 'não lido';
}

// Janela que pede destaque de cor (só a apertada, e só fora do nível normal).
export function janelaDestacada(uso) {
  return ['atencao', 'perto', 'esgotado'].includes(uso?.nivel) ? uso.apertada : null;
}
