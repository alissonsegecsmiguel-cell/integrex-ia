const mensagens = {
  programa_ausente: 'Programa não encontrado. Instale o programa oficial e abra o sistema novamente.',
  login_vencido: 'O login venceu ou não foi encontrado. Entre novamente pelo seu plano no programa oficial.',
  chave_api: 'O programa está usando chave de API. Entre pelo seu plano no programa oficial; esta IA está bloqueada.',
  limite_plano: 'O limite do plano foi atingido. Aguarde a renovação ou escolha outra IA.',
  sem_internet: 'Não foi possível conectar. Confira a internet e tente novamente.',
  tempo_esgotado: 'O tempo de espera terminou. Tente um pedido menor ou escolha outra IA.',
  cancelado: 'Pedido cancelado. Você pode enviar outro pedido.',
  resposta_vazia: 'O programa não devolveu texto. Tente novamente ou confira o programa oficial.',
  falha_gravacao: 'Não foi possível salvar a resposta. Confira o espaço livre e copie o texto antes de fechar a janela.',
  saida_excessiva: 'A resposta passou do limite de tamanho. Peça uma resposta menor.',
  saida_invalida: 'O programa devolveu um formato inesperado. Confira a versão do programa oficial.',
  falha_processo: 'O programa não conseguiu responder. Confira o programa oficial e tente novamente.',
  pedido_invalido: 'O pedido não é válido. Confira os campos e tente novamente.'
};

export function erroPadrao(codigo) {
  return { codigo: mensagens[codigo] ? codigo : 'falha_processo', mensagem: mensagens[codigo] ?? mensagens.falha_processo };
}

export function classificarErro(texto = '', motivo) {
  if (motivo && motivo !== 'concluido') return erroPadrao(motivo);
  if (/api.?key|api authentication/i.test(texto)) return erroPadrao('chave_api');
  if (/usage.?limit|rate.?limit|hit your limit|quota|limit.?reached|429/i.test(texto)) return erroPadrao('limite_plano');
  if (/not.?logged|unauthorized|authentication|token.?expired|401|login/i.test(texto)) return erroPadrao('login_vencido');
  if (/ECONN|ENOTFOUND|ETIMEDOUT|network|internet|connection|fetch failed|error sending request/i.test(texto)) return erroPadrao('sem_internet');
  return erroPadrao('falha_processo');
}
