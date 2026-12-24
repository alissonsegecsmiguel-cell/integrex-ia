export function montarContexto({ mensagens = [], pedido, semHistorico = false, quantidade = 6, limite = 12_000 }) {
  if (typeof pedido !== 'string' || !pedido.trim() || pedido.length > 50_000) throw new Error('Pedido deve ter entre 1 e 50.000 caracteres.');
  // Pedidos de troca de IA (comando) e respostas do próprio sistema não vão para as IAs.
  const validas = mensagens.filter(mensagem => ['usuario', 'assistente'].includes(mensagem.papel) && typeof mensagem.texto === 'string' && mensagem.final !== false && !mensagem.descartada && !mensagem.etapa && !mensagem.comando && !mensagem.sistema).map(({ papel, texto }) => ({ papel, texto }));
  const selecionadas = semHistorico || quantidade === 0 ? [] : validas.slice(-quantidade);
  let caracteres = selecionadas.reduce((total, mensagem) => total + mensagem.texto.length, 0);
  while (caracteres > limite && selecionadas.length) caracteres -= selecionadas.shift().texto.length;
  return { mensagens: [...selecionadas, { papel: 'usuario', texto: pedido }], cortado: !semHistorico && selecionadas.length < validas.length, caracteresHistorico: caracteres };
}

// Linha da situação (tarefa 11g), montada na hora com o relógio e o fuso do computador. Vai junto do pedido, depois da parte fixa.
export function linhaAgora(data = new Date(), fuso) {
  const partes = Object.fromEntries(new Intl.DateTimeFormat('pt-BR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit', hourCycle: 'h23', ...(fuso ? { timeZone: fuso } : {}) }).formatToParts(data).map(parte => [parte.type, parte.value]));
  return `Agora: ${partes.weekday}, ${partes.day} de ${partes.month} de ${partes.year}, ${partes.hour}:${partes.minute} (horário do computador).`;
}

export function montarEntrada(instrucoes, mensagens, base = '', tom = '', agora = '') {
  const agente = instrucoes ? `\n\n[Instruções do agente]\n${instrucoes}\n[Fim das instruções do agente]` : '';
  const blocos = mensagens.map(mensagem => `[${mensagem.papel === 'usuario' ? 'Pedido' : 'Resposta anterior'}]\n${mensagem.texto}`);
  // A data entra logo antes do pedido atual: o começo (base, tom, agente, histórico) continua igual e o cache reaproveita.
  if (agora && blocos.length) blocos.splice(blocos.length - 1, 0, agora);
  const conversa = blocos.join('\n\n');
  // Ordem estável para o cache: base, tom (bloco pronto, muda só quando o Alisson edita), agente e, por fim, a conversa.
  const bloco = tom ? `\n\n${tom}` : '';
  return `${base}${bloco}${agente}\n\n${conversa}`.trim();
}
