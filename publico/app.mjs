import { nodo, svg, icone, botao, textoBotao, nomear, avisar, copiar, dialogo, campo } from './ui.mjs';
import { formatar } from './formatar.mjs';
import { linhasUso, textoJanelaCurto, textoLeitura, janelaDestacada, textoQuando } from './uso-texto.mjs';
import { criarDev } from './dev.mjs';

const estado = { codigo: '', conectores: [], modos: [], modo: 'automatico', participantes: [], agentes: [], agente: null, esforco: 'automatico', semHistorico: false, conversa: null, ocupado: false, pedidoId: null, uso: [], configuracoes: null, situacoes: [], dev: { disponivel: false }, ofertaDev: null };
const pedido = document.getElementById('pedido');
const mensagens = document.getElementById('mensagens');
const formulario = document.querySelector('form');
const erro = document.getElementById('erro');
const aviso = document.getElementById('aviso');
const espera = document.getElementById('situacao');
const trilho = document.querySelector('.ix-trilho');
const grupoModos = document.querySelector('.ix-modos');
const opcoes = document.querySelector('.ix-opcoes');
const envio = botao('Enviar pedido', 'enviar');
envio.type = 'submit'; envio.classList.add('ix-enviar');
document.querySelector('.ix-editor-barra').append(envio);

async function api(rota, metodo = 'GET', corpo) {
  const resposta = await fetch('/api/' + rota, { method: metodo, headers: { 'x-ix-sessao': estado.codigo, ...(metodo !== 'GET' ? { 'content-type': 'application/json' } : {}) }, ...(corpo === undefined ? {} : { body: JSON.stringify(corpo) }) });
  const valor = await resposta.json();
  if (!resposta.ok) throw new Error(valor.erro ?? 'Não foi possível concluir. Atualize a janela e tente novamente.');
  return valor;
}
function mostrarErro(texto) { erro.textContent = texto; erro.hidden = false; }
function mostrarAviso(texto) { aviso.textContent = texto; aviso.hidden = !texto; }
function oferecerSugestao(sugestao) {
  mostrarAviso(sugestao.texto + ' ');
  aviso.append(textoBotao('Usar', async alvo => { alvo.disabled = true; await api('niveis/aprender', 'POST', { tipo: sugestao.tipoPedido, ia: sugestao.ia, nivel: sugestao.nivel }); mostrarAviso(''); avisar('Combinado. Dá para desfazer em Configurações.'); }), textoBotao('Agora não', () => mostrarAviso('')));
}
function cor(ia) { return String((estado.conectores.findIndex(item => item.id === ia) + 6) % 6 + 1); }
function nomeIa(id) { return id === 'sistema' ? 'INTEGREX.IA' : estado.conectores.find(item => item.id === id)?.nome ?? 'IA indisponível'; }
function tema(valor) {
  if (valor === 'sistema') delete document.documentElement.dataset.tema;
  else document.documentElement.dataset.tema = valor;
}
function exigirLivre() { if (estado.ocupado) throw new Error('Aguarde a resposta ou cancele antes de continuar.'); }
function novaConversa() {
  exigirLivre(); estado.conversa = null; mensagens.replaceChildren(); erro.hidden = true; mostrarAviso(''); pedido.value = ''; pedido.focus(); avisar('Nova conversa. O arquivo será criado apenas no primeiro envio.');
}
function selecionado(botaoAlvo, valor, descricao) {
  botaoAlvo.setAttribute('aria-pressed', String(valor)); botaoAlvo.classList.toggle('ix-alterado', valor); nomear(botaoAlvo, descricao);
}
const escolherAgente = botao('Escolher agente: sem agente', 'agente', origem => {
  const { caixa, corpo } = dialogo('Escolher agente', origem);
  for (const agente of [null, ...estado.agentes]) corpo.append(textoBotao(agente ? agente.nome + ' — ' + agente.descricao : 'Sem agente', () => {
    estado.agente = agente?.id ?? null;
    selecionado(origem, Boolean(agente), 'Escolher agente: ' + (agente?.nome ?? 'sem agente'));
    caixa.close();
    atualizarDev();
  }));
});
const proximoEsforco = { automatico: 'economico', economico: 'caprichado', caprichado: 'automatico' };
const nomeEsforco = { automatico: 'automático (o sistema escolhe pelo pedido)', economico: 'econômico', caprichado: 'caprichado' };
function marcarEsforco(alvo) { selecionado(alvo, estado.esforco !== 'automatico', 'Esforço: ' + nomeEsforco[estado.esforco] + '. Usar ' + nomeEsforco[proximoEsforco[estado.esforco]].split(' (')[0]); }
const esforco = botao('Esforço: automático. Usar econômico', 'esforco', origem => { estado.esforco = proximoEsforco[estado.esforco] ?? 'automatico'; marcarEsforco(origem); });
const historico = botao('Enviando com histórico. Enviar sem histórico', 'historico', origem => {
  estado.semHistorico = !estado.semHistorico;
  selecionado(origem, estado.semHistorico, estado.semHistorico ? 'Sem histórico. Usar histórico' : 'Enviando com histórico. Enviar sem histórico');
});
const participantes = botao('Escolher participantes e quem começa', 'ordem', origem => {
  const { caixa, corpo } = dialogo('Participantes', origem);
  corpo.append(nodo('p', '', 'A primeira IA começa e entrega a versão final na revisão. A segunda faz a crítica.'));
  const escolhas = ['Primeira IA', 'Segunda IA'].map((rotulo, indice) => {
    const item = campo(rotulo, 'select');
    for (const conector of estado.conectores) { const opcao = nodo('option', '', conector.nome); opcao.value = conector.id; item.controle.append(opcao); }
    item.controle.value = estado.participantes[indice]; corpo.append(item.grupo); return item.controle;
  });
  corpo.append(textoBotao('Usar estas IAs', () => {
    if (escolhas[0].value === escolhas[1].value) throw new Error('Escolha duas IAs diferentes.');
    estado.participantes = escolhas.map(item => item.value);
    desenharAvisoUso();
    nomear(origem, 'Participantes: ' + estado.participantes.map(nomeIa).join(' e ') + '. A primeira começa');
    origem.classList.add('ix-alterado'); caixa.close();
  }));
});
opcoes.append(escolherAgente, esforco, historico, participantes);
// Painel de visualização: o módulo só é carregado na primeira vez que abre (leveza da página inicial).
let painel = null;
async function abrirVisualizacao(origem) {
  try {
    painel ??= await import('./painel.mjs');
    const lista = origem.tipo === 'dev' ? await api('dev/previa', 'POST', { projeto: origem.projeto }) : await api('arquivos/previa', 'POST', { operacao: origem.operacao });
    await painel.abrirPainel({ api, arquivos: lista.arquivos, aviso: lista.aviso, origem });
  } catch (problema) { mostrarErro(problema.message); }
}
const dev = criarDev({ estado, api, nomeIa, aoVer: projeto => abrirVisualizacao({ tipo: 'dev', projeto }), aoAtualizar: async () => { if (estado.conversa?.id) { estado.conversa = await api('conversas/' + estado.conversa.id); renderizar(); } } });
// Arquivos e pastas: módulo carregado só quando é preciso (leveza da página inicial).
let telaArquivos = null;
const arquivos = async () => telaArquivos ??= (await import('./arquivos.mjs')).criarArquivosTela({ estado, api, aoVer: operacao => abrirVisualizacao({ tipo: 'arquivos', operacao }) });
// Com o agente Dev escolhido: botão do projeto e chamadas previstas no lugar das do modo.
const projetoDev = botao('Projeto do Dev: projeto novo', 'pasta', origem => dev.escolherProjeto(origem, atualizarDev));
projetoDev.hidden = true;
opcoes.insertBefore(projetoDev, esforco);
function atualizarDev() {
  const ativo = Boolean(dev.agenteDev());
  projetoDev.hidden = !ativo;
  if (!ativo) return selecionarModoContador();
  selecionado(projetoDev, Boolean(dev.escolha.projeto || dev.escolha.ritmo), dev.descricao());
  desenharContador(dev.chamadas());
}

function selecionarModo(id) {
  estado.modo = id;
  for (const item of grupoModos.children) item.setAttribute('aria-pressed', String(item.dataset.modo === id));
  participantes.hidden = !['comparar', 'revisar'].includes(id);
  desenharAvisoUso();
  if (dev.agenteDev()) atualizarDev(); else selecionarModoContador();
}
function selecionarModoContador() { desenharContador(estado.modos.find(item => item.id === estado.modo)?.chamadas ?? 1); }
function desenharContador(quantidade) {
  const contador = document.getElementById('chamadas');
  contador.replaceChildren(...Array.from({ length: quantidade }, () => { const ponto = nodo('span'); ponto.setAttribute('aria-hidden', 'true'); return ponto; }));
  const descricao = quantidade + (quantidade === 1 ? ' chamada' : ' chamadas');
  contador.setAttribute('aria-label', descricao); contador.dataset.dica = descricao; contador.tabIndex = 0;
}
grupoModos.addEventListener('keydown', evento => {
  if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(evento.key)) return;
  evento.preventDefault();
  const indice = estado.modos.findIndex(item => item.id === evento.target.dataset.modo);
  const proximo = evento.key === 'Home' ? 0 : evento.key === 'End' ? estado.modos.length - 1 : (indice + (evento.key === 'ArrowRight' ? 1 : -1) + estado.modos.length) % estado.modos.length;
  selecionarModo(estado.modos[proximo].id); grupoModos.children[proximo].focus();
});

async function salvarResposta(texto, origem) {
  const { caixa, corpo } = dialogo('Salvar resposta', origem);
  const nome = campo('Nome do arquivo', 'text', 'resposta'); nome.controle.maxLength = 80;
  const formato = campo('Formato', 'select');
  for (const extensao of ['md', 'txt']) { const opcao = nodo('option', '', '.' + extensao); opcao.value = extensao; formato.controle.append(opcao); }
  const falha = nodo('p', 'ix-aviso ix-aviso--erro'); falha.hidden = true; falha.setAttribute('role', 'alert');
  const salvar = textoBotao('Salvar', async () => {
    salvar.disabled = true;
    try {
      const resultado = await api('salvos', 'POST', { nome: nome.controle.value.trim(), extensao: formato.controle.value, texto });
      corpo.replaceChildren(nodo('p', '', 'Salvo em ' + resultado.caminho), textoBotao('Abrir pasta', async () => { await api('salvos/abrir-pasta', 'POST', {}); avisar('A pasta dados/salvos foi aberta.'); }), textoBotao('Concluir', () => caixa.close()));
    } catch (problema) { falha.textContent = problema.message; falha.hidden = false; salvar.disabled = false; }
  });
  corpo.append(nome.grupo, formato.grupo, falha, salvar); nome.controle.focus(); nome.controle.select();
}
function dicaTokens(tokens) {
  if (!tokens) return 'tokens não informados';
  return Object.entries(tokens).map(([chave, valor]) => chave + ': ' + (valor ?? 'não informado')).join(', ');
}
function resposta(mensagem, origemId) {
  const artigo = nodo('article', 'ix-resposta'); artigo.dataset.resposta = mensagem.id ?? '';
  const nivel = mensagem.nivel ? ', ' + (mensagem.nivel === 'caprichado' ? 'caprichado' : 'econômico') + (mensagem.nivelMotivo ? ': ' + mensagem.nivelMotivo : '') : '';
  const descricao = nomeIa(mensagem.ia) + nivel + '. ' + (mensagem.motivo ?? 'resposta anterior') + '; ' + dicaTokens(mensagem.tokens);
  const autor = botao(descricao, 'ia-' + cor(mensagem.ia), () => {
    const { corpo } = dialogo(nomeIa(mensagem.ia)); corpo.append(nodo('p', '', descricao));
  });
  autor.dataset.cor = cor(mensagem.ia);
  // Arquivos já gravados: a conversa mostra só o texto fora dos blocos do formato combinado.
  const textoVisivel = mensagem.arquivos ? (mensagem.texto.replace(/^===\s*ARQUIVO:[\s\S]*?^===\s*FIM\s*===\s*$/gim, '').trim() || 'Arquivos criados.') : mensagem.texto;
  const corpo = nodo('div', 'ix-resposta-corpo'); corpo.append(formatar(textoVisivel));
  if (mensagem.dev) corpo.append(dev.detalhes(mensagem));
  if (mensagem.arquivos) { const area = nodo('div'); corpo.append(area); void arquivos().then(tela => area.replaceChildren(tela.detalhes(mensagem))); }
  const acoes = nodo('div', 'ix-resposta-acoes');
  if (mensagem.modo === 'comparar') {
    artigo.dataset.preferida = String(!mensagem.descartada);
    const preferir = botao('Preferi esta resposta de ' + nomeIa(mensagem.ia), 'ok', async () => {
      exigirLivre(); estado.conversa = await api('preferencias', 'POST', { conversaId: estado.conversa.id, respostaId: mensagem.id }); renderizar(); avisar('Preferência registrada. Esta resposta continua na conversa.');
    });
    preferir.setAttribute('aria-pressed', String(!mensagem.descartada)); acoes.append(preferir);
  }
  acoes.append(botao('Copiar resposta', 'copiar', () => copiar(mensagem.texto)), botao('Salvar resposta', 'salvar', origem => salvarResposta(mensagem.texto, origem)));
  if (estado.conectores.length > 1 && mensagem.id && !mensagem.dev && !mensagem.sistema) acoes.append(botao('Refazer com a outra IA', 'revisar', async () => {
    exigirLivre();
    const outras = estado.conectores.filter(item => item.id !== mensagem.ia);
    if (outras.length === 1) return enviar({ refazerRespostaId: mensagem.id, modo: 'ia:' + outras[0].id });
    const { caixa, corpo: escolhas } = dialogo('Refazer com outra IA');
    for (const outra of outras) escolhas.append(textoBotao(outra.nome, () => { caixa.close(); return enviar({ refazerRespostaId: mensagem.id, modo: 'ia:' + outra.id }); }));
  }));
  const jaRefeita = estado.conversa?.mensagens.some(item => item.refaz === mensagem.id && item.nivel === 'caprichado');
  if (mensagem.nivel === 'economico' && mensagem.id && !mensagem.dev && !mensagem.sistema && !mensagem.etapa && mensagem.modo !== 'comparar' && !jaRefeita) acoes.append(botao('Refazer no caprichado (gasta mais uma chamada)', 'esforco', () => { exigirLivre(); return enviar({ refazerRespostaId: mensagem.id, modo: 'ia:' + mensagem.ia, esforco: 'caprichado' }); }));
  const etapas = estado.conversa?.mensagens.filter(item => item.grupo === mensagem.grupo && item.etapa) ?? [];
  if (mensagem.modo === 'revisar' && etapas.length) {
    const detalhes = nodo('details', 'ix-etapas');
    const resumo = nodo('summary', '', 'Etapas da revisão'); detalhes.append(resumo);
    for (const etapa of etapas) { detalhes.append(nodo('h3', '', etapa.fase === 'critica' ? 'Crítica — ' + nomeIa(etapa.ia) : 'Primeira resposta — ' + nomeIa(etapa.ia)), formatar(etapa.texto)); }
    const abrir = botao('Ver as etapas da revisão', 'etapas', () => { detalhes.open = !detalhes.open; if (detalhes.open) resumo.focus(); });
    acoes.append(abrir); corpo.append(detalhes);
  }
  corpo.append(acoes); artigo.append(autor, corpo);
  if (origemId) artigo.dataset.grupo = origemId;
  return artigo;
}
function renderizar() {
  const focoId = document.activeElement?.closest('[data-resposta]')?.dataset.resposta;
  mensagens.replaceChildren();
  const comparacoes = new Map();
  for (const mensagem of estado.conversa?.mensagens ?? []) {
    if (mensagem.papel === 'usuario') mensagens.append(nodo('p', 'ix-mensagem', mensagem.texto));
    else if (!mensagem.etapa) {
      if (mensagem.modo === 'comparar') {
        if (!comparacoes.has(mensagem.grupo)) { const grupo = nodo('div', 'ix-comparacao'); comparacoes.set(mensagem.grupo, grupo); mensagens.append(grupo); }
        comparacoes.get(mensagem.grupo).append(resposta(mensagem));
      } else mensagens.append(resposta(mensagem));
    }
  }
  if (focoId) [...mensagens.querySelectorAll('[data-resposta]')].find(item => item.dataset.resposta === focoId)?.querySelector('button')?.focus();
}
async function conversas(origem) {
  const { caixa, corpo } = dialogo('Conversas', origem, 'ix-conversas');
  corpo.append(textoBotao('Nova conversa', () => { novaConversa(); caixa.close(); }));
  const lista = nodo('ul'); corpo.append(lista);
  const registros = await api('conversas');
  if (!registros.length) lista.append(nodo('li', 'ix-secundario', 'Nenhuma conversa salva.'));
  for (const registro of registros) {
    const linha = nodo('li');
    const abrir = textoBotao(registro.titulo, async () => { exigirLivre(); estado.conversa = await api('conversas/' + registro.id); renderizar(); erro.hidden = true; mostrarAviso(''); caixa.close(); });
    abrir.className = 'ix-conversa-nome'; abrir.setAttribute('aria-current', String(estado.conversa?.id === registro.id));
    const renomear = botao('Renomear conversa ' + registro.titulo, 'lapis', origemNome => {
      exigirLivre(); const { caixa: editar, corpo: formularioNome } = dialogo('Renomear conversa', origemNome);
      const titulo = campo('Novo nome', 'text', registro.titulo); titulo.controle.maxLength = 100;
      formularioNome.append(titulo.grupo, textoBotao('Renomear', async () => {
        const resultado = await api('conversas/' + registro.id + '/renomear', 'POST', { titulo: titulo.controle.value });
        if (estado.conversa?.id === registro.id) estado.conversa = resultado;
        registro.id = resultado.id; registro.titulo = resultado.titulo; abrir.textContent = resultado.titulo; editar.close(); avisar('Conversa renomeada.');
      }));
    });
    const excluir = botao('Apagar conversa ' + registro.titulo, 'apagar', origemApagar => {
      exigirLivre(); const { caixa: confirmar, corpo: confirmacao } = dialogo('Apagar conversa?', origemApagar);
      confirmacao.append(nodo('p', '', 'Apagar “' + registro.titulo + '”? Somente o arquivo desta conversa será apagado.'), textoBotao('Cancelar', () => confirmar.close()), textoBotao('Apagar esta conversa', async () => {
        await api('conversas/' + registro.id, 'DELETE', { confirmado: true });
        if (estado.conversa?.id === registro.id) novaConversa(); linha.remove(); confirmar.close(); avisar('Conversa apagada.');
      }));
    });
    linha.append(abrir, renomear, excluir); lista.append(linha);
  }
}
// Leitura de uso igual para qualquer IA: o mesmo anel, a mesma dica e o mesmo painel, alimentados por apresentarUso.
function usoDe(id) { return estado.uso.find(item => item.id === id) ?? { janelas: [], nivel: 'desconhecido', restantePercentual: null }; }
function anel(conector) {
  const uso = usoDe(conector.id);
  const linhas = linhasUso(conector.nome, uso);
  const controle = botao(linhas.join('. ') + '. Ver uso dos planos', 'ia-' + cor(conector.id), painelUso);
  controle.dataset.dica = linhas.join('\n');
  const destaque = janelaDestacada(uso);
  if (destaque !== null) { controle.dataset.dicaDestaque = String(1 + uso.janelas.findIndex(janela => janela.minutos === destaque)); controle.dataset.dicaNivel = uso.nivel; }
  controle.classList.add('ix-uso-icone'); controle.dataset.cor = cor(conector.id); controle.dataset.nivel = uso.nivel; controle.dataset.uso = conector.id;
  const desenho = svg('svg', { class: 'ix-anel', viewBox: '0 0 30 30', 'aria-hidden': 'true' });
  desenho.append(svg('circle', { class: 'ix-anel-base', cx: 15, cy: 15, r: 12.5 }));
  if (uso.restantePercentual > 0) desenho.append(svg('circle', { class: 'ix-anel-progresso', cx: 15, cy: 15, r: 12.5, pathLength: 100, 'stroke-dasharray': uso.restantePercentual + ' 100' }));
  desenho.append(svg('use', { class: 'ix-anel-simbolo', href: '/design-system/icones.svg#ix-ia-' + cor(conector.id), x: 7, y: 7, width: 16, height: 16 }));
  if (uso.nivel === 'esgotado') desenho.append(svg('path', { class: 'ix-anel-simbolo', d: 'M6 24 24 6' }));
  controle.replaceChildren(desenho); return controle;
}
function tabelaUso() {
  const minutos = [...new Set(estado.conectores.flatMap(conector => usoDe(conector.id).janelas.map(janela => janela.minutos)))].sort((a, b) => a - b);
  const nomes = new Map(estado.conectores.flatMap(conector => usoDe(conector.id).janelas.map(janela => [janela.minutos, janela.nome])));
  const area = nodo('div', 'ix-uso-area'); area.tabIndex = 0; area.setAttribute('aria-label', 'Uso dos planos; role horizontalmente se necessário');
  const tabela = nodo('table', 'ix-uso-tabela');
  const topo = nodo('tr');
  for (const titulo of ['IA', ...minutos.map(valor => nomes.get(valor)), 'Leitura']) { const celula = nodo('th', '', titulo); celula.scope = 'col'; topo.append(celula); }
  const cabecalho = nodo('thead'); cabecalho.append(topo);
  const corpo = nodo('tbody');
  for (const conector of estado.conectores) {
    const uso = usoDe(conector.id); const destaque = janelaDestacada(uso);
    const linha = nodo('tr'); const nome = nodo('th', '', conector.nome); nome.scope = 'row'; linha.append(nome);
    for (const valor of minutos) {
      const janela = uso.janelas.find(item => item.minutos === valor) ?? { estado: 'não informado', livre: null };
      const celula = nodo('td', '', textoJanelaCurto(janela)); if (valor === destaque) celula.dataset.nivel = uso.nivel; linha.append(celula);
    }
    linha.append(nodo('td', 'ix-secundario', textoLeitura(uso.lidoEm))); corpo.append(linha);
  }
  tabela.append(cabecalho, corpo); area.append(tabela); return area;
}
function painelUso(origem) {
  const { caixa, corpo } = dialogo('Uso dos planos', origem, 'ix-uso-painel');
  caixa.dataset.painel = 'uso';
  const tabela = nodo('div'); tabela.append(tabelaUso());
  corpo.append(tabela, nodo('p', 'ix-secundario', 'Limites do plano inteiro, incluindo o uso fora do INTEGREX.IA. Livre é arredondado para baixo.'), textoBotao('Atualizar uso', async alvo => {
    alvo.disabled = true;
    try { await atualizarUso(true); avisar('Leitura de uso concluída.'); } finally { alvo.disabled = false; }
  }));
  tabela.querySelector('.ix-uso-area').focus();
}
function desenharUso() {
  for (const antigo of trilho.querySelectorAll('.ix-uso-icone')) antigo.remove();
  const ajustes = trilho.querySelector('[aria-label="Configurações"]');
  for (const conector of estado.conectores) trilho.insertBefore(anel(conector), ajustes);
  desenharAvisoUso();
  const painel = document.querySelector('dialog[data-painel="uso"] .ix-pilha > div'); if (painel) painel.replaceChildren(tabelaUso());
}
// IAs que o modo atual pode usar. No Automático, qualquer uma pode ser escolhida pelas regras.
function iasDoModo() {
  if (estado.modo.startsWith('ia:')) return [estado.modo.slice(3)];
  if (['comparar', 'revisar'].includes(estado.modo)) return estado.participantes;
  return estado.conectores.map(conector => conector.id);
}
const baixo = id => ['atencao', 'perto', 'esgotado'].includes(usoDe(id).nivel);
function alternativa(id) {
  return estado.conectores.find(outra => outra.id !== id && usoDe(outra.id).nivel === 'normal') ?? estado.conectores.find(outra => outra.id !== id && !baixo(outra.id)) ?? null;
}
function situacaoCurta(conector) {
  const uso = usoDe(conector.id);
  const volta = textoQuando(uso.janelas.find(janela => janela.minutos === uso.apertada)?.renovaEm);
  const estadoTexto = uso.nivel === 'esgotado' ? 'esgotado' : uso.nivel === 'perto' ? 'perto do fim (' + uso.restantePercentual + '% livre)' : 'com ' + uso.restantePercentual + '% livre';
  return conector.nome + ' ' + estadoTexto + (volta ? ', volta ' + volta : '');
}
// Uma linha curta perto do campo, só abaixo de 20% e só para IAs que o modo atual pode usar, com o botão para trocar de modo.
function desenharAvisoUso() {
  const elemento = document.getElementById('uso-baixo');
  if (!elemento) return;
  const usadas = iasDoModo();
  const linhas = estado.conectores.filter(conector => baixo(conector.id) && usadas.includes(conector.id)).map(conector => {
    const linha = nodo('p', 'ix-aviso-uso'); linha.dataset.nivel = usoDe(conector.id).nivel; linha.setAttribute('role', 'status');
    linha.append(nodo('span', '', situacaoCurta(conector)));
    const outra = alternativa(conector.id);
    if (outra) {
      const trocarModo = nodo('button', '', 'Usar ' + outra.nome); trocarModo.type = 'button';
      trocarModo.addEventListener('click', () => { selecionarModo('ia:' + outra.id); avisar('Modo ' + outra.nome + ' selecionado.'); pedido.focus(); });
      linha.append(nodo('span', '', '·'), trocarModo);
    }
    return linha;
  });
  elemento.replaceChildren(...linhas); elemento.hidden = !linhas.length;
}
// No Automático, avisa antes de enviar se as regras apontarem para uma IA esgotada. Nunca troca sozinho.
async function conferirEsgotada(texto) {
  let previsao;
  try { previsao = await api('previsao', 'POST', { pedido: texto, conversaId: estado.conversa?.id, agente: estado.agente }); } catch { return false; }
  if (previsao.troca || usoDe(previsao.ia).nivel !== 'esgotado') return false;
  const escolhida = estado.conectores.find(conector => conector.id === previsao.ia);
  const outra = alternativa(previsao.ia);
  const { caixa, corpo } = dialogo('IA sem limite');
  corpo.append(nodo('p', '', 'O Automático escolheria ' + (escolhida?.nome ?? 'uma IA') + ' (' + previsao.motivo + '), mas ' + situacaoCurta(escolhida ?? { id: previsao.ia, nome: 'ela' }) + '.'));
  const opcoes = nodo('div', 'ix-pilha');
  if (outra) opcoes.append(textoBotao('Enviar para ' + outra.nome, () => { caixa.close(); return enviar({ modo: 'ia:' + outra.id }, { semAviso: true }); }));
  opcoes.append(textoBotao('Enviar para ' + (escolhida?.nome ?? 'ela') + ' mesmo assim', () => { caixa.close(); return enviar({}, { semAviso: true }); }), textoBotao('Cancelar', () => caixa.close()));
  corpo.append(opcoes);
  caixa.dataset.aviso = 'esgotada';
  return true;
}
async function atualizarUso(consultar = false) {
  try { estado.uso = await api('uso', consultar ? 'POST' : 'GET', consultar ? {} : undefined); }
  catch { avisar('Não foi possível ler o uso. O chat continua disponível; tente Atualizar uso no painel.'); }
  desenharUso();
}
async function configuracoes(origem) {
  const { caixa, corpo } = dialogo('Configurações', origem);
  const config = await api('configuracoes');
  const quantidade = campo('Mensagens de contexto (0 a 30)', 'number', String(config.historico)); quantidade.controle.min = '0'; quantidade.controle.max = '30';
  const tempo = campo('Tempo por chamada em segundos (1 a 300)', 'number', String((config.tempoLimiteMs ?? 300_000) / 1000)); tempo.controle.min = '1'; tempo.controle.max = '300';
  const escolhaTema = campo('Tema', 'select');
  for (const [valor, nome] of [['sistema', 'Do sistema'], ['claro', 'Claro'], ['escuro', 'Escuro']]) { const opcao = nodo('option', '', nome); opcao.value = valor; escolhaTema.controle.append(opcao); }
  escolhaTema.controle.value = config.tema; corpo.append(quantidade.grupo, tempo.grupo, escolhaTema.grupo);
  const modelos = {};
  for (const conector of estado.conectores) {
    const atual = config.modelos[conector.id];
    const porEsforco = atual && typeof atual === 'object';
    const campos = {};
    for (const nivel of porEsforco ? ['economico', 'caprichado'] : ['padrao']) {
      const valor = (porEsforco ? atual[nivel] : atual) ?? '';
      const conhecidos = conector.modelosConhecidos ?? [];
      const lista = campo('Modelo — ' + conector.nome + (nivel === 'padrao' ? '' : ' — ' + (nivel === 'economico' ? 'Econômico' : 'Caprichado')), 'select');
      for (const [id, nome] of [['', 'Padrão do conector'], ...conhecidos.map(item => [item.id, item.nome + ' (' + item.id + ')']), ['outro', 'Outro']]) { const opcao = nodo('option', '', nome); opcao.value = id; lista.controle.append(opcao); }
      const outro = campo('Nome do modelo', 'text', valor); outro.controle.maxLength = 100;
      lista.controle.value = !valor ? '' : conhecidos.some(item => item.id === valor) ? valor : 'outro';
      const mostrar = () => { outro.grupo.hidden = lista.controle.value !== 'outro'; }; mostrar();
      lista.controle.addEventListener('change', mostrar);
      campos[nivel] = { get value() { return lista.controle.value === 'outro' ? outro.controle.value : lista.controle.value; } };
      corpo.append(lista.grupo, outro.grupo);
    }
    modelos[conector.id] = campos;
  }
  corpo.append(nodo('p', 'ix-secundario', 'Campos vazios mantêm os padrões do conector. Nenhuma configuração global dos programas é alterada.'), textoBotao('Salvar configurações', async () => {
    const nomes = Object.fromEntries(Object.entries(modelos).map(([id, controles]) => [id, controles.padrao ? controles.padrao.value.trim() || null : Object.fromEntries(Object.entries(controles).map(([nivel, controle]) => [nivel, controle.value.trim() || null]))]));
    estado.configuracoes = await api('configuracoes', 'PUT', { ...config, historico: Number(quantidade.controle.value), tempoLimiteMs: Number(tempo.controle.value) * 1000, tema: escolhaTema.controle.value, modelos: nomes });
    tema(estado.configuracoes.tema); caixa.close(); avisar('Configurações salvas.');
  }));
  const aprendidas = (await api('niveis').catch(() => ({ aprendidas: [] }))).aprendidas;
  if (aprendidas.length) {
    corpo.append(nodo('h3', '', 'Preferências aprendidas'));
    for (const item of aprendidas) {
      const linha = nodo('div', 'ix-dev-acoes');
      linha.append(nodo('span', '', item.tipo + ': ' + [item.ia ? nomeIa(item.ia) : null, item.nivel ? (item.nivel === 'caprichado' ? 'caprichado' : 'econômico') : null].filter(Boolean).join(' ')), textoBotao('Desfazer', async alvo => { await api('niveis/desfazer', 'POST', { tipo: item.tipo }); linha.remove(); avisar('Preferência desfeita.'); alvo.disabled = true; }));
      corpo.append(linha);
    }
  }
  corpo.append(textoBotao('Tom de voz', alvo => import('./tom.mjs').then(modulo => modulo.abrirTom({ api, origem: alvo })).catch(problema => mostrarErro(problema.message))));
  corpo.append(textoBotao('Pastas liberadas para arquivos', alvo => arquivos().then(tela => tela.configurarPastas(alvo))));
  corpo.append(textoBotao('Agentes de fora', alvo => import('./externos.mjs').then(modulo => modulo.abrirExternos({ api, origem: alvo })).catch(problema => mostrarErro(problema.message))));
  corpo.append(textoBotao('Outras IAs', alvo => import('./ias.mjs').then(modulo => modulo.abrirIas({ api, origem: alvo })).catch(problema => mostrarErro(problema.message))));
  corpo.append(nodo('h3', '', 'Situação das IAs'));
  for (const item of estado.situacoes) corpo.append(nodo('p', '', item.nome + ': ' + (item.situacao.pronta ? 'pronta' : item.situacao.erro?.mensagem ?? 'Confira o programa oficial.')));
  corpo.append(textoBotao('Conferir situação', async () => { await situacaoIas(); caixa.close(); return configuracoes(origem); }));
}
async function situacaoIas() {
  try {
    estado.situacoes = (await api('conectores')).conectores;
    const problemas = estado.situacoes.filter(item => !item.situacao.pronta);
    if (problemas.length) mostrarErro(problemas.map(item => item.nome + ': ' + (item.situacao.erro?.mensagem ?? 'Confira o programa oficial.')).join(' '));
  } catch { mostrarErro('Não foi possível conferir as IAs. Abra Configurações e tente Conferir situação.'); }
}

// Na dúvida entre conversa e construção, a resposta fica no chat e aparece a oferta de levar o mesmo pedido ao Dev.
function desenharOfertaDev() {
  let linha = document.getElementById('oferta-dev');
  if (!linha) { linha = nodo('p', 'ix-aviso-uso'); linha.id = 'oferta-dev'; formulario.append(linha); }
  linha.hidden = !estado.ofertaDev || estado.ocupado;
  if (linha.hidden) return;
  const texto = estado.ofertaDev;
  const construir = nodo('button', '', 'Construir com o Dev'); construir.type = 'button';
  construir.addEventListener('click', () => { estado.ofertaDev = null; void executarDev(texto, null, null).catch(problema => mostrarErro(problema.message)); });
  linha.replaceChildren(nodo('span', '', 'Quer que o Dev construa isso numa pasta de projeto?'), construir);
}
// Pedido ao agente Dev: uma linha por etapa, Cancelar no botão de envio e o relato salvo na conversa.
async function executarDev(texto, projeto, ritmo) {
  if (estado.ocupado) return;
  estado.ocupado = true; estado.pedidoId = null;
  erro.hidden = true; mostrarAviso(''); avisar(''); desenharOfertaDev();
  nomear(envio, 'Cancelar pedido'); envio.replaceChildren(icone('fechar')); espera.hidden = false;
  const inicio = Date.now(); let etapaAtual = 'Preparando o Dev'; let timer;
  const contar = () => { espera.textContent = etapaAtual + ' — ' + Math.floor((Date.now() - inicio) / 1000) + ' s'; timer = setTimeout(contar, 1000); }; contar();
  const etapas = nodo('ol', 'ix-dev-etapas'); etapas.setAttribute('aria-label', 'Etapas do Dev'); etapas.setAttribute('aria-live', 'polite');
  try {
    const respostaHttp = await fetch('/api/dev/tarefa', { method: 'POST', headers: { 'content-type': 'application/json', 'x-ix-sessao': estado.codigo }, body: JSON.stringify({ pedido: texto, projeto, ritmo, conversaId: estado.conversa?.id, esforco: estado.esforco }) });
    if (!respostaHttp.ok) throw new Error((await respostaHttp.json()).erro);
    const leitor = respostaHttp.body.getReader(); const decodificador = new TextDecoder(); let pendente = '';
    const receber = evento => {
      if (evento.tipo === 'inicio') {
        estado.pedidoId = evento.id;
        estado.conversa ??= { id: evento.conversaId, mensagens: [] };
        estado.conversa.mensagens.push({ papel: 'usuario', texto }); pedido.value = '';
        renderizar(); mensagens.append(etapas);
      } else if (evento.tipo === 'dev-etapa') { etapaAtual = evento.texto; etapas.append(nodo('li', '', evento.texto)); }
      else if (evento.tipo === 'dev-plano') etapas.append(nodo('li', '', 'Plano pronto; seguindo para a execução'));
    };
    for (;;) {
      const parte = await leitor.read();
      pendente += decodificador.decode(parte.value, { stream: !parte.done });
      let quebra;
      while ((quebra = pendente.indexOf('\n')) >= 0) { const linha = pendente.slice(0, quebra); pendente = pendente.slice(quebra + 1); if (linha) receber(JSON.parse(linha)); }
      if (parte.done) break;
    }
    if (estado.conversa?.id) estado.conversa = await api('conversas/' + estado.conversa.id);
    const ultimaDev = estado.conversa?.mensagens?.findLast(mensagem => mensagem.dev);
    if (ultimaDev?.dev?.pagina && ultimaDev.dev.projeto) void abrirVisualizacao({ tipo: 'dev', projeto: ultimaDev.dev.projeto });
  } catch (problema) { mostrarErro(problema.message ?? 'A conexão foi interrompida. O Dev continua trabalhando; reabra a conversa para ver o resultado.'); }
  finally {
    clearTimeout(timer); estado.ocupado = false; estado.pedidoId = null; espera.hidden = true;
    nomear(envio, 'Enviar pedido'); envio.replaceChildren(icone('enviar')); renderizar();
    document.querySelector('.ix-app-conversa').scrollTop = document.querySelector('.ix-app-conversa').scrollHeight;
    void atualizarUso(true); pedido.focus();
  }
}
async function enviar(extra = {}, { semAviso = false } = {}) {
  if (estado.ocupado) {
    if (estado.pedidoId) await api('cancelar', 'POST', { id: estado.pedidoId });
    else estado.controlador?.abort();
    return;
  }
  const texto = pedido.value;
  if (!extra.refazerRespostaId && !texto.trim()) { mostrarErro('Escreva um pedido antes de enviar.'); pedido.focus(); return; }
  if (!estado.codigo || !estado.configuracoes) { mostrarErro('A abertura ainda não terminou. Aguarde e tente novamente.'); return; }
  // Agente Dev: escolhido no seletor, ou reconhecido no Automático por regras locais (sem gastar IA).
  estado.ofertaDev = null; desenharOfertaDev();
  let criarArquivos = false;
  let edicao = null;
  if (!semAviso && !extra.refazerRespostaId && !extra.modo) {
    if (dev.agenteDev()) return executarDev(texto, dev.escolha.projeto, dev.escolha.ritmo);
    // Previsão local, sem IA: construção (Dev), criar arquivo ou organizar pasta. Só a mensagem do Alisson dispara.
    const previsao = await api('previsao', 'POST', { pedido: texto, conversaId: estado.conversa?.id }).catch(() => null);
    if (previsao?.arquivo === 'organizar') return arquivos().then(tela => tela.organizarPasta(texto)).catch(problema => mostrarErro(problema.message));
    if (previsao?.arquivo === 'criar' && !['comparar', 'revisar'].includes(estado.modo)) criarArquivos = true;
    // Arquivo aberto no painel e pedido de alteração ("mude o título", "acrescente uma coluna"): altera esse arquivo, guardando a versão anterior.
    const aberto = painel?.painelAberto();
    if (!criarArquivos && aberto?.origem.tipo === 'arquivos' && aberto.arquivo.caminho && previsao?.dev !== 'sim' && /\b(mude|mudar|troque|trocar|altere|alterar|acrescente|adicione|inclua|remova|tire|corrija|aumente|diminua|deixe|coloque)\b/i.test(texto)) {
      const atualArquivo = await painel.conteudoParaEditar().catch(() => null);
      if (atualArquivo?.texto != null) { criarArquivos = true; edicao = { caminho: aberto.arquivo.caminho, nome: aberto.arquivo.nome, conteudo: atualArquivo.texto }; }
    }
    if (!criarArquivos && estado.modo === 'automatico' && !estado.agente && estado.dev.disponivel) {
      if (previsao?.dev === 'sim') {
        const alvo = await api('dev/previsao', 'POST', { pedido: texto }).catch(() => ({}));
        let projeto = alvo.projeto ?? null;
        if (alvo.ambiguos) { projeto = await dev.escolherEntreParecidos(alvo.ambiguos); if (projeto === undefined) return; }
        return executarDev(texto, projeto, null);
      }
      if (previsao?.dev === 'talvez') estado.ofertaDev = texto;
    }
  }
  if (!semAviso && !extra.refazerRespostaId && !extra.modo && estado.modo === 'automatico' && estado.conectores.some(conector => usoDe(conector.id).nivel === 'esgotado') && await conferirEsgotada(texto)) return;
  estado.ocupado = true; estado.pedidoId = null; estado.controlador = new AbortController();
  erro.hidden = true; mostrarAviso(''); avisar('');
  nomear(envio, 'Cancelar pedido'); envio.replaceChildren(icone('fechar')); espera.hidden = false;
  const inicio = Date.now(); let etapaAtual = 'Preparando pedido'; let timer;
  const contar = () => { espera.textContent = etapaAtual + ' — ' + Math.floor((Date.now() - inicio) / 1000) + ' s'; timer = setTimeout(contar, 1000); }; contar();
  let textoResposta = new Map(); const emAndamento = new Map(); let finalRecebido = false; let sugestao = null;
  try {
    const respostaHttp = await fetch('/api/enviar', { method: 'POST', headers: { 'content-type': 'application/json', 'x-ix-sessao': estado.codigo }, body: JSON.stringify({ pedido: texto, conversaId: estado.conversa?.id, modo: estado.modo, participantes: estado.participantes, agente: estado.agente, esforco: estado.esforco, semHistorico: estado.semHistorico, ...(criarArquivos ? { formatoArquivos: true } : {}), ...(edicao ? { pedido: texto + '\n\nArquivo aberto para alterar (' + edicao.nome + '), conteúdo atual:\n' + edicao.conteudo.slice(0, 40_000) + '\n\nDevolva o arquivo completo, já alterado, num único bloco com o mesmo nome.' } : {}), ...extra }), signal: estado.controlador.signal });
    if (!respostaHttp.ok) throw new Error((await respostaHttp.json()).erro);
    const leitor = respostaHttp.body.getReader(); const decodificador = new TextDecoder(); let pendente = '';
    function receber(evento) {
      if (evento.tipo === 'inicio') {
        estado.pedidoId = evento.id;
        estado.conversa ??= { id: evento.conversaId, mensagens: [] };
        if (!extra.refazerRespostaId) { estado.conversa.mensagens.push({ papel: 'usuario', texto }); pedido.value = ''; }
        renderizar();
        if (evento.contextoCortado) mostrarAviso('Parte do histórico ficou de fora para economizar tokens. Considere começar outra conversa.');
      } else if (evento.tipo === 'etapa') {
        etapaAtual = nomeIa(evento.conector) + ' — ' + ({ rascunho: 'primeira resposta', critica: 'crítica', 'versao-final': 'versão final', resposta: 'respondendo' }[evento.etapa] ?? 'respondendo');
        const artigo = nodo('div', 'ix-espera'); artigo.dataset.parcial = evento.respostaId;
        artigo.append(nodo('span', '', etapaAtual)); mensagens.append(artigo); emAndamento.set(evento.respostaId, artigo);
      } else if (evento.tipo === 'texto') {
        const acumulado = (textoResposta.get(evento.respostaId) ?? '') + evento.texto; textoResposta.set(evento.respostaId, acumulado);
        const parcial = emAndamento.get(evento.respostaId); if (parcial) parcial.textContent = acumulado;
      } else if (evento.tipo === 'final') {
        finalRecebido = true;
        estado.conversa.mensagens.push({ id: evento.respostaId, papel: 'assistente', texto: evento.texto, tokens: evento.tokens, ia: evento.conector, motivo: 'resposta concluída', grupo: evento.grupo, fase: evento.etapa, etapa: ['rascunho', 'critica', 'versao-final'].includes(evento.etapa) });
      } else if (evento.tipo === 'erro') mostrarErro(nomeIa(evento.conector) + ': ' + evento.erro.mensagem);
      else if (evento.tipo === 'aviso') mostrarAviso(evento.mensagem);
      else if (evento.tipo === 'conversa') estado.conversa = evento.conversa;
      else if (evento.tipo === 'sugestao') sugestao = evento;
    }
    for (;;) {
      const parte = await leitor.read();
      pendente += decodificador.decode(parte.value, { stream: !parte.done });
      let quebra;
      while ((quebra = pendente.indexOf('\n')) >= 0) { const linha = pendente.slice(0, quebra); pendente = pendente.slice(quebra + 1); if (linha) receber(JSON.parse(linha)); }
      if (parte.done) break;
    }
    if (pendente.trim()) receber(JSON.parse(pendente));
    // Arquivo pedido pelo Alisson: o sistema grava o que a resposta trouxe no formato combinado, sem segunda chamada.
    if (criarArquivos && finalRecebido) {
      const ultima = estado.conversa.mensagens.findLast(mensagem => mensagem.papel === 'assistente');
      try {
        const criado = await (await arquivos()).criarDaResposta(ultima.texto, ultima, estado.conversa.id, edicao ? { substituir: edicao.caminho } : {});
        if (criado?.operacao) void abrirVisualizacao({ tipo: 'arquivos', operacao: criado.operacao });
      } catch (problema) { mostrarErro(problema.message); }
    }
    if (estado.conversa?.id) estado.conversa = await api('conversas/' + estado.conversa.id);
    if (!finalRecebido && erro.hidden) mostrarErro('A resposta terminou sem texto. Tente novamente ou confira a situação da IA.');
    if (sugestao) oferecerSugestao(sugestao);
  } catch (problema) { mostrarErro(problema.name === 'AbortError' ? 'Pedido cancelado. Você pode enviar outro pedido.' : problema.message ?? 'A conexão foi interrompida. Reabra a conversa para conferir o que foi salvo.'); }
  finally {
    clearTimeout(timer); estado.ocupado = false; estado.pedidoId = null; espera.hidden = true;
    nomear(envio, 'Enviar pedido'); envio.replaceChildren(icone('enviar')); renderizar();
    document.querySelector('.ix-app-conversa').scrollTop = document.querySelector('.ix-app-conversa').scrollHeight;
    void atualizarUso(true); pedido.focus(); desenharOfertaDev();
  }
}
formulario.addEventListener('submit', evento => { evento.preventDefault(); void enviar().catch(problema => mostrarErro(problema.message)); });
pedido.addEventListener('keydown', evento => { if (evento.key === 'Enter' && !evento.shiftKey && !evento.isComposing) { evento.preventDefault(); formulario.requestSubmit(); } });

async function iniciar() {
  estado.codigo = (await api('sessao')).codigo;
  estado.marca = (await api('identidade').catch(() => ({}))).marca ?? null;
  const [catalogo, config, agentes] = await Promise.all([api('catalogo'), api('configuracoes'), api('agentes')]);
  estado.conectores = catalogo.conectores; estado.modos = catalogo.modos; estado.configuracoes = config; estado.agentes = agentes;
  estado.participantes = estado.conectores.slice(0, 2).map(item => item.id); estado.esforco = proximoEsforco[config.esforco] ? config.esforco : 'automatico';
  tema(config.tema);
  marcarEsforco(esforco);
  for (const modo of estado.modos) {
    const desenho = modo.id.startsWith('ia:') ? 'ia-' + cor(modo.id.slice(3)) : ({ automatico: 'auto', comparar: 'duas', revisar: 'revisar' })[modo.id];
    const controle = botao(modo.nome, desenho, () => selecionarModo(modo.id)); controle.dataset.modo = modo.id;
    if (modo.id.startsWith('ia:')) controle.dataset.cor = cor(modo.id.slice(3));
    controle.append(nodo('span', 'ix-nome-modo', modo.nome)); grupoModos.append(controle);
  }
  trilho.append(botao('Abrir conversas', 'menu', conversas), botao('Nova conversa', 'mais', novaConversa), botao('E-mail', 'email', origem => import('./email.mjs').then(modulo => modulo.abrirEmail({ api, origem })).catch(problema => mostrarErro(problema.message))), nodo('span', 'ix-folga'), botao('Configurações', 'ajustes', configuracoes));
  const usoBaixo = nodo('div'); usoBaixo.id = 'uso-baixo'; usoBaixo.hidden = true; formulario.append(usoBaixo); desenharUso();
  selecionarModo('automatico'); pedido.focus();
  void situacaoIas(); void manterPresenca();
  document.documentElement.dataset.montado = '1';
  // Texto guardado antes de recarregar por versão nova volta ao campo.
  try { const guardado = sessionStorage.getItem('ix-texto'); if (guardado) { pedido.value = guardado; sessionStorage.removeItem('ix-texto'); } } catch {}
  if (new URLSearchParams(location.search).get('versao') === 'antiga') mostrarAviso('Há uma versão nova do INTEGREX.IA. Ela entra quando o trabalho em andamento terminar: feche esta janela, espere 2 minutos e abra de novo.');
  void api('dev').then(valor => { estado.dev = valor; }).catch(() => {});
  void api('arquivos/config').then(config => { if (!config.configurado || config.pendentes?.length) return arquivos().then(tela => tela.aoAbrir()); }).catch(() => {});
  // E-mail: lê ao abrir só se o Alisson ligou essa opção; nada em segundo plano.
  void api('email').then(estadoEmail => { if (estadoEmail.ligado && estadoEmail.lerAoAbrir) return api('email/atualizar', 'POST', {}).then(novo => avisar(novo.novos + ' e-mails novos. Abra o ícone de e-mail para ver.')); }).catch(() => {});
  // Mostra o uso já lido na hora e depois aguarda a leitura que o servidor começou ao abrir (cache de 1 minuto, sem leitura extra).
  void atualizarUso().then(() => atualizarUso(true));
}

// Presença: enquanto esta conexão estiver aberta, o servidor aberto pelo ícone não encerra.
// Se ela cair (sistema fechado ou computador que dormiu), tenta de novo ao voltar à janela, sem temporizador.
const mensagemQueda = 'O INTEGREX.IA foi fechado ou o computador dormiu. Abra de novo pelo ícone INTEGREX.IA na área de trabalho ou pelo Win + R, digitando ia.';
let presente = false;
let reconectando = false;
let acabouDeReconectar = false;
async function manterPresenca() {
  try {
    const resposta = await fetch('/api/presenca', { headers: { 'x-ix-sessao': estado.codigo } });
    if (!resposta.ok) throw new Error('presença recusada');
    presente = true; acabouDeReconectar = false;
    if (erro.textContent === mensagemQueda) { erro.hidden = true; avisar('Conexão com o INTEGREX.IA retomada.'); }
    const leitor = resposta.body.getReader();
    while (!(await leitor.read()).done);
  } catch {}
  presente = false;
  if (acabouDeReconectar) { mostrarErro(mensagemQueda); return; }
  void reconectar();
}
async function reconectar() {
  if (reconectando || presente) return;
  reconectando = true;
  try {
    estado.codigo = (await api('sessao')).codigo;
    // Servidor de outra versão: recarrega a página, guardando o texto do campo.
    const marcaNova = (await api('identidade').catch(() => ({}))).marca ?? null;
    if (estado.marca && marcaNova && marcaNova !== estado.marca) { try { if (pedido.value) sessionStorage.setItem('ix-texto', pedido.value); } catch {} location.reload(); return; }
    reconectando = false; acabouDeReconectar = true;
    void manterPresenca();
  } catch { reconectando = false; mostrarErro(mensagemQueda); }
}
const aoVoltar = () => { acabouDeReconectar = false; if (!presente && document.visibilityState === 'visible' && estado.conectores.length) void reconectar(); };
window.addEventListener('focus', aoVoltar);
window.addEventListener('online', aoVoltar);
document.addEventListener('visibilitychange', aoVoltar);
iniciar().catch(problema => mostrarErro('Não foi possível abrir o chat. Atualize a janela. ' + problema.message));
