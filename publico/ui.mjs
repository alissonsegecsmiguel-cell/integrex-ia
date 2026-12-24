export function nodo(tag, classe = '', texto) {
  const elemento = document.createElement(tag);
  if (classe) elemento.className = classe;
  if (texto !== undefined) elemento.textContent = texto;
  return elemento;
}

export function svg(tag, atributos) {
  const elemento = document.createElementNS('http://www.w3.org/2000/svg', tag);
  for (const [nome, valor] of Object.entries(atributos)) elemento.setAttribute(nome, valor);
  return elemento;
}

export function icone(nome) {
  const desenho = svg('svg', { class: 'ix-icone' + (nome.startsWith('ia-') ? ' ix-ia-simbolo' : ''), 'aria-hidden': 'true' });
  desenho.append(svg('use', { href: '/design-system/icones.svg#ix-' + nome }));
  return desenho;
}

export function nomear(botao, texto) { botao.setAttribute('aria-label', texto); botao.dataset.dica = texto; }

export function botao(nome, desenho, acao) {
  const elemento = nodo('button', 'ix-acao');
  elemento.type = 'button';
  nomear(elemento, nome);
  elemento.append(icone(desenho));
  if (acao) elemento.addEventListener('click', () => Promise.resolve().then(() => acao(elemento)).catch(erro => avisar(erro.message)));
  return elemento;
}

export function textoBotao(nome, acao) {
  const elemento = botao(nome, 'ok', acao);
  elemento.className = 'ix-botao-texto';
  elemento.replaceChildren(document.createTextNode(nome));
  return elemento;
}

export function avisar(texto) { document.getElementById('feedback').textContent = texto; }

export async function copiar(texto) {
  try { await navigator.clipboard.writeText(texto); avisar('Texto copiado.'); }
  catch {
    const { corpo } = dialogo('Copiar texto');
    const campo = nodo('textarea');
    campo.value = texto;
    campo.readOnly = true;
    campo.setAttribute('aria-label', 'Selecione e copie o texto');
    corpo.append(nodo('p', '', 'A cópia automática não ficou disponível. Use Ctrl+C neste campo.'), campo);
    campo.focus(); campo.select();
  }
}

export function dialogo(titulo, origem = document.activeElement, classe = '') {
  const caixa = nodo('dialog', 'ix-dialogo ' + classe);
  const topo = nodo('div', 'ix-dialogo-topo');
  const cabecalho = nodo('h2', '', titulo);
  const corpo = nodo('div', 'ix-pilha');
  cabecalho.id = 'titulo-dialogo-' + crypto.randomUUID();
  caixa.setAttribute('aria-labelledby', cabecalho.id);
  const fechar = botao('Fechar ' + titulo.toLowerCase(), 'fechar', () => caixa.close());
  topo.append(cabecalho, fechar);
  caixa.append(topo, corpo);
  document.body.append(caixa);
  origem?.setAttribute('aria-expanded', 'true');
  caixa.addEventListener('close', () => {
    esconderDica();
    const dica = document.getElementById('dica');
    if (dica && caixa.contains(dica)) document.body.append(dica);
    caixa.remove(); origem?.setAttribute('aria-expanded', 'false');
    if (origem?.isConnected) origem.focus(); else document.querySelector('dialog[open] button, #pedido')?.focus();
  });
  caixa.addEventListener('keydown', evento => {
    if (evento.key !== 'Tab') return;
    const controles = [...caixa.querySelectorAll('button,input,textarea,select,a[href],summary')].filter(item => !item.disabled && item.getClientRects().length);
    if (evento.shiftKey && document.activeElement === controles[0]) { evento.preventDefault(); controles.at(-1).focus(); }
    else if (!evento.shiftKey && document.activeElement === controles.at(-1)) { evento.preventDefault(); controles[0].focus(); }
  });
  caixa.showModal();
  return { caixa, corpo };
}

export function campo(rotulo, tipo = 'text', valor = '') {
  const grupo = nodo('label', 'ix-campo', rotulo);
  const controle = nodo(tipo === 'select' ? 'select' : 'input');
  if (tipo !== 'select') controle.type = tipo;
  controle.value = valor;
  grupo.append(controle);
  return { grupo, controle };
}

let origemDica;
export function esconderDica() {
  const dica = document.getElementById('dica');
  if (dica) dica.hidden = true;
  origemDica?.removeAttribute('aria-describedby');
  origemDica = null;
}
function mostrarDica(alvo) {
  if (!alvo?.dataset.dica) return;
  esconderDica(); origemDica = alvo;
  const dica = document.getElementById('dica');
  (alvo.closest('dialog') ?? document.body).append(dica);
  // Várias linhas: uma por linha da dica; data-dica-destaque indica qual linha leva a cor de data-dica-nivel.
  dica.replaceChildren(...alvo.dataset.dica.split('\n').map((texto, indice) => {
    const linha = nodo('span', 'ix-dica-linha', texto);
    if (String(indice) === alvo.dataset.dicaDestaque) linha.dataset.nivel = alvo.dataset.dicaNivel;
    return linha;
  }));
  dica.hidden = false;
  alvo.setAttribute('aria-describedby', 'dica');
  const area = alvo.getBoundingClientRect();
  const tamanho = dica.getBoundingClientRect();
  dica.style.left = Math.max(8, Math.min(innerWidth - tamanho.width - 8, area.left)) + 'px';
  dica.style.top = Math.max(8, Math.min(innerHeight - tamanho.height - 8, area.top >= tamanho.height + 8 ? area.top - tamanho.height - 8 : area.bottom + 8)) + 'px';
}
document.addEventListener('pointerover', evento => mostrarDica(evento.target.closest('[data-dica]')));
document.addEventListener('focusin', evento => mostrarDica(evento.target.closest('[data-dica]')));
document.addEventListener('pointerout', esconderDica);
document.addEventListener('focusout', esconderDica);
document.addEventListener('click', esconderDica);
document.addEventListener('scroll', esconderDica, true);
document.addEventListener('keydown', evento => { if (evento.key === 'Escape') esconderDica(); });
window.addEventListener('resize', esconderDica);
