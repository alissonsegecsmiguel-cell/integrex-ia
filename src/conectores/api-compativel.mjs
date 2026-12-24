// Conector genérico para serviços e modelos locais no formato da API da OpenAI (/chat/completions), com o fetch do Node.
// A chave fica só numa variável de ambiente do Windows: o arquivo guarda o nome dela, nunca o valor.
import { erroPadrao } from '../erros.mjs';
import { usoNaoInformado } from '../uso.mjs';
import { validarId } from '../dados.mjs';
import { blocoTom } from '../tom.mjs';
import { instrucaoBase } from './comum.mjs';
import { linhaAgora } from '../contexto.mjs';
// Parte fixa primeiro (base, tom, agente: o agente vale mais que o tom); a data vai junto do pedido.
const sistema = (instrucoes, tom) => [instrucaoBase, blocoTom(tom), instrucoes].filter(Boolean).join('\n\n');

const local = endereco => { try { return ['127.0.0.1', 'localhost', '[::1]'].includes(new URL(endereco).hostname); } catch { return false; } };

// Confere a definição de dados/ias.json. Endereço de fora só com https; modelo no computador em 127.0.0.1, sem chave.
export function validarIa(definicao) {
  const falha = mensagem => { throw Object.assign(new Error(mensagem), { status: 400 }); };
  if (!definicao || typeof definicao !== 'object') falha('IA inválida.');
  validarId(definicao.id);
  if (['claude', 'codex'].includes(definicao.id)) falha('Esse identificador já é usado.');
  if (typeof definicao.nome !== 'string' || !definicao.nome.trim() || definicao.nome.length > 40) falha('Nome da IA inválido.');
  if (typeof definicao.modelo !== 'string' || !definicao.modelo.trim() || definicao.modelo.length > 100) falha('Modelo inválido.');
  let url;
  try { url = new URL(definicao.endereco); } catch { falha('Endereço inválido.'); }
  const ehLocal = local(definicao.endereco);
  if (!ehLocal && url.protocol !== 'https:') falha('Endereço de fora precisa começar com https.');
  if (url.username || url.password) falha('Não coloque usuário ou senha no endereço; use a variável de ambiente.');
  if (!ehLocal && !/^[A-Z][A-Z0-9_]{2,63}$/.test(definicao.variavelChave ?? '')) falha('Informe o nome da variável de ambiente com a chave (só letras maiúsculas, números e _).');
  return { id: definicao.id, nome: definicao.nome.trim(), endereco: url.href.replace(/\/+$/, ''), modelo: definicao.modelo.trim(), variavelChave: ehLocal ? (definicao.variavelChave || null) : definicao.variavelChave, local: ehLocal, pago: !ehLocal, ligado: definicao.ligado === true, limiteDiario: Number.isInteger(definicao.limiteDiario) ? definicao.limiteDiario : null };
}

export function criarApiCompativel(definicao, { buscar = fetch, ambiente = process.env, contarPedido = async () => true } = {}) {
  const ia = validarIa(definicao);
  const chave = () => (ia.variavelChave ? ambiente[ia.variavelChave] : null) || null;
  const situacao = async () => {
    if (ia.pago && !chave()) return { pronta: false, erro: { codigo: 'sem_chave', mensagem: `A variável de ambiente ${ia.variavelChave} não está definida no Windows. Crie a variável com a chave e reabra o INTEGREX.IA.` } };
    return { pronta: true };
  };
  return {
    id: ia.id, nome: ia.nome, tipo: ia.local ? 'local' : 'pago', cobranca: ia.local ? 'No computador, sem custo' : 'Cobrança por uso, fora dos planos', modeloPadrao: ia.modelo,
    situacao,
    async *responder({ instrucoes, mensagens, modelo, sinal, tom, agora }) {
      const status = await situacao();
      if (!status.pronta) { yield { tipo: 'erro', erro: status.erro }; return; }
      if (!await contarPedido(ia)) { yield { tipo: 'erro', erro: { codigo: 'limite_diario', mensagem: `O teto de pedidos por dia de ${ia.nome} foi atingido. Ele volta amanhã; mude o teto em Outras IAs.` } }; return; }
      const corpo = { model: modelo || ia.modelo, stream: false, messages: [...(sistema(instrucoes, tom) ? [{ role: 'system', content: sistema(instrucoes, tom) }] : []), ...mensagens.map((mensagem, indice) => ({ role: mensagem.papel === 'usuario' ? 'user' : 'assistant', content: indice === mensagens.length - 1 ? linhaAgora(agora) + '\n\n' + mensagem.texto : mensagem.texto }))] };
      let resposta;
      try {
        // Redirecionamento nunca é seguido: a chave não pode ir para outro endereço.
        resposta = await buscar(ia.endereco + '/chat/completions', { method: 'POST', redirect: 'manual', signal: sinal, headers: { 'content-type': 'application/json', ...(chave() ? { authorization: 'Bearer ' + chave() } : {}) }, body: JSON.stringify(corpo) });
      } catch (erro) { yield { tipo: 'erro', erro: sinal?.aborted ? erroPadrao('cancelado') : { codigo: 'sem_conexao', mensagem: `Não foi possível falar com ${ia.nome}. Confira o endereço e a internet${ia.local ? ' e se o programa local está aberto' : ''}.` } }; return; }
      if (resposta.status >= 300 && resposta.status < 400) { yield { tipo: 'erro', erro: { codigo: 'redirecionado', mensagem: `${ia.nome} pediu para ir a outro endereço. Por segurança, a chave não foi enviada. Confira o endereço.` } }; return; }
      if (resposta.status === 401 || resposta.status === 403) { yield { tipo: 'erro', erro: { codigo: 'chave_recusada', mensagem: `${ia.nome} recusou a chave. Confira a variável ${ia.variavelChave ?? ''}.` } }; return; }
      if (resposta.status === 429) { yield { tipo: 'erro', erro: { codigo: 'limite_plano', mensagem: `${ia.nome} está sem limite agora. Tente mais tarde.` } }; return; }
      if (!resposta.ok) { yield { tipo: 'erro', erro: { codigo: 'falha_processo', mensagem: `${ia.nome} respondeu com erro ${resposta.status}. Tente de novo.` } }; return; }
      let dados;
      try { dados = await resposta.json(); } catch { yield { tipo: 'erro', erro: erroPadrao('resposta_vazia') }; return; }
      const texto = dados?.choices?.[0]?.message?.content;
      if (typeof texto !== 'string' || !texto.trim()) { yield { tipo: 'erro', erro: erroPadrao('resposta_vazia') }; return; }
      yield { tipo: 'texto', texto };
      yield { tipo: 'final', texto, tokens: dados.usage ? { entrada: dados.usage.prompt_tokens ?? null, saida: dados.usage.completion_tokens ?? null } : null };
    },
    async uso() { return usoNaoInformado(); },
    usoAtual() { return usoNaoInformado(); },
    // Teste sem gastar: a IA local responde à lista de modelos; a paga só tem a configuração conferida, sem chamada.
    async testar() {
      const status = await situacao();
      if (!status.pronta) return { ok: false, mensagem: status.erro.mensagem };
      if (ia.pago) return { ok: true, mensagem: 'Configuração conferida, sem chamada paga. O primeiro pedido confirma a chave.' };
      try { const resposta = await buscar(ia.endereco + '/models', { redirect: 'manual', signal: AbortSignal.timeout(5000) }); return resposta.ok ? { ok: true, mensagem: `${ia.nome} respondeu no computador.` } : { ok: false, mensagem: `${ia.nome} respondeu com erro ${resposta.status}.` }; }
      catch { return { ok: false, mensagem: `${ia.nome} não respondeu. Confira se o programa está aberto em ${ia.endereco}.` }; }
    }
  };
}
