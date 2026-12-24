// Área de projetos do agente Dev: lista, valida o caminho real e cria projeto novo a partir dos modelos, sem gastar tokens.
import { cp, mkdir, readdir, realpath, stat, writeFile, readFile } from 'node:fs/promises';
import { join, relative, resolve, isAbsolute } from 'node:path';
import { fileURLToPath } from 'node:url';
import { git } from './git.mjs';

const raizSistema = resolve(fileURLToPath(new URL('../../', import.meta.url)));
export const modelos = join(raizSistema, 'exemplos', 'projeto-novo');

const dentro = (base, alvo) => { const caminho = relative(base, alvo); return caminho === '' || (!!caminho && !caminho.startsWith('..') && !isAbsolute(caminho)); };

// Caminho real (resolve atalhos, junções e links) e confere que fica dentro da área e fora do próprio INTEGREX.IA.
export async function validarProjeto(area, nome) {
  if (typeof nome !== 'string' || !nome.trim() || /[\\/:*?"<>|]/.test(nome) || nome === '.' || nome === '..') throw Object.assign(new Error('Projeto inválido. Escolha um projeto da lista.'), { status: 400 });
  const areaReal = await realpath(area);
  const pasta = resolve(areaReal, nome);
  let real;
  try { real = await realpath(pasta); } catch { throw Object.assign(new Error('Projeto não encontrado. Atualize a lista e escolha de novo.'), { status: 404 }); }
  if (!dentro(areaReal, real) || real === areaReal) throw Object.assign(new Error('Esse caminho sai da área de projetos. Escolha um projeto da lista.'), { status: 403 });
  if (dentro(await realpath(raizSistema), real) || dentro(real, await realpath(raizSistema))) throw Object.assign(new Error('O INTEGREX.IA não altera a si mesmo enquanto roda.'), { status: 403 });
  if (!(await stat(real)).isDirectory()) throw Object.assign(new Error('Projeto inválido. Escolha uma pasta.'), { status: 400 });
  return real;
}

export async function listarProjetos(area, usados = {}) {
  const areaReal = await realpath(area);
  const sistema = await realpath(raizSistema);
  const itens = [];
  for (const entrada of await readdir(areaReal, { withFileTypes: true })) {
    if (!entrada.isDirectory() || entrada.name.startsWith('.')) continue;
    let real;
    try { real = await realpath(join(areaReal, entrada.name)); } catch { continue; }
    if (!dentro(areaReal, real) || dentro(sistema, real) || dentro(real, sistema)) continue;
    itens.push({ nome: entrada.name, usadoEm: usados[entrada.name] ?? null });
  }
  return itens.sort((a, b) => (b.usadoEm ?? '').localeCompare(a.usadoEm ?? '') || a.nome.localeCompare(b.nome, 'pt-BR'));
}

export function nomeDePasta(texto) {
  const limpo = String(texto).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
    .replace(/\b(me|ajude|ajudar|a|o|um|uma|uns|umas|por|favor|quero|preciso|de|do|da|para|pra|com|que|e)\b/g, ' ')
    .replace(/\b(criar|crie|construir|construa|construa|fazer|faca|faça|montar|monte|desenvolver|desenvolva|programar|programe)\b/g, ' ')
    .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
  return limpo.split('-').filter(Boolean).slice(0, 5).join('-').slice(0, 40).replace(/-+$/, '') || 'projeto';
}

// Projeto citado pelo nome no pedido: um só é usado; mais de um parecido pede escolha; nenhum é projeto novo.
export function projetoCitado(pedido, projetos) {
  const normal = valor => valor.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
  const texto = ' ' + normal(pedido) + ' ';
  const exatos = projetos.filter(projeto => normal(projeto.nome).length >= 3 && texto.includes(' ' + normal(projeto.nome) + ' '));
  if (exatos.length === 1) return { projeto: exatos[0].nome };
  if (exatos.length > 1) return { ambiguos: exatos.map(projeto => projeto.nome) };
  const palavras = texto.split(' ').filter(palavra => palavra.length >= 5);
  const parecidos = projetos.filter(projeto => normal(projeto.nome).split(' ').some(parte => parte.length >= 5 && palavras.includes(parte)));
  if (parecidos.length > 1 && /\b(projeto|pasta|no|na|do|da)\b/.test(texto)) return { ambiguos: parecidos.map(projeto => projeto.nome) };
  return {};
}

// Tamanho pela natureza do pedido: login, banco, dados de pessoas ou cliente pedem a estrutura completa.
export function tamanhoDoProjeto(pedido) {
  const texto = String(pedido).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  return /\b(login|senha|banco de dados|supabase|cadastro|usuarios|clientes?|loja|pagamento|sistema|app com|painel administrativo|area de membros)\b/.test(texto) ? 'completo' : 'pequeno';
}

export async function criarProjeto(area, pedido, { tamanho = tamanhoDoProjeto(pedido), programaGit, hoje = new Date() } = {}) {
  const areaReal = await realpath(area);
  const base = nomeDePasta(pedido);
  let nome;
  let pasta;
  for (let numero = 1; numero <= 1000; numero++) {
    nome = numero === 1 ? base : `${base}-${numero}`;
    pasta = join(areaReal, nome);
    try { await mkdir(pasta); break; }
    catch (erro) { if (erro.code !== 'EEXIST') throw erro; pasta = null; }
  }
  if (!pasta) throw new Error('Não foi possível escolher um nome livre para o projeto.');
  for (const item of await readdir(join(modelos, tamanho))) await cp(join(modelos, tamanho, item), join(pasta, item), { recursive: true, errorOnExist: true, force: false });
  const data = hoje.toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo' });
  for (const arquivo of ['README.md', 'HANDOFF.md', 'AGENTS.md']) {
    const caminho = join(pasta, arquivo);
    const texto = await readFile(caminho, 'utf8').catch(() => null);
    if (texto !== null) await writeFile(caminho, texto.replaceAll('{{NOME}}', nome).replaceAll('{{DATA}}', data).replaceAll('{{PEDIDO}}', String(pedido).replace(/\s+/g, ' ').trim().slice(0, 200)));
  }
  if (programaGit) {
    await git(programaGit, pasta, ['init', '-q', '-b', 'main']);
    await git(programaGit, pasta, ['config', 'user.name', 'INTEGREX.IA']);
    await git(programaGit, pasta, ['config', 'user.email', 'integrex-ia@localhost']);
    for (const arquivo of await arquivosDe(pasta)) await git(programaGit, pasta, ['add', '--', arquivo]);
    await git(programaGit, pasta, ['commit', '-q', '-m', 'Cria a base do projeto']);
  }
  return { nome, pasta, tamanho };
}

async function arquivosDe(pasta, prefixo = '') {
  const lista = [];
  for (const entrada of await readdir(join(pasta, prefixo), { withFileTypes: true })) {
    if (entrada.name === '.git') continue;
    const caminho = prefixo ? `${prefixo}/${entrada.name}` : entrada.name;
    if (entrada.isDirectory()) lista.push(...await arquivosDe(pasta, caminho)); else lista.push(caminho);
  }
  return lista;
}

