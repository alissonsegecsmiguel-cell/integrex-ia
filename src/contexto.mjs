export function montarContexto({ mensagens = [], pedido, semHistorico = false, quantidade = 6, limite = 12_000 }) {
  if (typeof pedido !== 'string' || !pedido.trim() || pedido.length > 50_000) throw new Error('Pedido deve ter entre 1 e 50.000 caracteres.');
  const validas = mensagens.filter(mensagem => ['usuario', 'assistente'].includes(mensagem.papel) && typeof mensagem.texto === 'string' && mensagem.final !== false && !mensagem.descartada && !mensagem.etapa).map(({ papel, texto }) => ({ papel, texto }));
  const selecionadas = semHistorico || quantidade === 0 ? [] : validas.slice(-quantidade);
  let caracteres = selecionadas.reduce((total, mensagem) => total + mensagem.texto.length, 0);
  while (caracteres > limite && selecionadas.length) caracteres -= selecionadas.shift().texto.length;
  return { mensagens: [...selecionadas, { papel: 'usuario', texto: pedido }], cortado: !semHistorico && selecionadas.length < validas.length, caracteresHistorico: caracteres };
}

export function montarEntrada(instrucoes, mensagens, base = '', tom = '') {
  const agente = instrucoes ? `\n\n[Instruções do agente]\n${instrucoes}\n[Fim das instruções do agente]` : '';
  const conversa = mensagens.map(mensagem => `[${mensagem.papel === 'usuario' ? 'Pedido' : 'Resposta anterior'}]\n${mensagem.texto}`).join('\n\n');
  // Ordem estável para o cache: base, tom (bloco pronto, muda só quando o Alisson edita), agente e, por fim, a conversa.
  const bloco = tom ? `\n\n${tom}` : '';
  return `${base}${bloco}${agente}\n\n${conversa}`.trim();
}
