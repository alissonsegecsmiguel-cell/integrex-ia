import { createServer, get } from 'node:http';
import { randomBytes, randomUUID, timingSafeEqual } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { conectores as listaPadrao, modosDisponiveis } from './conectores/lista.mjs';
import { criarDados, lerAgente, validarId } from './dados.mjs';
import { montarContexto } from './contexto.mjs';
import { escolherConector, validarRegras } from './regras.mjs';
import { erroPadrao } from './erros.mjs';
import { encerrarProcessos } from './processos.mjs';

const raiz = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const limiteCorpo = 400_000;
const csp = "default-src 'self'; script-src 'self'; style-src 'self'; connect-src 'self'; img-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'";

function problema(status, mensagem) { return Object.assign(new Error(mensagem), { status }); }
function json(resposta, status, valor) { resposta.writeHead(status, { 'content-type': 'application/json; charset=utf-8' }); resposta.end(JSON.stringify(valor)); }
function compararCodigo(recebido, esperado) { return typeof recebido === 'string' && /^[a-f0-9]{64}$/.test(recebido) && timingSafeEqual(Buffer.from(recebido), Buffer.from(esperado)); }

async function lerCorpo(pedido) {
  if (!/^application\/json(?:;|$)/i.test(pedido.headers['content-type'] ?? '')) throw problema(415, 'Envie os dados no formato JSON.');
  let total = 0;
  const partes = [];
  for await (const pedaco of pedido) {
    total += pedaco.length;
    if (total > limiteCorpo) throw problema(413, 'O envio passou do tamanho permitido. Envie um pedido menor.');
    partes.push(pedaco);
  }
  try {
    const valor = JSON.parse(Buffer.concat(partes).toString('utf8'));
    if (!valor || typeof valor !== 'object' || Array.isArray(valor)) throw new Error();
    return valor;
  } catch { throw problema(400, 'Não foi possível ler os dados. Envie um objeto JSON válido.'); }
}

function validarMensagens(mensagens) {
  if (!Array.isArray(mensagens) || mensagens.length > 500) throw problema(400, 'Conversa inválida. Use até 500 mensagens.');
  return mensagens.map(mensagem => {
    if (!mensagem || !['usuario', 'assistente'].includes(mensagem.papel) || typeof mensagem.texto !== 'string' || mensagem.texto.length > 50_000) throw problema(400, 'Mensagem inválida. Confira o texto e tente novamente.');
    return { papel: mensagem.papel, texto: mensagem.texto, ...(mensagem.ia == null ? {} : { ia: validarId(mensagem.ia) }), ...(mensagem.final === false ? { final: false } : {}), ...(mensagem.descartada ? { descartada: true } : {}), ...(mensagem.etapa ? { etapa: true } : {}) };
  });
}

function validarConfiguracoes(valor, lista) {
  if (!Number.isInteger(valor.historico) || valor.historico < 0 || valor.historico > 30 || !Number.isInteger(valor.limiteContexto) || valor.limiteContexto < 0 || valor.limiteContexto > 12_000 || !['economico', 'caprichado'].includes(valor.esforco) || !['claro', 'escuro', 'sistema'].includes(valor.tema)) throw problema(400, 'Configurações inválidas. Confira histórico, esforço e tema.');
  const modelos = Object.fromEntries(lista.map(conector => {
    const modelo = valor.modelos?.[conector.id] ?? null;
    const nomes = modelo && typeof modelo === 'object' && !Array.isArray(modelo) ? [modelo.economico ?? null, modelo.caprichado ?? null] : [modelo];
    if (nomes.some(nome => nome !== null && (typeof nome !== 'string' || !/^[a-zA-Z0-9][a-zA-Z0-9._:/-]{0,99}$/.test(nome)))) throw problema(400, 'Nome do modelo inválido. Confira o nome informado pelo programa.');
    if (modelo && typeof modelo === 'object') return [conector.id, { economico: nomes[0], caprichado: nomes[1] }];
    return [conector.id, modelo];
  }));
  return { historico: valor.historico, limiteContexto: valor.limiteContexto, esforco: valor.esforco, tema: valor.tema, modelos };
}

export async function criarServidor({ porta = 5190, conectores = listaPadrao, pastaDados = join(raiz, 'dados'), pastaExemplos = join(raiz, 'exemplos') } = {}) {
  if (!conectores.length || new Set(conectores.map(conector => conector.id)).size !== conectores.length) throw new Error('A lista de IAs está vazia ou contém identificadores repetidos.');
  for (const conector of conectores) validarId(conector.id);
  const dados = await criarDados(pastaDados, pastaExemplos, conectores);
  const codigoSessao = randomBytes(32).toString('hex');
  const pedidos = new Map();
  const conversasAtivas = new Set();
  const leiturasUso = new Set();
  let fechando = false;
  let endereco;
  function consultarUso(conector) {
    if (fechando || conector.tipo === 'api') return Promise.resolve(conector.usoAtual());
    const leitura = Promise.resolve().then(() => conector.uso());
    leiturasUso.add(leitura);
    leitura.finally(() => leiturasUso.delete(leitura)).catch(() => {});
    return leitura;
  }
  const servidor = createServer(async (pedido, resposta) => {
    resposta.setHeader('Content-Security-Policy', csp);
    resposta.setHeader('X-Content-Type-Options', 'nosniff');
    resposta.setHeader('Referrer-Policy', 'no-referrer');
    resposta.setHeader('Cache-Control', 'no-store');
    resposta.setHeader('X-Frame-Options', 'DENY');
    try {
      const host = `127.0.0.1:${servidor.address().port}`;
      if (pedido.headers.host !== host) throw problema(403, 'Endereço recusado. Abra o sistema pelo endereço local indicado.');
      if (pedido.headers.origin && pedido.headers.origin !== endereco) throw problema(403, 'Origem recusada. Use a janela local do sistema.');
      if (pedido.headers['sec-fetch-site'] === 'cross-site') throw problema(403, 'Origem recusada. Use a janela local do sistema.');
      const url = new URL(pedido.url, endereco);
      const rota = url.pathname;
      const metodo = pedido.method;
      const modifica = !['GET', 'HEAD'].includes(metodo);
      if (modifica && (pedido.headers.origin !== endereco || !compararCodigo(pedido.headers['x-ix-sessao'], codigoSessao))) throw problema(403, 'Código de sessão inválido. Reabra a janela do sistema.');
      if (rota === '/api/identidade' && metodo === 'GET') return json(resposta, 200, { aplicativo: 'integrex-ia', versao: 1 });
      if (rota === '/api/sessao' && metodo === 'GET') return json(resposta, 200, { codigo: codigoSessao, aplicativo: 'integrex-ia' });
      if (rota.startsWith('/api/') && !compararCodigo(pedido.headers['x-ix-sessao'], codigoSessao)) throw problema(403, 'Código de sessão inválido. Reabra a janela do sistema.');
      if (rota === '/api/conectores' && metodo === 'GET') return json(resposta, 200, { conectores: await Promise.all(conectores.map(async conector => ({ id: conector.id, nome: conector.nome, tipo: conector.tipo, cobranca: conector.cobranca, ...(conector.tipo === 'api' ? { habilitado: false, aviso: 'Cobrança por uso. Este conector precisa ser habilitado após aceitar o custo.' } : {}), situacao: await conector.situacao() }))), modos: modosDisponiveis(conectores) });
      if (rota === '/api/uso' && metodo === 'GET') return json(resposta, 200, conectores.map(conector => ({ id: conector.id, nome: conector.nome, ...conector.usoAtual() })));
      if (rota === '/api/uso' && metodo === 'POST') {
        await lerCorpo(pedido);
        return json(resposta, 200, await Promise.all(conectores.map(async conector => ({ id: conector.id, nome: conector.nome, ...(pedidos.size ? conector.usoAtual() : await consultarUso(conector)) }))));
      }
      if (rota === '/api/configuracoes') {
        if (metodo === 'GET') return json(resposta, 200, await dados.ler('configuracoes'));
        if (metodo === 'PUT') { const valor = validarConfiguracoes(await lerCorpo(pedido), conectores); await dados.gravar('configuracoes', null, valor); return json(resposta, 200, valor); }
      }
      if (rota === '/api/regras') {
        if (metodo === 'GET') return json(resposta, 200, { regras: await dados.ler('regras'), ias: conectores.map(({ id, nome }) => ({ id, nome })) });
        if (metodo === 'PUT') {
          const corpo = await lerCorpo(pedido);
          let regras;
          try { regras = validarRegras(corpo.regras, conectores); } catch { throw problema(400, 'Regras inválidas. Confira IA, palavras e peso.'); }
          await dados.gravar('regras', null, regras);
          return json(resposta, 200, { regras });
        }
      }
      if (rota === '/api/conversas' && metodo === 'GET') return json(resposta, 200, await dados.listar('conversas'));
      if (rota === '/api/agentes' && metodo === 'GET') return json(resposta, 200, await dados.listar('agentes'));
      const recurso = /^\/api\/(conversas|agentes)\/([^/]+)$/.exec(rota);
      if (recurso) {
        const [, tipo, nome] = recurso;
        const id = validarId(decodeURIComponent(nome));
        if (metodo === 'GET') return json(resposta, 200, await dados.ler(tipo, id));
        if (tipo === 'conversas' && ['PUT', 'DELETE'].includes(metodo) && conversasAtivas.has(id)) throw problema(409, 'Essa conversa está recebendo uma resposta. Aguarde ou cancele antes de alterá-la.');
        if (metodo === 'DELETE') {
          if (tipo === 'conversas' && (await lerCorpo(pedido)).confirmado !== true) throw problema(400, 'Confirme a exclusão desta conversa antes de continuar.');
          await dados.excluir(tipo, id);
          return json(resposta, 200, { excluido: true });
        }
        if (metodo === 'PUT') {
          const corpo = await lerCorpo(pedido);
          if (tipo === 'agentes') {
            if (typeof corpo.texto !== 'string' || corpo.texto.length > 12_000) throw problema(400, 'Agente inválido. Use até 12.000 caracteres.');
            const agente = lerAgente(corpo.texto, id);
            if (!conectores.some(conector => conector.id === agente.ia)) throw problema(400, 'A IA do agente não está configurada. Escolha uma das IAs disponíveis.');
            await dados.gravar(tipo, id, corpo.texto);
            return json(resposta, 200, agente);
          }
          if (typeof corpo.titulo !== 'string' || corpo.titulo.length > 100) throw problema(400, 'Título inválido. Use até 100 caracteres.');
          const existente = await dados.ler(tipo, id);
          const conversa = { ...existente, id, titulo: corpo.titulo, atualizadaEm: new Date().toISOString(), mensagens: validarMensagens(corpo.mensagens) };
          await dados.gravar(tipo, id, conversa);
          return json(resposta, 200, conversa);
        }
      }
      if (rota === '/api/cancelar' && metodo === 'POST') {
        const corpo = await lerCorpo(pedido);
        const controlador = pedidos.get(corpo.id);
        if (!controlador) throw problema(404, 'Esse pedido já terminou. Você pode enviar outro.');
        controlador.abort();
        return json(resposta, 200, { cancelado: true });
      }
      if (rota === '/api/enviar' && metodo === 'POST') {
        if (pedidos.size) throw problema(409, 'Já há um pedido em andamento. Aguarde ou cancele antes de enviar outro.');
        const corpo = await lerCorpo(pedido);
        const configuracoes = await dados.ler('configuracoes');
        const conversaId = corpo.conversaId == null ? null : validarId(corpo.conversaId);
        let conversa = conversaId ? { ...await dados.ler('conversas', conversaId), id: conversaId } : null;
        const mensagens = validarMensagens(conversa?.mensagens ?? corpo.mensagens ?? []);
        const contexto = montarContexto({ mensagens, pedido: corpo.pedido, semHistorico: corpo.semHistorico === true, quantidade: configuracoes.historico, limite: configuracoes.limiteContexto });
        const ultimaIa = conversa?.mensagens.findLast(mensagem => mensagem.papel === 'assistente' && mensagem.final !== false && !mensagem.descartada && !mensagem.etapa)?.ia;
        const escolha = corpo.conector ? { id: corpo.conector, motivo: 'IA escolhida por você.' } : escolherConector(corpo.pedido, await dados.ler('regras'), conectores, ultimaIa);
        const conector = conectores.find(item => item.id === escolha.id);
        if (!conector) throw problema(400, 'IA não encontrada. Escolha uma IA disponível.');
        if (conector.tipo === 'api') throw problema(403, 'Conector pago desligado. Aceite o aviso de custo nas configurações antes de ligar.');
        const agente = corpo.agente ? await dados.ler('agentes', validarId(corpo.agente)) : null;
        const esforco = corpo.esforco ?? configuracoes.esforco;
        if (!['economico', 'caprichado'].includes(esforco)) throw problema(400, 'Esforço inválido. Escolha Econômico ou Caprichado.');
        if (pedidos.size) throw problema(409, 'Já há um pedido em andamento. Aguarde ou cancele.');
        const id = randomUUID();
        const controlador = new AbortController();
        pedidos.set(id, controlador);
        if (conversa) conversasAtivas.add(conversa.id);
        try {
          if (conversa) {
            conversa.mensagens.push({ papel: 'usuario', texto: corpo.pedido });
            conversa.atualizadaEm = new Date().toISOString();
            await dados.gravar('conversas', conversa.id, conversa);
          } else conversa = await dados.iniciarConversa(corpo.pedido, mensagens);
          conversasAtivas.add(conversa.id);
        } catch (erro) { pedidos.delete(id); if (conversa) conversasAtivas.delete(conversa.id); throw erro; }
        resposta.writeHead(200, { 'content-type': 'application/x-ndjson; charset=utf-8', 'X-Accel-Buffering': 'no' });
        const escrever = evento => { if (!resposta.destroyed) resposta.write(JSON.stringify(evento) + '\n'); };
        resposta.once('close', () => { if (!resposta.writableEnded) controlador.abort(); });
        try {
          escrever({ tipo: 'inicio', id, conversaId: conversa.id, conector: conector.id, nome: conector.nome, motivo: escolha.motivo, contextoCortado: contexto.cortado, chamadas: 1 });
          const modelos = configuracoes.modelos?.[conector.id];
          const modelo = modelos && typeof modelos === 'object' ? modelos[esforco] : modelos;
          for await (const evento of conector.responder({ instrucoes: agente?.instrucoes ?? '', mensagens: contexto.mensagens, modelo: modelo ?? undefined, modelos, esforco, sinal: controlador.signal })) {
            if (evento.tipo === 'final') {
              conversa.mensagens.push({ papel: 'assistente', texto: evento.texto, ia: conector.id, motivo: escolha.motivo, tokens: evento.tokens ?? null });
              conversa.atualizadaEm = new Date().toISOString();
              try { await dados.gravar('conversas', conversa.id, conversa); }
              catch { escrever({ tipo: 'erro', erro: erroPadrao('falha_gravacao') }); return; }
            }
            escrever(evento);
          }
        } finally {
          pedidos.delete(id);
          conversasAtivas.delete(conversa.id);
          resposta.end();
          void consultarUso(conector).catch(() => {});
        }
        return;
      }
      if (rota === '/' && metodo === 'GET') { resposta.writeHead(200, { 'content-type': 'text/plain; charset=utf-8' }); return resposta.end('INTEGREX.IA — servidor pronto. A interface será montada após a aprovação do catálogo.'); }
      const arquivos = new Map([['/design-system/tokens.css', 'design-system/tokens.css'], ['/design-system/componentes.css', 'design-system/componentes.css']]);
      if (metodo === 'GET' && arquivos.has(rota)) { const texto = await readFile(join(raiz, 'publico', arquivos.get(rota))); resposta.writeHead(200, { 'content-type': 'text/css; charset=utf-8' }); return resposta.end(texto); }
      throw problema(404, 'Esse endereço não existe. Volte para a janela inicial.');
    } catch (erro) {
      if (resposta.headersSent) { if (!resposta.destroyed) resposta.end(JSON.stringify({ tipo: 'erro', erro: erroPadrao('falha_processo') }) + '\n'); return; }
      const status = erro.status ?? (erro.code === 'ENOENT' ? 404 : erro instanceof SyntaxError || erro instanceof URIError || erro.message?.includes('inválid') || erro.message?.startsWith('Pedido deve') ? 400 : 500);
      json(resposta, status, { erro: status === 500 ? 'Não foi possível concluir. Confira os arquivos locais e tente novamente.' : erro.code === 'ENOENT' ? 'Arquivo não encontrado. Atualize a lista e tente novamente.' : erro.message });
    }
  });
  servidor.requestTimeout = 310_000;
  servidor.headersTimeout = 10_000;
  servidor.maxHeadersCount = 40;
  await new Promise((concluir, rejeitar) => { servidor.once('error', rejeitar); servidor.listen(porta, '127.0.0.1', concluir); });
  endereco = `http://127.0.0.1:${servidor.address().port}`;
  for (const conector of conectores) void consultarUso(conector).catch(() => {});
  return {
    servidor, endereco,
    async fechar() {
      fechando = true;
      for (const controlador of pedidos.values()) controlador.abort();
      await encerrarProcessos();
      await Promise.allSettled([...leiturasUso]);
      await encerrarProcessos();
      servidor.closeAllConnections();
      await new Promise(concluir => servidor.close(concluir));
    }
  };
}

export async function sistemaExistente(porta = 5190) {
  return new Promise(concluir => {
    const pedido = get(`http://127.0.0.1:${porta}/api/identidade`, { timeout: 1000, headers: { Host: `127.0.0.1:${porta}` } }, resposta => {
      let texto = '';
      resposta.on('data', pedaco => { if (texto.length < 1000) texto += pedaco; });
      resposta.on('end', () => { try { const identidade = JSON.parse(texto); concluir(identidade.aplicativo === 'integrex-ia' && identidade.versao === 1); } catch { concluir(false); } });
    });
    pedido.on('timeout', () => pedido.destroy());
    pedido.on('error', () => concluir(false));
  });
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const sistema = await criarServidor();
    console.log(`INTEGREX.IA disponível em ${sistema.endereco}`);
    for (const sinal of ['SIGINT', 'SIGTERM']) process.once(sinal, async () => { await sistema.fechar(); process.exit(0); });
  } catch (erro) {
    if (erro.code === 'EADDRINUSE') {
      const proprio = await sistemaExistente();
      console.log(proprio ? 'INTEGREX.IA já está aberto em http://127.0.0.1:5190.' : 'A porta 5190 está sendo usada por outro programa. Feche esse programa ou libere a porta antes de tentar novamente.');
      if (!proprio) process.exitCode = 1;
    } else { console.error('Não foi possível iniciar. Confira os arquivos locais e tente novamente.'); process.exitCode = 1; }
  }
}
