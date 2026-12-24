// Painel de visualização (tarefa 08b). Carregado só ao abrir e descartado ao fechar; nada daqui pesa na página inicial.
// Site em iframe com sandbox="allow-scripts" (sem allow-same-origin); o servidor ainda isola cada resposta com CSP.
import { nodo, botao, textoBotao, avisar } from './ui.mjs';
import { formatar } from './formatar.mjs';

let atual = null;

export function painelAberto() { return atual ? { origem: atual.origem, arquivo: atual.arquivos[atual.indice] } : null; }

export async function fecharPainel(api) {
  if (!atual) return;
  const { arquivos, elementos } = atual;
  atual = null;
  for (const arquivo of arquivos) void api('previa/' + arquivo.token, 'DELETE').catch(() => {});
  for (const elemento of elementos) elemento.remove();
  document.querySelector('.ix-app').removeAttribute('data-painel');
  document.getElementById('ix-painel-css')?.remove();
  document.removeEventListener('keydown', aoTeclar);
}

function aoTeclar(evento) { if (evento.key === 'Escape' && atual && (matchMedia('(max-width: 760px)').matches || atual.painel.dataset.telaCheia !== undefined || atual.painel.contains(document.activeElement))) { evento.preventDefault(); void fecharPainel(atual.api); } }

export async function abrirPainel({ api, arquivos, aviso = null, origem, indice = 0 }) {
  await fecharPainel(api);
  // Estilos do painel só entram na página enquanto ele está aberto.
  const estilos = Object.assign(document.createElement('link'), { id: 'ix-painel-css', rel: 'stylesheet', href: '/design-system/painel.css' });
  await new Promise(concluir => { estilos.addEventListener('load', concluir, { once: true }); estilos.addEventListener('error', concluir, { once: true }); document.head.append(estilos); });
  const app = document.querySelector('.ix-app');
  const focoAntes = document.activeElement;
  const divisoria = nodo('div', 'ix-painel-divisoria'); divisoria.setAttribute('role', 'separator'); divisoria.setAttribute('aria-orientation', 'vertical'); divisoria.setAttribute('aria-label', 'Arraste para mudar a largura do painel'); divisoria.tabIndex = 0;
  const painel = nodo('aside', 'ix-painel'); painel.setAttribute('aria-label', 'Visualização do arquivo');
  const barra = nodo('div', 'ix-painel-barra');
  const abas = nodo('div', 'ix-painel-abas'); abas.setAttribute('role', 'tablist'); abas.setAttribute('aria-label', 'Arquivos');
  const ferramentas = nodo('div', 'ix-linha');
  const conteudo = nodo('div', 'ix-painel-conteudo'); conteudo.setAttribute('role', 'tabpanel');
  const avisoArea = nodo('div');
  barra.append(abas, ferramentas);
  painel.append(barra, avisoArea, conteudo);
  app.append(divisoria, painel);
  app.dataset.painel = '';
  atual = { api, arquivos, origem, indice, painel, elementos: [divisoria, painel], conteudo, avisoArea, abas, ferramentas };
  document.addEventListener('keydown', aoTeclar);
  // Divisória que arrasta (e setas do teclado).
  const largura = valor => app.style.setProperty('--ix-painel-largura', Math.round(Math.min(innerWidth * 0.75, Math.max(280, valor))) + 'px');
  divisoria.addEventListener('pointerdown', evento => { divisoria.setPointerCapture(evento.pointerId); const mover = movimento => largura(innerWidth - movimento.clientX); divisoria.addEventListener('pointermove', mover); divisoria.addEventListener('pointerup', () => divisoria.removeEventListener('pointermove', mover), { once: true }); });
  divisoria.addEventListener('keydown', evento => { if (['ArrowLeft', 'ArrowRight'].includes(evento.key)) { evento.preventDefault(); largura(painel.getBoundingClientRect().width + (evento.key === 'ArrowLeft' ? 40 : -40)); } });
  desenharAbas();
  await mostrar(indice);
  if (aviso) avisoArea.replaceChildren(nodo('p', 'ix-aviso', aviso));
  // Não rouba o foco de quem está escrevendo.
  if (focoAntes?.id === 'pedido') focoAntes.focus();
}

function desenharAbas() {
  const { arquivos, abas, indice } = atual;
  abas.hidden = arquivos.length < 2;
  abas.replaceChildren(...arquivos.map((arquivo, posicao) => {
    const aba = nodo('button', 'ix-painel-aba', arquivo.nome); aba.type = 'button'; aba.setAttribute('role', 'tab'); aba.setAttribute('aria-selected', String(posicao === indice));
    aba.addEventListener('click', () => void mostrar(posicao));
    return aba;
  }));
  if (arquivos.length === 1) abas.replaceChildren(nodo('span', 'ix-painel-titulo', arquivos[0].nome));
  abas.hidden = false;
}

function ferramentasDe(arquivo) {
  const { api, origem, ferramentas, painel, conteudo } = atual;
  const abrirExterno = () => origem.tipo === 'dev' ? api('dev/abrir', 'POST', { projeto: origem.projeto, alvo: 'pagina' }) : api('arquivos/abrir', 'POST', { operacao: origem.operacao, indice: atual.indice, alvo: 'arquivo' });
  const abrirPasta = () => origem.tipo === 'dev' ? api('dev/abrir', 'POST', { projeto: origem.projeto, alvo: 'pasta' }) : api('arquivos/abrir', 'POST', { operacao: origem.operacao, indice: atual.indice, alvo: 'pasta' });
  const itens = [];
  if (arquivo.tipo === 'site') {
    itens.push(botao('Ver em largura de computador', 'computador', () => { delete conteudo.dataset.largura; }), botao('Ver em largura de celular', 'celular', () => { conteudo.dataset.largura = 'celular'; }));
  }
  itens.push(botao('Abrir no programa padrão', 'externo', () => abrirExterno().then(() => avisar('Aberto no programa padrão.'))),
    botao('Abrir pasta', 'pasta', () => abrirPasta().then(() => avisar('Pasta aberta.'))),
    botao('Atualizar', 'atualizar', () => mostrar(atual.indice)),
    botao('Tela cheia', 'expandir', alvo => { if (painel.dataset.telaCheia !== undefined) { delete painel.dataset.telaCheia; alvo.setAttribute('aria-pressed', 'false'); } else { painel.dataset.telaCheia = ''; alvo.setAttribute('aria-pressed', 'true'); } }),
    botao('Fechar visualização', 'fechar', () => fecharPainel(api)));
  ferramentas.replaceChildren(...itens);
}

async function texto(url) {
  const resposta = await fetch(url);
  if (!resposta.ok) throw new Error(resposta.status === 404 ? 'O arquivo não foi encontrado. Ele pode ter sido apagado ou movido.' : 'Não foi possível ler o arquivo.');
  return resposta.text();
}

function tabela(linhas, cabecalho = true) {
  const area = nodo('div', 'ix-painel-tabela-area'); area.tabIndex = 0; area.setAttribute('aria-label', 'Tabela; role para ver mais');
  const tabelaElemento = nodo('table', 'ix-painel-tabela');
  const numero = valor => /^-?(R\$\s*)?[\d.]+(,\d+)?%?$/.test(String(valor).trim());
  linhas.slice(0, 5000).forEach((linha, indice) => {
    const registro = nodo('tr');
    for (const celula of linha) { const elemento = nodo(indice === 0 && cabecalho ? 'th' : 'td', numero(celula) && indice > 0 ? 'ix-num' : '', String(celula ?? '')); if (elemento.tagName === 'TH') elemento.scope = 'col'; registro.append(elemento); }
    (indice === 0 && cabecalho ? (tabelaElemento.tHead ?? tabelaElemento.createTHead()) : (tabelaElemento.tBodies[0] ?? tabelaElemento.createTBody())).append(registro);
  });
  area.append(tabelaElemento);
  const extra = [];
  if (linhas.length > 5000) extra.push(nodo('p', 'ix-aviso', 'Mostrando 5.000 linhas. O arquivo tem mais; abra no programa padrão para ver tudo.'));
  return [...extra, area];
}

function lerCsv(conteudo) {
  const separador = (conteudo.split(/\r?\n/)[0].match(/;/g) ?? []).length >= (conteudo.split(/\r?\n/)[0].match(/,/g) ?? []).length ? ';' : ',';
  return conteudo.replace(/^﻿/, '').split(/\r?\n/).filter(Boolean).map(linha => { const celulas = []; let atualCelula = ''; let aspas = false; for (let i = 0; i < linha.length; i++) { const c = linha[i]; if (aspas) { if (c === '"' && linha[i + 1] === '"') { atualCelula += '"'; i++; } else if (c === '"') aspas = false; else atualCelula += c; } else if (c === '"') aspas = true; else if (c === separador) { celulas.push(atualCelula); atualCelula = ''; } else atualCelula += c; } celulas.push(atualCelula); return celulas.map(celula => celula.replace(/^'(?=[=+\-@])/, '')); });
}

async function mostrar(indice) {
  if (!atual) return;
  atual.indice = indice;
  const arquivo = atual.arquivos[indice];
  const { conteudo, api, avisoArea } = atual;
  desenharAbas(); ferramentasDe(arquivo);
  conteudo.dataset.tipo = arquivo.tipo;
  conteudo.replaceChildren(nodo('p', 'ix-secundario ix-painel-carregando', 'Carregando…'));
  avisoArea.replaceChildren();
  try {
    if (arquivo.tipo === 'site') {
      if (arquivo.internet) {
        const linha = nodo('p', 'ix-aviso-uso'); linha.dataset.nivel = 'atencao';
        const liberar = nodo('button', '', 'Liberar só nesta visualização'); liberar.type = 'button';
        liberar.addEventListener('click', async () => { await api('previa/' + arquivo.token + '/internet', 'POST', {}); arquivo.internet = false; void mostrar(atual.indice); });
        linha.append(nodo('span', '', 'Este site usa recursos da internet, que estão bloqueados.'), liberar); avisoArea.append(linha);
      }
      const quadro = nodo('iframe'); quadro.setAttribute('sandbox', 'allow-scripts'); quadro.setAttribute('referrerpolicy', 'no-referrer'); quadro.title = 'Página ' + arquivo.nome; quadro.src = arquivo.url + '?v=' + Date.now();
      conteudo.replaceChildren(quadro);
    } else if (arquivo.tipo === 'pdf') {
      const quadro = nodo('iframe'); quadro.title = 'PDF ' + arquivo.nome; quadro.src = arquivo.url + '?v=' + Date.now();
      conteudo.replaceChildren(quadro);
    } else if (arquivo.tipo === 'imagem') {
      const figura = nodo('div', 'ix-painel-imagem');
      const imagem = nodo('img'); imagem.alt = arquivo.nome; imagem.src = arquivo.url + '?v=' + Date.now();
      imagem.addEventListener('click', () => { if (figura.dataset.zoom !== undefined) delete figura.dataset.zoom; else figura.dataset.zoom = ''; });
      figura.append(imagem); conteudo.replaceChildren(figura);
    } else if (arquivo.tipo === 'csv') conteudo.replaceChildren(...tabela(lerCsv(await texto(arquivo.url))));
    else if (arquivo.tipo === 'planilha') {
      const planilha = await api('previa/' + arquivo.token + '/planilha');
      const area = nodo('div');
      const desenharAba = posicao => {
        const aba = planilha.abas[posicao];
        const botoes = nodo('div', 'ix-painel-abas'); botoes.setAttribute('role', 'tablist'); botoes.setAttribute('aria-label', 'Abas da planilha');
        planilha.abas.forEach((item, numero) => { const escolha = nodo('button', 'ix-painel-aba', item.nome); escolha.type = 'button'; escolha.setAttribute('role', 'tab'); escolha.setAttribute('aria-selected', String(numero === posicao)); escolha.addEventListener('click', () => desenharAba(numero)); botoes.append(escolha); });
        area.replaceChildren(...(planilha.abas.length > 1 ? [botoes] : []), ...planilha.avisos.map(avisoTexto => nodo('p', 'ix-aviso', avisoTexto)), ...(aba.mais ? [nodo('p', 'ix-aviso', 'Mostrando as primeiras 5.000 linhas desta aba.')] : []), ...tabela(aba.linhas));
      };
      if (!planilha.abas.length) throw new Error('A planilha não tem abas para mostrar.');
      desenharAba(0); conteudo.replaceChildren(area);
    } else if (arquivo.tipo === 'markdown') conteudo.replaceChildren(formatar(await texto(arquivo.url)));
    else if (arquivo.tipo === 'texto') { let valor = await texto(arquivo.url); if (/\.json$/i.test(arquivo.nome)) { try { valor = JSON.stringify(JSON.parse(valor), null, 2); } catch {} } conteudo.replaceChildren(nodo('pre', 'ix-codigo', valor)); }
    else conteudo.replaceChildren(nodo('p', '', arquivo.nome + (arquivo.tamanho != null ? ' · ' + Math.max(1, Math.round(arquivo.tamanho / 1024)) + ' KB' : '')), nodo('p', 'ix-secundario', 'Este tipo de arquivo não tem visualização aqui.'), textoBotao('Abrir no programa padrão', () => atual.ferramentas.querySelector('[aria-label="Abrir no programa padrão"]').click()));
  } catch (problema) {
    conteudo.replaceChildren(nodo('p', 'ix-aviso ix-aviso--erro', problema.message), textoBotao('Tentar de novo', () => mostrar(atual.indice)));
  }
}

// Conteúdo atual do arquivo aberto, em texto, para pedir uma alteração à IA (formato da 08a).
export async function conteudoParaEditar() {
  if (!atual) return null;
  const arquivo = atual.arquivos[atual.indice];
  if (['markdown', 'texto', 'csv', 'site'].includes(arquivo.tipo)) return { arquivo, texto: await texto(arquivo.url) };
  if (arquivo.tipo === 'planilha') { const planilha = await atual.api('previa/' + arquivo.token + '/planilha'); return { arquivo, texto: planilha.abas.map(aba => '--- ABA: ' + aba.nome + ' ---\n' + aba.linhas.map(linha => linha.join(';')).join('\n')).join('\n') }; }
  return { arquivo, texto: null };
}
