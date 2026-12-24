// Rotas do agente Dev. Ligadas ao servidor por criarRotasDev; nada aqui conhece o nome de uma IA.
import { randomUUID } from 'node:crypto';
import { access } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { executar, localizarPrograma } from '../processos.mjs';
import { listarProjetos, projetoCitado, validarProjeto } from './area.mjs';
import { commitArquivos, desfazer, enviar, pendentes } from './git.mjs';
import { chamadasPrevistas, conferirProjeto, decidirRitmo, escolherEquipe, executarTarefaDev } from './tarefa.mjs';
import { decidirNivel, validarNiveis } from '../nivel.mjs';

const existe = caminho => access(caminho).then(() => true, () => false);

export function criarRotasDev({ dados, conectores, pedidos, conversasAtivas, problema, lerCorpo, json, abrirPasta, verPagina, testarProtecao, previas, programaGit = localizarPrograma('git'), aoTerminar = () => {} }) {
  // Nível no Dev: Automático decide pelas mesmas regras locais do chat.
  const nivelDev = async (pedido, escolhido) => escolhido === 'automatico' || !escolhido ? decidirNivel(pedido, await dados.ler('niveis').then(validarNiveis).catch(() => validarNiveis({}))).nivel : escolhido;
  const protecoes = new Map();
  const protecao = conector => {
    if (testarProtecao) return testarProtecao(conector);
    if (!protecoes.has(conector.id)) protecoes.set(conector.id, Promise.resolve().then(() => conector.testarProtecao()).catch(erro => ({ aprovado: false, motivo: erro.message })));
    return protecoes.get(conector.id);
  };
  async function agenteDev() {
    const agentes = await dados.listar('agentes').catch(() => []);
    const agente = agentes.find(item => item.tipo === 'execucao' && item.area);
    if (!agente) return null;
    if (!await existe(agente.area)) return { ...agente, indisponivel: 'A área de projetos do Dev não foi encontrada: confira o campo "area" do agente.' };
    if (!programaGit) return { ...agente, indisponivel: 'Git não encontrado. Instale o Git para usar o Dev.' };
    return agente;
  }
  const usados = async () => { try { return await dados.ler('dev-usados'); } catch { return {}; } };
  const usos = () => Object.fromEntries(conectores.map(conector => [conector.id, conector.usoAtual?.() ?? {}]));

  return async function rotaDev({ rota, metodo, pedido, resposta }) {
    if (rota === '/api/dev' && metodo === 'GET') {
      const agente = await agenteDev();
      if (!agente) return json(resposta, 200, { disponivel: false, motivo: 'Agente Dev não instalado.' }), true;
      if (agente.indisponivel) return json(resposta, 200, { disponivel: false, motivo: agente.indisponivel }), true;
      return json(resposta, 200, { disponivel: true, agente: { id: agente.id, nome: agente.nome }, projetos: await listarProjetos(agente.area, await usados()) }), true;
    }
    if (rota === '/api/dev/previsao' && metodo === 'POST') {
      const corpo = await lerCorpo(pedido);
      const agente = await agenteDev();
      if (!agente || agente.indisponivel) return json(resposta, 200, { disponivel: false }), true;
      const citado = projetoCitado(String(corpo.pedido ?? ''), await listarProjetos(agente.area));
      const equipe = escolherEquipe(agente, conectores, usos());
      return json(resposta, 200, { disponivel: true, ...citado, chamadas: chamadasPrevistas(decidirRitmo({ ritmo: corpo.ritmo, projeto: citado.projeto, pedido: String(corpo.pedido ?? '') })), ritmo: decidirRitmo({ ritmo: corpo.ritmo, projeto: citado.projeto, pedido: String(corpo.pedido ?? '') }), guardar: Boolean(equipe.guardar), avisos: equipe.avisos ?? [] }), true;
    }
    if (rota === '/api/dev/tarefa' && metodo === 'POST') {
      if (pedidos.size) throw problema(409, 'Já há um pedido em andamento. Aguarde terminar ou cancele.');
      const corpo = await lerCorpo(pedido);
      if (typeof corpo.pedido !== 'string' || !corpo.pedido.trim() || corpo.pedido.length > 20_000) throw problema(400, 'Pedido inválido. Escreva o que o Dev deve construir.');
      if (corpo.ritmo != null && !['rapido', 'completo'].includes(corpo.ritmo)) throw problema(400, 'Ritmo inválido. Escolha Rápido ou Completo.');
      const agente = await agenteDev();
      if (!agente || agente.indisponivel) throw problema(409, agente?.indisponivel ?? 'Agente Dev não instalado.');
      if (corpo.projeto != null) await validarProjeto(agente.area, corpo.projeto);
      // Equipe pelo uso restante: espera a leitura (no máximo uma por minuto, com prazo de 10 s) antes de escolher quem executa.
      await Promise.race([Promise.allSettled(conectores.map(conector => conector.uso?.())), new Promise(concluir => setTimeout(concluir, 10_000))]);
      const configuracoes = await dados.ler('configuracoes');
      const id = randomUUID();
      const controlador = new AbortController();
      pedidos.set(id, controlador);
      let conversa;
      try {
        if (corpo.conversaId) {
          conversa = { ...await dados.ler('conversas', validarIdSimples(corpo.conversaId)), id: corpo.conversaId };
          conversa.mensagens.push({ papel: 'usuario', texto: corpo.pedido, grupo: id });
          await dados.gravar('conversas', conversa.id, conversa);
        } else {
          conversa = await dados.iniciarConversa(corpo.pedido);
          conversa.mensagens.at(-1).grupo = id;
        }
        conversasAtivas.add(conversa.id);
      } catch (erro) { pedidos.delete(id); throw erro; }
      resposta.writeHead(200, { 'content-type': 'application/x-ndjson; charset=utf-8', 'X-Accel-Buffering': 'no' });
      // Fechar a janela não cancela: o trabalho segue e o resultado fica na conversa.
      const emitir = evento => { if (!resposta.destroyed && !resposta.writableEnded) resposta.write(JSON.stringify(evento) + '\n'); };
      emitir({ tipo: 'inicio', id, conversaId: conversa.id, agente: 'dev', chamadas: chamadasPrevistas(decidirRitmo({ ritmo: corpo.ritmo, projeto: corpo.projeto, pedido: corpo.pedido })) });
      const inicio = Date.now();
      let resultado;
      try {
        resultado = await executarTarefaDev({ pedido: corpo.pedido, agente, projeto: corpo.projeto ?? null, ritmo: corpo.ritmo ?? null, conectores, usos: usos(), programaGit, emitir, sinal: controlador.signal, pastaDados: dados.pasta, testarProtecao: protecao, verPagina, esforco: await nivelDev(corpo.pedido, corpo.esforco ?? configuracoes.esforco), modelos: configuracoes.modelos ?? {} });
      } catch (erro) { resultado = { erro: erro.message }; }
      try {
        const dev = { pedido: corpo.pedido.slice(0, 4000), executor: resultado.executor ?? null, projeto: resultado.projeto ?? null, commit: resultado.commit ?? null, partida: resultado.partida ?? null, arquivos: resultado.arquivos ?? [], pagina: Boolean(resultado.pagina && !resultado.pagina.erro), ritmo: resultado.ritmo ?? null, tamanho: resultado.tamanho ?? null, testes: resultado.testes ?? [], envio: resultado.envio ?? null, bloqueio: resultado.bloqueio ?? null, avisos: resultado.avisos ?? [], dependencias: resultado.dependencias ?? [], prints: resultado.pagina?.pasta ?? null, tokens: resultado.tokens ?? [], segundos: Math.round((Date.now() - inicio) / 1000), cancelado: Boolean(resultado.cancelado), erro: resultado.erro ?? null };
        const mensagem = { id: randomUUID(), papel: 'assistente', agente: 'dev', grupo: id, ia: resultado.tokens?.at(-1)?.ia ?? null, motivo: 'agente Dev', texto: resultado.erro ? 'O Dev não conseguiu terminar: ' + resultado.erro : resultado.relato, final: !resultado.erro && !resultado.cancelado, tokens: null, dev };
        conversa.mensagens.push(mensagem);
        conversa.atualizadaEm = new Date().toISOString();
        await dados.gravar('conversas', conversa.id, conversa);
        if (resultado.projeto) { const lista = await usados(); lista[resultado.projeto] = new Date().toISOString(); await dados.gravar('dev-usados', null, lista); }
        emitir({ tipo: 'dev-final', mensagem });
      } finally {
        pedidos.delete(id);
        conversasAtivas.delete(conversa.id);
        if (!resposta.writableEnded) resposta.end();
        aoTerminar();
      }
      return true;
    }
    // Prévia do projeto no painel. Projeto que precisa de servidor (Vite, React, Next): versão montada em dist ou o último print, com aviso.
    if (rota === '/api/dev/previa' && metodo === 'POST') {
      const corpo = await lerCorpo(pedido);
      const agente = await agenteDev();
      if (!agente || agente.indisponivel) throw problema(409, 'Agente Dev indisponível.');
      const pasta = await validarProjeto(agente.area, corpo.projeto);
      let raiz = pasta; let arquivo = 'index.html'; let aviso = null;
      const pacote = await import('node:fs/promises').then(fs => fs.readFile(join(pasta, 'package.json'), 'utf8')).then(JSON.parse).catch(() => null);
      const precisaServidor = pacote && /"(vite|react-scripts|next|@sveltejs\/kit|nuxt|astro)"/.test(JSON.stringify({ ...pacote.dependencies, ...pacote.devDependencies }));
      if (precisaServidor) {
        if (await existe(join(pasta, 'dist', 'index.html'))) { raiz = join(pasta, 'dist'); aviso = 'Este projeto precisa de servidor para rodar; mostrando a versão montada em dist, que pode estar desatualizada.'; }
        else {
          const prints = join(dados.pasta, 'dev-prints', corpo.projeto.replace(/[^a-z0-9-]/gi, '-').slice(0, 60));
          const ultima = (await import('node:fs/promises').then(fs => fs.readdir(prints)).catch(() => [])).sort().at(-1);
          if (!ultima) throw problema(404, 'Este projeto precisa de servidor para rodar e ainda não tem versão montada nem print. Peça ao Dev para montar.');
          raiz = join(prints, ultima); arquivo = '1440.png'; aviso = 'Este projeto precisa de servidor para rodar; mostrando o último print dos testes.';
        }
      } else if (!await existe(join(pasta, 'index.html'))) throw problema(404, 'Este projeto não tem uma página index.html para mostrar.');
      const token = await previas.criar(raiz, arquivo);
      return json(resposta, 200, { arquivos: [{ nome: corpo.projeto, token, tipo: arquivo.endsWith('.png') ? 'imagem' : 'site', url: '/previa/' + token + '/' + arquivo, internet: false }], aviso }), true;
    }
    // Conferência à outra IA, só quando o Alisson pede depois do Rápido: 1 chamada, só leitura.
    if (rota === '/api/dev/conferir' && metodo === 'POST') {
      if (pedidos.size) throw problema(409, 'Aguarde o pedido atual terminar.');
      const corpo = await lerCorpo(pedido);
      const agente = await agenteDev();
      if (!agente || agente.indisponivel) throw problema(409, 'Agente Dev indisponível.');
      const conversa = await dados.ler('conversas', validarIdSimples(corpo.conversaId));
      const origem = conversa.mensagens.find(mensagem => mensagem.id === corpo.mensagemId && mensagem.dev?.projeto);
      if (!origem) throw problema(404, 'Resposta do Dev não encontrada.');
      const id = randomUUID(); const controlador = new AbortController(); pedidos.set(id, controlador);
      try {
        const configuracoes = await dados.ler('configuracoes');
        const resultado = await conferirProjeto({ agente, projeto: origem.dev.projeto, pedido: origem.dev.pedido ?? '', conectores, usos: usos(), executorAnterior: origem.dev.executor, sinal: controlador.signal, esforco: await nivelDev(origem.dev.pedido ?? '', configuracoes.esforco), modelos: configuracoes.modelos ?? {} });
        const mensagem = { id: randomUUID(), papel: 'assistente', agente: 'dev', ia: resultado.ia ?? null, motivo: 'conferência pedida', texto: resultado.erro ? 'A conferência não terminou: ' + resultado.erro : '**Conferência**\n\n' + resultado.texto, final: !resultado.erro, tokens: null, dev: { projeto: origem.dev.projeto, conferencia: true, tokens: resultado.tokens ?? [] } };
        conversa.mensagens.push(mensagem); conversa.atualizadaEm = new Date().toISOString();
        await dados.gravar('conversas', conversa.id, conversa);
        return json(resposta, 200, { mensagem }), true;
      } finally { pedidos.delete(id); aoTerminar(); }
    }
    if (rota === '/api/dev/abrir' && metodo === 'POST') {
      const corpo = await lerCorpo(pedido);
      const agente = await agenteDev();
      if (!agente || agente.indisponivel) throw problema(409, 'Agente Dev indisponível.');
      const pasta = await validarProjeto(agente.area, corpo.projeto);
      if (corpo.alvo === 'pagina') {
        const pagina = join(pasta, 'index.html');
        if (!await existe(pagina)) throw problema(404, 'Este projeto não tem uma página index.html para abrir.');
        await abrirPasta(pagina);
      } else await abrirPasta(pasta);
      return json(resposta, 200, { aberto: true }), true;
    }
    if (rota === '/api/dev/desfazer' && metodo === 'POST') {
      if (pedidos.size) throw problema(409, 'Aguarde o pedido atual terminar.');
      const corpo = await lerCorpo(pedido);
      const agente = await agenteDev();
      if (!agente || agente.indisponivel) throw problema(409, 'Agente Dev indisponível.');
      const pasta = await validarProjeto(agente.area, corpo.projeto);
      const commit = await desfazer(programaGit, pasta, corpo.commit);
      return json(resposta, 200, { commit, envio: await enviar(programaGit, pasta) }), true;
    }
    if (rota === '/api/dev/instalar' && metodo === 'POST') {
      if (pedidos.size) throw problema(409, 'Aguarde o pedido atual terminar.');
      const corpo = await lerCorpo(pedido);
      if (typeof corpo.nome !== 'string' || !/^(@[a-z0-9][a-z0-9._-]*\/)?[a-z0-9][a-z0-9._-]{0,100}$/.test(corpo.nome)) throw problema(400, 'Nome de dependência inválido.');
      const agente = await agenteDev();
      if (!agente || agente.indisponivel) throw problema(409, 'Agente Dev indisponível.');
      const pasta = await validarProjeto(agente.area, corpo.projeto);
      if ((await pendentes(programaGit, pasta)).length) throw problema(409, 'O projeto tem alterações sem commit. Resolva antes de instalar.');
      const npm = join(dirname(process.execPath), 'node_modules', 'npm', 'bin', 'npm-cli.js');
      const resultado = await executar({ comando: process.execPath, prefixo: [npm] }, ['install', '--save', '--ignore-scripts', corpo.nome], { cwd: pasta, tempoMs: 300_000 });
      if (resultado.codigo !== 0) throw problema(500, 'A instalação falhou. Confira a internet e o nome da dependência.');
      const arquivos = (await pendentes(programaGit, pasta)).map(item => item.arquivo).filter(arquivo => !arquivo.startsWith('node_modules/'));
      const commit = await commitArquivos(programaGit, pasta, arquivos, `Instala ${corpo.nome}`);
      return json(resposta, 200, { commit }), true;
    }
    return false;
  };
}

function validarIdSimples(id) { if (typeof id !== 'string' || !/^[a-z0-9][a-z0-9_-]{0,90}$/.test(id)) throw Object.assign(new Error('Conversa inválida.'), { status: 400 }); return id; }
