// Tela de arquivos e pastas (tarefa 08a): pastas liberadas, criar pelo chat, organizar com antes e depois, Desfazer.
// Só nós do DOM e o design system. Nenhuma operação começa sem a mensagem do Alisson na tela.
import { nodo, textoBotao, avisar, dialogo, campo } from './ui.mjs';

export function criarArquivosTela({ estado, api, aoVer }) {
  let config = null;

  async function carregar() { config = await api('arquivos/config'); return config; }

  async function configurarPastas(origem, { primeira = false } = {}) {
    const atual = await carregar();
    const { caixa, corpo } = dialogo('Pastas que o INTEGREX.IA pode usar', origem);
    corpo.append(nodo('p', '', 'O sistema só cria e organiza arquivos nas pastas marcadas. Nunca apaga arquivos seus. Windows, programas, AppData, senhas e a pasta do próprio sistema nunca podem ser liberadas.'));
    const lista = nodo('div', 'ix-pilha');
    const mesmo = (a, b) => a.toLowerCase().replace(/[\\/]+$/, '') === b.toLowerCase().replace(/[\\/]+$/, '');
    const dentro = (base, alvo) => { const a = base.toLowerCase().replace(/[\\/]+$/, ''); const b = alvo.toLowerCase().replace(/[\\/]+$/, ''); return b === a || b.startsWith(a + '\\') || b.startsWith(a + '/'); };
    // Sugestões aparecem sempre; desmarcadas quando ainda não liberadas.
    const opcoes = [...atual.liberadas.map(item => ({ ...item, marcada: true })), ...atual.sugestoes.filter(sugestao => !atual.liberadas.some(item => mesmo(item.caminho, sugestao.caminho))).map(item => ({ ...item, marcada: false }))];
    const desenhar = () => lista.replaceChildren(...opcoes.map(opcao => {
      const rotulo = nodo('label', 'ix-campo-linha');
      const marca = nodo('input'); marca.type = 'checkbox'; marca.checked = opcao.marcada;
      marca.addEventListener('change', () => { opcao.marcada = marca.checked; });
      rotulo.append(marca, nodo('span', '', opcao.nome + ' — ' + opcao.caminho + (opcao.sincronizada ? ' · sincronizada com a nuvem' : '')));
      return rotulo;
    }));
    desenhar();
    const falha = nodo('p', 'ix-aviso ix-aviso--erro'); falha.hidden = true; falha.setAttribute('role', 'alert');
    const nota = nodo('p', 'ix-aviso'); nota.hidden = true; nota.setAttribute('role', 'status');
    const mostrar = (elemento, texto) => { falha.hidden = true; nota.hidden = true; if (texto) { elemento.textContent = texto; elemento.hidden = false; } };
    // Pasta repetida ou dentro de outra da lista: avisa e não duplica.
    const acrescentar = escolha => {
      const conflito = opcoes.find(opcao => dentro(opcao.caminho, escolha.caminho) || dentro(escolha.caminho, opcao.caminho));
      if (conflito) { if (mesmo(conflito.caminho, escolha.caminho)) { conflito.marcada = true; desenhar(); return mostrar(nota, 'Essa pasta já está na lista; ficou marcada.'); } return mostrar(falha, 'Essa pasta está dentro de outra da lista, ou contém uma (' + conflito.caminho + '). Deixe só uma das duas.'); }
      opcoes.push({ nome: escolha.caminho.split(/[\\/]/).filter(Boolean).at(-1), caminho: escolha.caminho, sincronizada: escolha.sincronizada, marcada: true }); desenhar();
      mostrar(nota, 'Pasta acrescentada. Clique em Salvar pastas para confirmar.' + (escolha.sincronizada ? ' Ela é sincronizada com a nuvem.' : ''));
    };
    const espera = nodo('div', 'ix-dev-acoes'); espera.hidden = true;
    const cancelar = textoBotao('Cancelar', () => api('arquivos/escolher-pasta/cancelar', 'POST', {}));
    espera.append(nodo('span', '', 'Escolha a pasta na janela do Windows.'), cancelar);
    const adicionar = textoBotao('Adicionar pasta', async alvo => {
      alvo.disabled = true; espera.hidden = false; mostrar(nota, '');
      try {
        const escolha = await api('arquivos/escolher-pasta', 'POST', {});
        if (escolha.estado === 'escolhida') acrescentar(escolha);
        else if (escolha.estado === 'cancelada') mostrar(nota, 'Nenhuma pasta escolhida.');
        else if (escolha.estado === 'proibida') mostrar(falha, escolha.mensagem);
        else mostrar(falha, escolha.mensagem ?? 'A janela de escolha não abriu. Cole o caminho no campo abaixo.');
      } catch (problema) { mostrar(falha, problema.message); }
      finally { alvo.disabled = false; espera.hidden = true; }
    });
    // Alternativa sempre visível: colar o caminho (aceita aspas, como o "Copiar como caminho" do Windows).
    const colado = campo('ou cole o caminho da pasta'); colado.controle.placeholder = 'C:\\Users\\voce\\Documentos\\Clientes';
    const usarColado = textoBotao('Adicionar este caminho', async () => {
      try { const escolha = await api('arquivos/validar-pasta', 'POST', { caminho: colado.controle.value }); acrescentar(escolha); colado.controle.value = ''; }
      catch (problema) { mostrar(falha, problema.message); }
    });
    const mostrarAntes = nodo('label', 'ix-campo-linha');
    const marcaMostrar = nodo('input'); marcaMostrar.type = 'checkbox'; marcaMostrar.checked = atual.mostrarAntes !== false;
    mostrarAntes.append(marcaMostrar, nodo('span', '', 'Mostrar o antes e depois antes de organizar uma pasta'));
    let salvo = false;
    corpo.append(lista, adicionar, espera, colado.grupo, usarColado, mostrarAntes, falha, nota, textoBotao('Salvar pastas', async () => {
      try {
        config = await api('arquivos/config', 'POST', { liberadas: opcoes.filter(opcao => opcao.marcada).map(({ nome, caminho }) => ({ nome, caminho })), mostrarAntes: marcaMostrar.checked });
        config.configurado = true; salvo = true; caixa.close(); avisar('Pastas salvas. O sistema não pergunta de novo; mude aqui quando quiser.');
      } catch (problema) { mostrar(falha, problema.message); }
    }));
    const recentes = (atual.recentes ?? []).filter(item => ['concluida', 'desfeita em parte'].includes(item.estado));
    if (recentes.length) {
      corpo.append(nodo('h3', '', 'Operações recentes'));
      for (const item of recentes) corpo.append(textoBotao('Desfazer ' + (item.tipo === 'criar' ? 'criação' : 'organização') + ' de ' + new Date(item.criadaEm).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' }), async alvo => { alvo.disabled = true; const resultado = await api('arquivos/desfazer', 'POST', { id: item.id }); avisar(textoDesfeito(resultado)); }));
    }
    // Na primeira vez, fechar sem salvar grava "nenhuma pasta": o sistema não pergunta de novo.
    caixa.addEventListener('close', () => { if (seletorAberto(espera)) void api('arquivos/escolher-pasta/cancelar', 'POST', {}).catch(() => {}); if (primeira && !salvo) void api('arquivos/config', 'POST', { liberadas: [], mostrarAntes: true }).then(valor => { config = { ...valor, configurado: true }; }).catch(() => {}); }, { once: true });
  }
  const seletorAberto = espera => !espera.hidden;

  const textoDesfeito = resultado => resultado.desfeitos + (resultado.desfeitos === 1 ? ' item voltou ao lugar.' : ' itens voltaram ao lugar.') + (resultado.mantidos.length ? ' ' + resultado.mantidos.length + ' ficaram onde estão porque mudaram depois ou estão em uso.' : '');

  // Ao abrir: escolha das pastas na primeira vez e operação interrompida, com terminar ou desfazer.
  async function aoAbrir() {
    try { await carregar(); } catch { return; }
    if (!config.configurado) return configurarPastas(null, { primeira: true });
    for (const pendente of config.pendentes ?? []) {
      const { caixa, corpo } = dialogo('Operação interrompida');
      corpo.append(nodo('p', '', 'Uma ' + (pendente.tipo === 'criar' ? 'criação de arquivos' : 'organização de pasta') + ' de ' + new Date(pendente.criadaEm).toLocaleString('pt-BR') + ' não terminou. Nenhum arquivo foi apagado.'),
        textoBotao('Terminar', async () => { const resultado = await api('arquivos/terminar', 'POST', { id: pendente.id }); caixa.close(); avisar('Terminado: ' + resultado.feitos + ' itens movidos.'); }),
        textoBotao('Desfazer', async () => { const resultado = await api('arquivos/desfazer', 'POST', { id: pendente.id }); caixa.close(); avisar(textoDesfeito(resultado)); }));
    }
  }

  async function exigirPastas() {
    const atual = config ?? await carregar();
    if (!atual.liberadas.length) { await configurarPastas(null); throw new Error('Escolha ao menos uma pasta para o INTEGREX.IA usar e peça de novo.'); }
    return atual;
  }

  // Depois da resposta da IA: o sistema grava os arquivos do formato combinado, direto, sem confirmação.
  async function criarDaResposta(texto, mensagem, conversaId, { substituir } = {}) {
    await exigirPastas();
    const resultado = await api('arquivos/criar', 'POST', { texto, conversaId, respostaId: mensagem?.id, ...(substituir ? { substituir } : {}) });
    if (substituir) { avisar('Arquivo alterado. A versão anterior foi guardada ao lado, com "(anterior)" no nome.'); return resultado; }
    avisar(resultado.itens.length + (resultado.itens.length === 1 ? ' arquivo criado em ' : ' arquivos criados em ') + resultado.itens[0].pasta + (resultado.sincronizada ? '. A pasta é sincronizada com a nuvem.' : '.'));
    return resultado;
  }

  function detalhes(mensagem) {
    const area = nodo('div');
    const info = nodo('ul', 'ix-dev-info');
    const acoes = nodo('div', 'ix-dev-acoes');
    for (const item of mensagem.arquivos.itens) info.append(nodo('li', '', item.nome + ' — ' + item.pasta));
    if (aoVer) acoes.append(textoBotao('Ver aqui', () => aoVer(mensagem.arquivos.operacao)));
    acoes.append(textoBotao('Abrir', () => api('arquivos/abrir', 'POST', { operacao: mensagem.arquivos.operacao, indice: 0, alvo: 'arquivo' }).then(() => avisar('Arquivo aberto.'))),
      textoBotao('Abrir pasta', () => api('arquivos/abrir', 'POST', { operacao: mensagem.arquivos.operacao, indice: 0, alvo: 'pasta' }).then(() => avisar('Pasta aberta.'))),
      textoBotao('Desfazer', async alvo => { alvo.disabled = true; const resultado = await api('arquivos/desfazer', 'POST', { id: mensagem.arquivos.operacao }); avisar(textoDesfeito(resultado).replace('voltaram ao lugar', 'foram para a Lixeira').replace('voltou ao lugar', 'foi para a Lixeira')); }));
    area.append(info, acoes);
    return area;
  }

  // Organizar: escolhe a pasta pelo nome citado (ou pergunta), pede o plano e mostra o antes e depois.
  async function organizarPasta(texto) {
    const atual = await exigirPastas();
    const normal = valor => valor.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
    // Nome depois de "pasta" ("organize a pasta Teste", "minha pasta Downloads"); o servidor acha a pasta ou pede escolha.
    const nome = (/\bpasta\s+(?:d[oa]s?\s+)?([^,.;!?]+)/i.exec(texto)?.[1] ?? '').trim();
    const escolherEntre = caminhos => new Promise(concluir => {
      const { caixa, corpo } = dialogo('Qual pasta organizar?');
      for (const caminho of caminhos) corpo.append(textoBotao(caminho, () => { caixa.close(); concluir(caminho); }));
      caixa.addEventListener('close', () => concluir(null), { once: true });
    });
    avisar('Preparando o plano: só nomes, tipos, tamanhos e datas vão para a IA.');
    let plano = await api('arquivos/organizar/plano', 'POST', nome ? { nome, pedido: texto } : { pasta: await escolherEntre(atual.liberadas.map(item => item.caminho)), pedido: texto });
    if (plano.escolher) { const pasta = await escolherEntre(plano.escolher); if (!pasta) return; plano = await api('arquivos/organizar/plano', 'POST', { pasta, pedido: texto }); }
    const executar = async () => {
      const resultado = await api('arquivos/organizar/executar', 'POST', { id: plano.id });
      const { corpo } = dialogo('Pasta organizada');
      corpo.append(nodo('p', '', resultado.movidos + ' itens movidos.' + (resultado.pulados.length ? ' ' + resultado.pulados.length + ' pulados (abertos, protegidos ou já existentes no destino).' : '')));
      for (const item of resultado.pulados.slice(0, 20)) corpo.append(nodo('p', 'ix-secundario', item.arquivo + ': ' + item.motivo));
      corpo.append(textoBotao('Desfazer', async alvo => { alvo.disabled = true; avisar(textoDesfeito(await api('arquivos/desfazer', 'POST', { id: resultado.operacao }))); }));
    };
    if (!plano.mostrarAntes) return executar();
    const { caixa, corpo } = dialogo('Organizar ' + plano.pasta);
    if (plano.sincronizada) corpo.append(nodo('p', 'ix-aviso', 'Esta pasta é sincronizada com a nuvem: a mudança também vale para a nuvem e para quem compartilha a pasta.'));
    const colunas = nodo('div', 'ix-plano');
    const antes = nodo('div'); antes.append(nodo('h3', '', 'Antes (' + plano.antes.length + ' itens)'));
    const listaAntes = nodo('ul'); for (const nome of plano.antes.slice(0, 500)) listaAntes.append(nodo('li', '', nome)); antes.append(listaAntes);
    const depois = nodo('div'); depois.append(nodo('h3', '', 'Depois (' + plano.depois.length + ' mudam de lugar)'));
    const listaDepois = nodo('ul'); for (const linha of plano.depois) listaDepois.append(nodo('li', '', linha.destino + ' / ' + linha.origem)); depois.append(listaDepois);
    colunas.append(antes, depois);
    corpo.append(colunas, nodo('p', 'ix-secundario', 'Itens fora do plano ficam onde estão. Nada é apagado, e dá para desfazer depois.'), textoBotao('Organizar', async alvo => { alvo.disabled = true; caixa.close(); await executar(); }), textoBotao('Cancelar', () => caixa.close()));
  }

  return { carregar, aoAbrir, configurarPastas, criarDaResposta, detalhes, organizarPasta };
}
