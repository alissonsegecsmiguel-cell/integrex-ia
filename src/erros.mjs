import { stripVTControlCharacters } from 'node:util';

const mensagens = {
  programa_ausente: 'Programa não encontrado. Instale o programa oficial e abra o sistema novamente.',
  login_vencido: 'O login venceu ou não foi encontrado. Entre novamente pelo seu plano no programa oficial.',
  chave_api: 'O programa está usando chave de API. Entre pelo seu plano no programa oficial; esta IA está bloqueada.',
  limite_plano: 'O limite do plano foi atingido. Aguarde a renovação ou escolha outra IA.',
  sem_internet: 'Não foi possível conectar. Confira a internet e tente novamente.',
  tempo_esgotado: 'O tempo de espera terminou. Tente um pedido menor ou escolha outra IA.',
  cancelado: 'Pedido cancelado. Você pode enviar outro pedido.',
  resposta_vazia: 'O programa não devolveu texto. Tente novamente ou confira o programa oficial.',
  modelo_indisponivel: 'Modelo não disponível neste plano. Escolha outro modelo nas configurações e confira o acesso pelo programa oficial.',
  programa_desatualizado: 'Programa desatualizado. Atualize o programa oficial manualmente e confira novamente antes de enviar.',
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
  if (/update.*codex|upgrade.*codex|codex.*(?:outdated|update required)|newer version|requires?.*(?:cli|codex).*version|unexpected argument|unknown (?:option|argument)/i.test(texto)) return erroPadrao('programa_desatualizado');
  if (/(?:model[^\n]{0,160}(?:not (?:available|supported|found)|does not exist|unsupported|unavailable|cannot be used)|(?:unsupported|unavailable|not supported)[^\n]{0,80}model)/i.test(texto)) return erroPadrao('modelo_indisponivel');
  if (/usage.?limit|rate.?limit|hit your limit|quota|limit.?reached|429/i.test(texto)) return erroPadrao('limite_plano');
  if (/not.?logged|unauthorized|authentication|token.?expired|401|login/i.test(texto)) return erroPadrao('login_vencido');
  if (/ECONN|ENOTFOUND|ETIMEDOUT|network|internet|connection|fetch failed|error sending request/i.test(texto)) return erroPadrao('sem_internet');
  return erroPadrao('falha_processo');
}

export function resumirDiagnostico(texto) {
  return stripVTControlCharacters(String(texto))
    .replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, '[e-mail removido]')
    .replace(/\b(?:Bearer\s+\S+|sk-[\w-]+|eyJ[\w-]+\.[\w-]+\.[\w-]+)\b/gi, '[segredo removido]')
    .replace(/\b(?:[\w-]*(?:token|api[_-]?key|auth[_-]?code|device[_-]?code|verification[_-]?code)|authorization|code|codigo|código)\s*[=:]\s*["']?[^\s,;"'}]+/gi, '[código removido]')
    .replace(/\b(?:(?:verification|device|authentication|login)\s+)?(?:code|código|codigo)\s+(?:is\s+|é\s+)?[A-Z0-9]{4,}(?:-[A-Z0-9]{4,})*\b/gi, '[código removido]')
    .replace(/\b[A-Z0-9]{4}(?:-[A-Z0-9]{4})+\b/g, '[código removido]')
    .replace(/\b[\da-f]{16,}\b|\b\d{6,}\b/gi, '[código removido]')
    .replace(/\b[A-Z0-9_-]{24,}\b/gi, '[segredo removido]')
    .replace(/(?:[A-Z]:\\Users\\|\/Users\/|\/home\/)[^\s\\/]+/gi, '[pasta pessoal removida]')
    .replace(/\s+/g, ' ').trim().slice(0, 300);
}
