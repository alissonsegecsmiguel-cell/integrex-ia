// Tela do agente Dev: escolha do projeto, etapas em linguagem simples, relato e ações. Só nós do DOM e o design system.
import { nodo, textoBotao, avisar, dialogo, campo } from './ui.mjs';

export function criarDev({ estado, api, nomeIa, aoVer, aoAtualizar }) {
  const escolha = { projeto: null, ritmo: null };

  function agenteDev() { return estado.dev?.disponivel ? estado.agentes.find(agente => agente.id === estado.agente && agente.tipo === 'execucao') ?? null : null; }
  // Mesma regra do servidor (decidirRitmo): só o Completo escolhido ou um projeto novo com login, banco ou clientes usa 3 chamadas.
  function chamadas() { return escolha.ritmo === 'completo' ? 3 : 1; }
  function descricao() { return 'Projeto do Dev: ' + (escolha.projeto ?? 'projeto novo') + ', ritmo ' + ({ rapido: 'Rápido', completo: 'Completo' }[escolha.ritmo] ?? 'automático'); }

  // Lista com busca e os últimos usados primeiro; "Projeto novo" é o padrão.
  async function escolherProjeto(origem, aoEscolher) {
    const { caixa, corpo } = dialogo('Projeto do Dev', origem);
    const lista = await api('dev').catch(() => estado.dev);
    estado.dev = lista;
    const busca = campo('Buscar projeto', 'search'); busca.controle.placeholder = 'Nome da pasta';
    const ritmo = campo('Ritmo', 'select');
    for (const [valor, nome] of [['', 'Automático (Rápido; Completo só para projeto novo com login, banco ou clientes)'], ['rapido', 'Rápido: uma IA diagnostica, faz e confere'], ['completo', 'Completo: Claude planeja, ChatGPT executa, Claude confere']]) { const opcao = nodo('option', '', nome); opcao.value = valor; ritmo.controle.append(opcao); }
    ritmo.controle.value = escolha.ritmo ?? '';
    const itens = nodo('ul', 'ix-pilha');
    const desenhar = () => {
      const termo = busca.controle.value.trim().toLowerCase();
      const projetos = (lista.projetos ?? []).filter(projeto => projeto.nome.toLowerCase().includes(termo)).slice(0, 30);
      itens.replaceChildren(...[null, ...projetos].map(projeto => {
        const linha = nodo('li');
        const alvo = textoBotao(projeto ? projeto.nome + (projeto.usadoEm ? ' · usado em ' + new Date(projeto.usadoEm).toLocaleDateString('pt-BR') : '') : 'Projeto novo (o Dev cria a pasta)', () => {
          escolha.projeto = projeto?.nome ?? null; escolha.ritmo = ritmo.controle.value || null; caixa.close(); aoEscolher?.();
        });
        alvo.setAttribute('aria-current', String((projeto?.nome ?? null) === escolha.projeto));
        linha.append(alvo); return linha;
      }));
    };
    busca.controle.addEventListener('input', desenhar);
    corpo.append(nodo('p', 'ix-secundario', 'O Dev só altera o projeto escolhido. A pasta do INTEGREX.IA não aparece aqui.'), busca.grupo, ritmo.grupo, itens);
    desenhar(); busca.controle.focus();
  }

  function escolherEntreParecidos(nomes) {
    return new Promise(concluir => {
      const { caixa, corpo } = dialogo('Qual projeto?');
      corpo.append(nodo('p', '', 'O pedido combina com mais de um projeto. Escolha qual o Dev deve alterar.'));
      for (const nome of nomes) corpo.append(textoBotao(nome, () => { caixa.close(); concluir(nome); }));
      corpo.append(textoBotao('Criar um projeto novo', () => { caixa.close(); concluir(null); }), textoBotao('Cancelar', () => { caixa.close(); concluir(undefined); }));
      caixa.addEventListener('close', () => concluir(undefined), { once: true });
    });
  }

  // Informações do relato e botões Abrir, Abrir pasta, Desfazer e Instalar, só para o projeto daquela resposta.
  function detalhes(mensagem, aoMudar) {
    const dev = mensagem.dev;
    const area = nodo('div');
    const info = nodo('ul', 'ix-dev-info');
    const linha = (texto, nivel) => { const item = nodo('li', '', texto); if (nivel) item.dataset.nivel = nivel; info.append(item); };
    if (dev.projeto) linha('Projeto: ' + dev.projeto + (dev.tamanho && dev.tamanho !== 'existente' ? ' (estrutura ' + dev.tamanho + ')' : '') + (dev.ritmo ? ' · ritmo ' + (dev.ritmo === 'completo' ? 'Completo' : 'Rápido') : '') + (dev.segundos ? ' · ' + dev.segundos + ' s' : ''));
    for (const teste of dev.testes ?? []) linha('Teste ' + teste.nome + ': ' + (teste.ok ? 'passou' : 'falhou'), teste.ok ? null : 'erro');
    if (dev.pagina) linha('Página conferida em 1440, 1024, 760 e 390 px.');
    if (dev.commit) linha('Commit ' + dev.commit.slice(0, 7) + (dev.envio?.enviado ? ', enviado ao GitHub.' : dev.envio?.motivo === 'recusado' ? '. O envio ao GitHub foi recusado; o commit ficou só no computador.' : '. Ainda não há cópia no GitHub: só Git local.'), dev.envio?.motivo === 'recusado' ? 'atencao' : null);
    if (dev.bloqueio) linha(dev.bloqueio, 'erro');
    for (const avisoTexto of dev.avisos ?? []) linha(avisoTexto, 'atencao');
    // Gasto por IA: tokens novos (entrada não reaproveitada, cache criado e saída) separados dos reaproveitados do cache.
    const porIa = new Map();
    for (const item of dev.tokens ?? []) {
      const atual = porIa.get(item.ia) ?? { chamadas: 0, novos: 0, cache: 0 };
      const t = item.tokens ?? {};
      const cache = t.cacheLeitura ?? 0;
      const entradaNova = t.cacheCriacao !== undefined ? (t.entrada ?? 0) + (t.cacheCriacao ?? 0) : Math.max(0, (t.entrada ?? 0) - cache);
      atual.chamadas++; atual.novos += entradaNova + (t.saida ?? 0); atual.cache += cache; porIa.set(item.ia, atual);
    }
    if (porIa.size) linha('Gasto: ' + [...porIa].map(([ia, valor]) => nomeIa(ia) + ' ' + valor.chamadas + (valor.chamadas === 1 ? ' chamada' : ' chamadas') + ', ' + valor.novos.toLocaleString('pt-BR') + ' tokens novos e ' + valor.cache.toLocaleString('pt-BR') + ' do cache').join('; ') + '.');
    area.append(info);
    const acoes = nodo('div', 'ix-dev-acoes');
    if (dev.projeto && dev.pagina && aoVer) acoes.append(textoBotao('Ver aqui', () => aoVer(dev.projeto)));
    if (dev.projeto && dev.pagina) acoes.append(textoBotao('Abrir', async () => { await api('dev/abrir', 'POST', { projeto: dev.projeto, alvo: 'pagina' }); avisar('Página aberta no navegador.'); }));
    if (dev.projeto) acoes.append(textoBotao('Abrir pasta', async () => { await api('dev/abrir', 'POST', { projeto: dev.projeto, alvo: 'pasta' }); avisar('Pasta do projeto aberta.'); }));
    if (dev.projeto && dev.commit) acoes.append(textoBotao('Desfazer', async alvo => {
      alvo.disabled = true;
      try { const resultado = await api('dev/desfazer', 'POST', { projeto: dev.projeto, commit: dev.commit }); avisar('Desfeito com o commit ' + resultado.commit.slice(0, 7) + '. O histórico continua completo.'); }
      catch (problema) { alvo.disabled = false; throw problema; }
    }));
    for (const dependencia of dev.dependencias ?? []) acoes.append(textoBotao('Instalar ' + dependencia.nome, async alvo => {
      alvo.disabled = true;
      try { await api('dev/instalar', 'POST', { projeto: dev.projeto, nome: dependencia.nome }); avisar(dependencia.nome + ' instalado e salvo no Git do projeto.'); aoMudar?.(); }
      catch (problema) { alvo.disabled = false; throw problema; }
    }));
    // Depois do Rápido, conferência só se o Alisson pedir (1 chamada a mais, nunca automática).
    if (dev.projeto && dev.ritmo === 'rapido' && !dev.conferencia && !dev.erro && mensagem.id) acoes.append(textoBotao('Pedir conferência à outra IA (1 chamada)', async alvo => {
      alvo.disabled = true; avisar('Conferência pedida. A outra IA só lê o projeto.');
      try { await api('dev/conferir', 'POST', { conversaId: estado.conversa?.id, mensagemId: mensagem.id }); await aoAtualizar?.(); }
      catch (problema) { alvo.disabled = false; throw problema; }
    }));
    for (const dependencia of dev.dependencias ?? []) linha('Dependência pedida: ' + dependencia.nome + ' — ' + dependencia.motivo);
    if (acoes.childElementCount) area.append(acoes);
    return area;
  }

  return { escolha, agenteDev, chamadas, descricao, escolherProjeto, escolherEntreParecidos, detalhes };
}
