import { link, mkdir, open, readFile, readdir, rename, rm } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { randomUUID } from 'node:crypto';

export function validarId(id) {
  if (typeof id !== 'string' || !/^[a-z0-9][a-z0-9_-]{0,63}$/.test(id)) throw new Error('Nome inválido. Use letras minúsculas, números, hífen ou sublinhado.');
  return id;
}

export async function gravarAtomico(caminho, conteudo, exclusivo = false) {
  await mkdir(dirname(caminho), { recursive: true });
  const temporario = `${caminho}.${randomUUID()}.tmp`;
  let arquivo;
  try {
    arquivo = await open(temporario, 'wx', 0o600);
    await arquivo.writeFile(conteudo, 'utf8');
    await arquivo.sync();
    await arquivo.close();
    arquivo = null;
    if (exclusivo) await link(temporario, caminho);
    else await rename(temporario, caminho);
  } finally {
    await arquivo?.close();
    await rm(temporario, { force: true });
  }
}

export function lerAgente(texto, id) {
  const linhas = texto.split(/\r?\n/);
  const vazio = linhas.findIndex(linha => !linha.trim());
  const campos = Object.fromEntries(linhas.slice(0, vazio).map(linha => { const separador = linha.indexOf(':'); return [linha.slice(0, separador).trim(), linha.slice(separador + 1).trim()]; }));
  if (vazio < 0 || !campos.Nome || !campos.Descrição || !campos.IA || campos.Nome.length > 100) throw new Error('Agente inválido. Informe Nome, Descrição, IA e instruções após uma linha vazia.');
  return { id, nome: campos.Nome, descricao: campos.Descrição, ia: campos.IA, instrucoes: linhas.slice(vazio + 1).join('\n').trim() };
}

export async function criarDados(pasta, exemplos, lista) {
  await mkdir(join(pasta, 'conversas'), { recursive: true });
  await mkdir(join(pasta, 'agentes'), { recursive: true });
  for (const [origem, destino] of [['regras.json', 'regras.json'], ['agentes/copywriter.md', 'agentes/copywriter.md']]) {
    try { await gravarAtomico(join(pasta, destino), await readFile(join(exemplos, origem), 'utf8'), true); }
    catch (erro) { if (erro.code !== 'EEXIST') throw erro; }
  }
  const configuracoes = { historico: 6, limiteContexto: 12_000, esforco: 'economico', tema: 'sistema', modelos: Object.fromEntries(lista.map(conector => [conector.id, conector.modeloPadrao ?? null])) };
  try { await gravarAtomico(join(pasta, 'configuracoes.json'), JSON.stringify(configuracoes, null, 2), true); }
  catch (erro) { if (erro.code !== 'EEXIST') throw erro; }
  const caminho = (tipo, id) => tipo === 'conversas' || tipo === 'agentes' ? join(pasta, tipo, `${validarId(id)}.${tipo === 'agentes' ? 'md' : 'json'}`) : join(pasta, `${validarId(tipo)}.json`);
  return {
    async ler(tipo, id) { const texto = await readFile(caminho(tipo, id), 'utf8'); return tipo === 'agentes' ? lerAgente(texto, id) : JSON.parse(texto); },
    async gravar(tipo, id, valor) { await gravarAtomico(caminho(tipo, id), tipo === 'agentes' ? valor : JSON.stringify(valor, null, 2)); },
    async excluir(tipo, id) { if (!['conversas', 'agentes'].includes(tipo)) throw new Error('Tipo inválido.'); await rm(caminho(tipo, id)); },
    async listar(tipo) {
      if (!['conversas', 'agentes'].includes(tipo)) throw new Error('Tipo inválido.');
      const extensao = tipo === 'agentes' ? '.md' : '.json';
      const nomes = (await readdir(join(pasta, tipo))).filter(nome => nome.endsWith(extensao) && /^[a-z0-9][a-z0-9_-]{0,63}\.(json|md)$/.test(nome));
      return Promise.all(nomes.map(nome => this.ler(tipo, nome.slice(0, -extensao.length))));
    }
  };
}
