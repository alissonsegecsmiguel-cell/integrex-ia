import { link, mkdir, open, readFile, readdir, rename, rm, stat } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { randomUUID } from 'node:crypto';

export function validarId(id) {
  if (typeof id !== 'string' || !/^[a-z0-9][a-z0-9_-]{0,63}$/.test(id)) throw new Error('Nome inválido. Use letras minúsculas, números, hífen ou sublinhado.');
  return id;
}

export function nomeConversa(pedido, instante = new Date()) {
  const partes = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo', year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(instante);
  const data = Object.fromEntries(partes.map(parte => [parte.type, parte.value]));
  const inicio = pedido.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 40).replace(/^-+|-+$/g, '') || 'conversa';
  return `${data.year}-${data.month}-${data.day}-${inicio}`;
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
  // Formato com cabeçalho entre "---" (agentes de execução, como o Dev): nome, descricao, tipo, planeja, executa, confere, manual, area.
  const cabecalho = /^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/.exec(texto);
  if (cabecalho) {
    const campos = Object.fromEntries(cabecalho[1].split(/\r?\n/).filter(linha => linha.includes(':')).map(linha => { const separador = linha.indexOf(':'); return [linha.slice(0, separador).trim().toLowerCase(), linha.slice(separador + 1).trim()]; }));
    if (!campos.nome || !campos.descricao || campos.nome.length > 100) throw new Error('Agente inválido. Informe nome e descricao no cabeçalho.');
    const ia = campos.ia ?? campos.executa ?? campos.planeja ?? 'claude';
    return { id, nome: campos.nome, descricao: campos.descricao, ia: ia === 'chatgpt' ? 'codex' : ia, tipo: campos.tipo ?? 'resposta', planeja: campos.planeja ?? null, executa: campos.executa ?? null, confere: campos.confere ?? null, manual: campos.manual ?? null, area: campos.area ?? null, tom: campos.tom ?? null, instrucoes: cabecalho[2].trim() };
  }
  const linhas = texto.split(/\r?\n/);
  const vazio = linhas.findIndex(linha => !linha.trim());
  const campos = Object.fromEntries(linhas.slice(0, vazio).map(linha => { const separador = linha.indexOf(':'); return [linha.slice(0, separador).trim(), linha.slice(separador + 1).trim()]; }));
  if (vazio < 0 || !campos.Nome || !campos.Descrição || !campos.IA || campos.Nome.length > 100) throw new Error('Agente inválido. Informe Nome, Descrição, IA e instruções após uma linha vazia.');
  return { id, nome: campos.Nome, descricao: campos.Descrição, ia: campos.IA, tom: campos.Tom ?? null, instrucoes: linhas.slice(vazio + 1).join('\n').trim() };
}

export async function criarDados(pasta, exemplos, lista) {
  await mkdir(join(pasta, 'conversas'), { recursive: true });
  await mkdir(join(pasta, 'agentes'), { recursive: true });
  for (const [origem, destino] of [['regras.json', 'regras.json'], ['agentes/copywriter.md', 'agentes/copywriter.md'], ['ias.json', 'ias.json'], ['tom.md', 'tom.md'], ['niveis.json', 'niveis.json']]) {
    try { await gravarAtomico(join(pasta, destino), await readFile(join(exemplos, origem), 'utf8'), true); }
    // O tom de voz é opcional: sem o exemplo, o sistema abre normalmente e responde sem tom.
    catch (erro) { if (erro.code !== 'EEXIST' && !(erro.code === 'ENOENT' && ['tom.md', 'niveis.json'].includes(origem))) throw erro; }
  }
  await mkdir(join(pasta, 'salvos'), { recursive: true });
  const configuracoes = { historico: 6, limiteContexto: 12_000, tempoLimiteMs: 300_000, esforco: 'automatico', versaoNivel: 1, tema: 'sistema', modelos: Object.fromEntries(lista.map(conector => [conector.id, conector.modelosPadrao ?? conector.modeloPadrao ?? null])) };
  try { await gravarAtomico(join(pasta, 'configuracoes.json'), JSON.stringify(configuracoes, null, 2), true); }
  catch (erro) { if (erro.code !== 'EEXIST') throw erro; }
  try { await gravarAtomico(join(pasta, 'preferencias.json'), '[]', true); }
  catch (erro) { if (erro.code !== 'EEXIST') throw erro; }
  const caminho = (tipo, id) => tipo === 'conversas' || tipo === 'agentes' ? join(pasta, tipo, `${validarId(id)}.${tipo === 'agentes' ? 'md' : 'json'}`) : join(pasta, `${validarId(tipo)}.json`);
  return {
    pasta,
    async ler(tipo, id) { const texto = await readFile(caminho(tipo, id), 'utf8'); return tipo === 'agentes' ? lerAgente(texto, id) : JSON.parse(texto); },
    async iniciarConversa(pedido, anteriores = []) {
      if (typeof pedido !== 'string' || !pedido.trim() || pedido.length > 50_000) throw new Error('Pedido deve ter entre 1 e 50.000 caracteres.');
      const instante = new Date();
      const base = nomeConversa(pedido, instante);
      for (let tentativa = 1; tentativa <= 10_000; tentativa++) {
        const id = tentativa === 1 ? base : `${base}--${tentativa}`;
        const conversa = { id, titulo: pedido.trim().slice(0, 100), criadaEm: instante.toISOString(), atualizadaEm: instante.toISOString(), mensagens: [...anteriores, { papel: 'usuario', texto: pedido }] };
        try { await gravarAtomico(caminho('conversas', id), JSON.stringify(conversa, null, 2), true); return conversa; }
        catch (erro) { if (erro.code !== 'EEXIST') throw erro; }
      }
      throw new Error('Não foi possível escolher um nome livre para a conversa.');
    },
    async gravar(tipo, id, valor) {
      if (tipo === 'conversas') await stat(caminho(tipo, id));
      await gravarAtomico(caminho(tipo, id), tipo === 'agentes' ? valor : JSON.stringify(valor, null, 2));
    },
    async excluir(tipo, id) { if (!['conversas', 'agentes'].includes(tipo)) throw new Error('Tipo inválido.'); await rm(caminho(tipo, id)); },
    async renomearConversa(id, titulo) {
      if (typeof titulo !== 'string' || !titulo.trim() || titulo.length > 100) throw new Error('Título inválido. Use entre 1 e 100 caracteres.');
      const conversa = await this.ler('conversas', id);
      const novoBase = nomeConversa(titulo, new Date(conversa.criadaEm));
      const conteudo = { ...conversa, titulo: titulo.trim(), atualizadaEm: new Date().toISOString() };
      for (let numero = 1; numero <= 10_000; numero++) {
        const novoId = numero === 1 ? novoBase : `${novoBase}--${numero}`;
        if (novoId === id) { await this.gravar('conversas', id, conteudo); return { ...conteudo, id }; }
        try {
          await gravarAtomico(caminho('conversas', novoId), JSON.stringify({ ...conteudo, id: novoId }, null, 2), true);
          await rm(caminho('conversas', id));
          return { ...conteudo, id: novoId };
        } catch (erro) { if (erro.code !== 'EEXIST') throw erro; }
      }
      throw new Error('Nome indisponível. Escolha outro título.');
    },
    async salvarResposta({ nome, extensao = 'md', texto }) {
      if (typeof nome !== 'string' || !/^[\p{L}\p{N}][\p{L}\p{N} _-]{0,79}$/u.test(nome) || /^(con|prn|aux|nul|com[0-9]|lpt[0-9])$/i.test(nome) || !['md', 'txt'].includes(extensao) || typeof texto !== 'string' || !texto.trim() || texto.length > 200_000) throw new Error('Nome inválido. Use até 80 letras, números, espaços, hífen ou sublinhado e formato md ou txt.');
      for (let numero = 1; numero <= 10_000; numero++) {
        const arquivo = `${nome}${numero === 1 ? '' : `-${numero}`}.${extensao}`;
        try { await gravarAtomico(join(pasta, 'salvos', arquivo), texto, true); return { arquivo, caminho: `dados/salvos/${arquivo}` }; }
        catch (erro) { if (erro.code !== 'EEXIST') throw erro; }
      }
      throw new Error('Nome indisponível. Escolha outro nome.');
    },
    async listar(tipo) {
      if (!['conversas', 'agentes'].includes(tipo)) throw new Error('Tipo inválido.');
      const extensao = tipo === 'agentes' ? '.md' : '.json';
      const nomes = (await readdir(join(pasta, tipo), { withFileTypes: true })).filter(entrada => entrada.isFile() && entrada.name.endsWith(extensao) && /^[a-z0-9][a-z0-9_-]{0,63}\.(json|md)$/.test(entrada.name)).map(entrada => entrada.name);
      if (tipo === 'conversas') {
        const resumos = await Promise.all(nomes.map(async nome => {
          try {
            const id = nome.slice(0, -extensao.length);
            const informacoes = await stat(caminho(tipo, id));
            return { id, titulo: id.replace(/^\d{4}-\d{2}-\d{2}-/, '').replace(/--\d+$/, '').replace(/[-_]+/g, ' '), atualizadaEm: informacoes.mtime.toISOString() };
          } catch (erro) { if (erro.code === 'ENOENT') return null; throw erro; }
        }));
        return resumos.filter(Boolean).sort((anterior, atual) => atual.atualizadaEm.localeCompare(anterior.atualizadaEm) || anterior.id.localeCompare(atual.id));
      }
      return Promise.all(nomes.map(nome => this.ler(tipo, nome.slice(0, -extensao.length))));
    }
  };
}
