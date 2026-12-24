// Tela "Agentes de fora" (tarefa 07): ligar e desligar tudo, criar agente com senha mostrada uma vez, registro de uso.
import { nodo, textoBotao, avisar, dialogo, campo, copiar } from './ui.mjs';

export async function abrirExternos({ api, origem }) {
  const { corpo } = dialogo('Agentes de fora', origem, 'ix-uso-painel');
  const falha = nodo('p', 'ix-aviso ix-aviso--erro'); falha.hidden = true; falha.setAttribute('role', 'alert');
  const tentar = acao => async alvo => { try { await acao(alvo); } catch (problema) { falha.textContent = problema.message; falha.hidden = false; } };

  function desenhar(estado, senhaNova = null) {
    const partes = [nodo('p', '', 'Outro programa deste computador (Claude Code, Codex ou outro com MCP) pode mandar pedidos ao INTEGREX.IA e receber a resposta. Só neste computador, com senha por agente, limite por dia, um pedido por vez e pausa quando o uso restante fica abaixo de 20%. O agente de fora não lê suas conversas, configurações nem agentes.'),
      nodo('p', 'ix-aviso', 'Uso pessoal. Antes de deixar outra pessoa ou um serviço público usar seus planos por aqui, confira os termos da Anthropic e da OpenAI.'), falha];
    const linhaLigar = nodo('div', 'ix-dev-acoes');
    linhaLigar.append(nodo('span', '', estado.ligado ? 'Entrada ligada.' : 'Entrada desligada.'), estado.ligado ? textoBotao('Desligar tudo', tentar(async () => desenhar(await api('externos/ligar', 'POST', { ligado: false })))) : textoBotao('Ligar a entrada', tentar(async () => desenhar(await api('externos/ligar', 'POST', { ligado: true })))));
    partes.push(linhaLigar);
    if (senhaNova) {
      const caixaSenha = nodo('div', 'ix-email-item');
      caixaSenha.append(nodo('p', '', 'Senha do agente, mostrada só agora. Guarde e configure no programa:'), nodo('pre', 'ix-codigo', senhaNova),
        nodo('p', 'ix-secundario', 'No Claude Code: claude mcp add integrex --env INTEGREX_SENHA=<senha> -- node "<pasta do INTEGREX.IA>\\scripts\\mcp-integrex.mjs". Detalhes no README.'),
        textoBotao('Copiar senha', () => copiar(senhaNova)));
      partes.push(caixaSenha);
    }
    const nome = campo('Nome do agente novo'); nome.controle.maxLength = 40;
    const limite = campo('Pedidos por dia', 'number', '20'); limite.controle.min = '1'; limite.controle.max = '500';
    partes.push(nodo('h3', '', 'Agentes'));
    for (const agente of estado.agentes) {
      const bloco = nodo('div', 'ix-email-item');
      bloco.append(nodo('p', '', agente.nome + ' · ' + agente.usadosHoje + ' de ' + agente.limiteDiario + ' pedidos hoje'), textoBotao('Remover', tentar(async () => desenhar(await api('externos/remover', 'POST', { id: agente.id })))));
      partes.push(bloco);
    }
    partes.push(nome.grupo, limite.grupo, textoBotao('Criar agente', tentar(async () => { const resultado = await api('externos/agente', 'POST', { nome: nome.controle.value.trim(), limiteDiario: Number(limite.controle.value) }); desenhar(resultado, resultado.senha); avisar('Agente criado. Copie a senha agora.'); })));
    partes.push(nodo('h3', '', 'Pedidos recebidos'));
    if (!estado.registro.length) partes.push(nodo('p', 'ix-secundario', 'Nenhum pedido ainda.'));
    else {
      const area = nodo('div', 'ix-uso-area'); area.tabIndex = 0; area.setAttribute('aria-label', 'Pedidos recebidos');
      const tabela = nodo('table', 'ix-uso-tabela'); const topo = nodo('tr');
      for (const titulo of ['Quem', 'Quando', 'IA', 'Tokens', 'Situação']) { const celula = nodo('th', '', titulo); celula.scope = 'col'; topo.append(celula); }
      const cabecalho = nodo('thead'); cabecalho.append(topo); const corpoTabela = nodo('tbody');
      for (const item of estado.registro) { const linha = nodo('tr'); for (const valor of [item.agente, new Date(item.em).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' }), item.ia, item.tokens ? ((item.tokens.entrada ?? 0) + (item.tokens.saida ?? 0)).toLocaleString('pt-BR') : 'não informado', item.situacao]) linha.append(nodo('td', '', String(valor))); corpoTabela.append(linha); }
      tabela.append(cabecalho, corpoTabela); area.append(tabela); partes.push(area);
    }
    corpo.replaceChildren(...partes);
  }
  try { desenhar(await api('externos')); } catch (problema) { corpo.replaceChildren(nodo('p', 'ix-aviso ix-aviso--erro', problema.message)); }
}
