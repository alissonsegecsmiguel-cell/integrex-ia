import { nodo, svg, icone, botao, textoBotao, nomear, avisar, copiar, dialogo, campo } from './ui.mjs';
import { formatar } from './formatar.mjs';

const estado = { codigo: '', conectores: [], modos: [], modo: 'automatico', participantes: [], agentes: [], agente: null, esforco: 'economico', semHistorico: false, conversa: null, ocupado: false, pedidoId: null, uso: [], configuracoes: null, situacoes: [] };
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
function cor(ia) { return String((estado.conectores.findIndex(item => item.id === ia) + 6) % 6 + 1); }
function nomeIa(id) { return estado.conectores.find(item => item.id === id)?.nome ?? 'IA indisponível'; }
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
  }));
});
const esforco = botao('Esforço: econômico. Usar caprichado', 'esforco', origem => {
  estado.esforco = estado.esforco === 'economico' ? 'caprichado' : 'economico';
  selecionado(origem, estado.esforco === 'caprichado', 'Esforço: ' + (estado.esforco === 'caprichado' ? 'caprichado. Usar econômico' : 'econômico. Usar caprichado'));
});
const historico = botao('Enviando com histórico. Enviar sem histórico', 'historico', origem => {
  estado.semHistorico = !estado.semHistorico;
  selecionado(origem, estado.semHistorico, estado.semHistorico ? 'Sem histórico. Usar histórico' : 'Enviando com histórico. Enviar sem histórico');
});
const participantes = botao('Escolher participantes e quem começa', 'duas', origem => {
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
    nomear(origem, 'Participantes: ' + estado.participantes.map(nomeIa).join(' e ') + '. A primeira começa');
    origem.classList.add('ix-alterado'); caixa.close();
  }));
});
opcoes.append(escolherAgente, esforco, historico, participantes);

function selecionarModo(id) {
  estado.modo = id;
  for (const item of grupoModos.children) item.setAttribute('aria-pressed', String(item.dataset.modo === id));
  const modo = estado.modos.find(item => item.id === id);
  const contador = document.getElementById('chamadas');
  contador.replaceChildren(...Array.from({ length: modo?.chamadas ?? 1 }, () => { const ponto = nodo('span'); ponto.setAttribute('aria-hidden', 'true'); return ponto; }));
  const descricao = (modo?.chamadas ?? 1) + ((modo?.chamadas ?? 1) === 1 ? ' chamada' : ' chamadas');
  contador.setAttribute('aria-label', descricao); contador.dataset.dica = descricao; contador.tabIndex = 0;
  participantes.hidden = !['comparar', 'revisar'].includes(id);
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
  const descricao = nomeIa(mensagem.ia) + ', ' + (mensagem.motivo ?? 'resposta anterior') + '; ' + dicaTokens(mensagem.tokens);
  const autor = botao(descricao, 'ia-' + cor(mensagem.ia), () => {
    const { corpo } = dialogo(nomeIa(mensagem.ia)); corpo.append(nodo('p', '', descricao));
  });
  autor.dataset.cor = cor(mensagem.ia);
  const corpo = nodo('div', 'ix-resposta-corpo'); corpo.append(formatar(mensagem.texto));
  const acoes = nodo('div', 'ix-resposta-acoes');
  if (mensagem.modo === 'comparar') {
    artigo.dataset.preferida = String(!mensagem.descartada);
    const preferir = botao('Preferi esta resposta de ' + nomeIa(mensagem.ia), 'ok', async () => {
      exigirLivre(); estado.conversa = await api('preferencias', 'POST', { conversaId: estado.conversa.id, respostaId: mensagem.id }); renderizar(); avisar('Preferência registrada. Esta resposta continua na conversa.');
    });
    preferir.setAttribute('aria-pressed', String(!mensagem.descartada)); acoes.append(preferir);
  }
  acoes.append(botao('Copiar resposta', 'copiar', () => copiar(mensagem.texto)), botao('Salvar resposta', 'salvar', origem => salvarResposta(mensagem.texto, origem)));
  if (estado.conectores.length > 1 && mensagem.id) acoes.append(botao('Refazer com a outra IA', 'revisar', async () => {
    exigirLivre();
    const outras = estado.conectores.filter(item => item.id !== mensagem.ia);
    if (outras.length === 1) return enviar({ refazerRespostaId: mensagem.id, modo: 'ia:' + outras[0].id });
    const { caixa, corpo: escolhas } = dialogo('Refazer com outra IA');
    for (const outra of outras) escolhas.append(textoBotao(outra.nome, () => { caixa.close(); return enviar({ refazerRespostaId: mensagem.id, modo: 'ia:' + outra.id }); }));
  }));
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
    const renomear = botao('Renomear conversa ' + registro.titulo, 'ajustes', origemNome => {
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
  const rodape = nodo('div', 'ix-pilha'); rodape.append(nodo('h3', '', 'Uso dos planos'));
  const aneis = nodo('div', 'ix-linha'); rodape.append(aneis);
  for (const conector of estado.conectores) aneis.append(anel(conector));
  rodape.append(textoBotao('Atualizar uso', async () => { await atualizarUso(true); aneis.replaceChildren(...estado.conectores.map(anel)); avisar('Leitura de uso concluída.'); })); corpo.append(rodape);
}
function anel(conector) {
  const uso = estado.uso.find(item => item.id === conector.id);
  const livre = uso?.restantePercentual;
  const conhecido = Number.isFinite(livre) && uso?.limites?.every(item => Date.parse(item.renovaEm) > Date.now());
  const descricao = conhecido ? livre + '% livre, volta às ' + new Date(uso.renovaEm).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }) : 'não informado';
  const controle = botao(conector.nome + ': ' + descricao + '. Ver detalhes', 'ia-' + cor(conector.id), origem => {
    const { corpo } = dialogo('Uso — ' + conector.nome, origem);
    corpo.append(nodo('p', '', conector.nome + ': ' + descricao), nodo('p', 'ix-secundario', 'Limites do plano inteiro, incluindo uso fora do INTEGREX.IA. Última leitura: ' + (uso?.lidoEm ? new Date(uso.lidoEm).toLocaleString('pt-BR') : 'não informada')));
    for (const limite of uso?.limites ?? []) corpo.append(nodo('p', '', limite.nome + ': ' + (100 - limite.usadoPercentual) + '% livre. Renova em ' + new Date(limite.renovaEm).toLocaleString('pt-BR')));
    if (conhecido && livre < 20) corpo.append(nodo('p', 'ix-aviso', 'Restam menos de 20%. A IA não será trocada automaticamente.'));
  });
  controle.classList.add('ix-uso-icone'); controle.dataset.cor = cor(conector.id); controle.dataset.estado = !conhecido ? 'desconhecido' : livre === 0 ? 'esgotado' : livre < 20 ? 'baixo' : 'normal';
  const desenho = svg('svg', { class: 'ix-anel', viewBox: '0 0 30 30', 'aria-hidden': 'true' });
  desenho.append(svg('circle', { class: 'ix-anel-base', cx: 15, cy: 15, r: 12.5 }));
  if (conhecido) desenho.append(svg('circle', { class: 'ix-anel-progresso', cx: 15, cy: 15, r: 12.5, pathLength: 100, 'stroke-dasharray': livre + ' 100' }));
  desenho.append(svg('use', { class: 'ix-anel-simbolo', href: '/design-system/icones.svg#ix-ia-' + cor(conector.id), x: 7, y: 7, width: 16, height: 16 }));
  if (conhecido && livre === 0) desenho.append(svg('path', { class: 'ix-anel-base', d: 'M6 24 24 6' }));
  if (conhecido && livre > 0 && livre < 20) desenho.append(svg('path', { class: 'ix-anel-base', d: 'M24 21v4m0 2v.2' }));
  controle.replaceChildren(desenho); return controle;
}
async function atualizarUso(consultar = false) {
  try {
    estado.uso = await api('uso', consultar ? 'POST' : 'GET', consultar ? {} : undefined);
    const baixos = estado.uso.filter(item => Number.isFinite(item.restantePercentual) && item.restantePercentual < 20 && item.limites.every(limite => Date.parse(limite.renovaEm) > Date.now()));
    const elemento = document.getElementById('uso-baixo'); elemento.replaceChildren(...baixos.map(item => anel(estado.conectores.find(conector => conector.id === item.id)))); elemento.hidden = !baixos.length;
  } catch { avisar('Não foi possível ler o uso. O chat continua disponível; tente Atualizar uso nas conversas.'); }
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
      const item = campo('Modelo — ' + conector.nome + (nivel === 'padrao' ? '' : ' — ' + (nivel === 'economico' ? 'Econômico' : 'Caprichado')), 'text', (porEsforco ? atual[nivel] : atual) ?? '');
      item.controle.placeholder = 'Padrão do conector'; item.controle.maxLength = 100;
      campos[nivel] = item.controle; corpo.append(item.grupo);
    }
    modelos[conector.id] = campos;
  }
  corpo.append(nodo('p', 'ix-secundario', 'Campos vazios mantêm os padrões do conector. Nenhuma configuração global dos programas é alterada.'), textoBotao('Salvar configurações', async () => {
    const nomes = Object.fromEntries(Object.entries(modelos).map(([id, controles]) => [id, controles.padrao ? controles.padrao.value.trim() || null : Object.fromEntries(Object.entries(controles).map(([nivel, controle]) => [nivel, controle.value.trim() || null]))]));
    estado.configuracoes = await api('configuracoes', 'PUT', { ...config, historico: Number(quantidade.controle.value), tempoLimiteMs: Number(tempo.controle.value) * 1000, tema: escolhaTema.controle.value, modelos: nomes });
    tema(estado.configuracoes.tema); caixa.close(); avisar('Configurações salvas.');
  }));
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

async function enviar(extra = {}) {
  if (estado.ocupado) {
    if (estado.pedidoId) await api('cancelar', 'POST', { id: estado.pedidoId });
    else estado.controlador?.abort();
    return;
  }
  const texto = pedido.value;
  if (!extra.refazerRespostaId && !texto.trim()) { mostrarErro('Escreva um pedido antes de enviar.'); pedido.focus(); return; }
  if (!estado.codigo || !estado.configuracoes) { mostrarErro('A abertura ainda não terminou. Aguarde e tente novamente.'); return; }
  estado.ocupado = true; estado.pedidoId = null; estado.controlador = new AbortController();
  erro.hidden = true; mostrarAviso(''); avisar('');
  nomear(envio, 'Cancelar pedido'); envio.replaceChildren(icone('fechar')); espera.hidden = false;
  const inicio = Date.now(); let etapaAtual = 'Preparando pedido'; let timer;
  const contar = () => { espera.textContent = etapaAtual + ' — ' + Math.floor((Date.now() - inicio) / 1000) + ' s'; timer = setTimeout(contar, 1000); }; contar();
  let textoResposta = new Map(); const emAndamento = new Map(); let finalRecebido = false;
  try {
    const respostaHttp = await fetch('/api/enviar', { method: 'POST', headers: { 'content-type': 'application/json', 'x-ix-sessao': estado.codigo }, body: JSON.stringify({ pedido: texto, conversaId: estado.conversa?.id, modo: estado.modo, participantes: estado.participantes, agente: estado.agente, esforco: estado.esforco, semHistorico: estado.semHistorico, ...extra }), signal: estado.controlador.signal });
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
    }
    for (;;) {
      const parte = await leitor.read();
      pendente += decodificador.decode(parte.value, { stream: !parte.done });
      let quebra;
      while ((quebra = pendente.indexOf('\n')) >= 0) { const linha = pendente.slice(0, quebra); pendente = pendente.slice(quebra + 1); if (linha) receber(JSON.parse(linha)); }
      if (parte.done) break;
    }
    if (pendente.trim()) receber(JSON.parse(pendente));
    if (estado.conversa?.id) estado.conversa = await api('conversas/' + estado.conversa.id);
    if (!finalRecebido && erro.hidden) mostrarErro('A resposta terminou sem texto. Tente novamente ou confira a situação da IA.');
  } catch (problema) { mostrarErro(problema.name === 'AbortError' ? 'Pedido cancelado. Você pode enviar outro pedido.' : problema.message ?? 'A conexão foi interrompida. Reabra a conversa para conferir o que foi salvo.'); }
  finally {
    clearTimeout(timer); estado.ocupado = false; estado.pedidoId = null; espera.hidden = true;
    nomear(envio, 'Enviar pedido'); envio.replaceChildren(icone('enviar')); renderizar();
    document.querySelector('.ix-app-conversa').scrollTop = document.querySelector('.ix-app-conversa').scrollHeight;
    void atualizarUso(true); pedido.focus();
  }
}
formulario.addEventListener('submit', evento => { evento.preventDefault(); void enviar().catch(problema => mostrarErro(problema.message)); });
pedido.addEventListener('keydown', evento => { if (evento.key === 'Enter' && !evento.shiftKey && !evento.isComposing) { evento.preventDefault(); formulario.requestSubmit(); } });

async function iniciar() {
  estado.codigo = (await api('sessao')).codigo;
  const [catalogo, config, agentes] = await Promise.all([api('catalogo'), api('configuracoes'), api('agentes')]);
  estado.conectores = catalogo.conectores; estado.modos = catalogo.modos; estado.configuracoes = config; estado.agentes = agentes;
  estado.participantes = estado.conectores.slice(0, 2).map(item => item.id); estado.esforco = config.esforco;
  tema(config.tema);
  selecionado(esforco, estado.esforco === 'caprichado', 'Esforço: ' + (estado.esforco === 'caprichado' ? 'caprichado. Usar econômico' : 'econômico. Usar caprichado'));
  for (const modo of estado.modos) {
    const desenho = modo.id.startsWith('ia:') ? 'ia-' + cor(modo.id.slice(3)) : ({ automatico: 'auto', comparar: 'duas', revisar: 'revisar' })[modo.id];
    const controle = botao(modo.nome, desenho, () => selecionarModo(modo.id)); controle.dataset.modo = modo.id;
    if (modo.id.startsWith('ia:')) controle.dataset.cor = cor(modo.id.slice(3));
    controle.append(nodo('span', 'ix-nome-modo', modo.nome)); grupoModos.append(controle);
  }
  trilho.append(botao('Abrir conversas', 'menu', conversas), botao('Nova conversa', 'mais', novaConversa), nodo('span', 'ix-folga'), botao('Configurações', 'ajustes', configuracoes));
  const usoBaixo = nodo('div', 'ix-linha'); usoBaixo.id = 'uso-baixo'; usoBaixo.hidden = true; formulario.append(usoBaixo);
  selecionarModo('automatico'); pedido.focus();
  void situacaoIas(); void atualizarUso();
}
iniciar().catch(problema => mostrarErro('Não foi possível abrir o chat. Atualize a janela. ' + problema.message));
