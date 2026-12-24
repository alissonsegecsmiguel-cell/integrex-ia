// Cliente IMAP mínimo, só de leitura. Comandos permitidos numa lista fechada: não existe função de enviar, apagar, mover ou marcar.
// TLS com certificado validado (node:tls). EXAMINE abre a caixa sem alterar nada e BODY.PEEK não marca como lida.
import { connect as conectarTls } from 'node:tls';

const permitidos = /^(CAPABILITY|LOGIN "[^"\r\n]*" "[^"\r\n]*"|EXAMINE "INBOX"|UID SEARCH UID \d+:\*|UID FETCH [\d,:]+ \(UID BODY\.PEEK\[HEADER\.FIELDS \([A-Z\- ]+\)\] BODY\.PEEK\[TEXT\]<0\.\d+>\)|LOGOUT)$/;
export const camposCabecalho = 'FROM TO CC SUBJECT DATE MESSAGE-ID CONTENT-TYPE CONTENT-TRANSFER-ENCODING LIST-UNSUBSCRIBE LIST-ID PRECEDENCE AUTO-SUBMITTED X-FORWARDED-FOR X-FORWARDED-TO DELIVERED-TO X-ORIGINAL-TO RETURN-PATH';

export function comandoPermitido(comando) { return permitidos.test(comando); }

const aspas = texto => '"' + String(texto).replace(/[\\"]/g, '\\$&') + '"';

// Lê respostas IMAP com literais {n}. "socket" é qualquer fluxo duplex (TLS de verdade ou o servidor simulado dos testes).
function sessao(socket, { prazoMs = 20_000 } = {}) {
  let buffer = Buffer.alloc(0);
  let esperando = null;
  let numero = 0;
  const linhas = [];
  let erroConexao = null;
  socket.on('data', pedaco => { buffer = Buffer.concat([buffer, pedaco]); processar(); });
  socket.on('error', erro => { erroConexao = erro; esperando?.rejeitar(erro); });
  socket.on('close', () => { if (esperando) esperando.rejeitar(erroConexao ?? new Error('A conexão com o e-mail foi fechada.')); });
  function processar() {
    for (;;) {
      const fim = buffer.indexOf('\r\n');
      if (fim < 0) return;
      let linha = buffer.subarray(0, fim).toString('latin1');
      const literal = /\{(\d+)\}$/.exec(linha);
      if (literal) {
        const tamanho = Number(literal[1]);
        if (buffer.length < fim + 2 + tamanho) return;
        const dados = buffer.subarray(fim + 2, fim + 2 + tamanho);
        buffer = buffer.subarray(fim + 2 + tamanho);
        linhas.push({ linha, literal: dados });
        continue;
      }
      buffer = buffer.subarray(fim + 2);
      linhas.push({ linha });
      if (esperando && (linha.startsWith(esperando.tag + ' ') || (esperando.tag === '*' && linha.startsWith('* ')))) {
        const atual = esperando; esperando = null; clearTimeout(atual.timer);
        const respostas = linhas.splice(0);
        if (atual.tag !== '*' && !/^\S+ OK/i.test(linha)) atual.rejeitar(Object.assign(new Error(linha.replace(/^\S+ (NO|BAD) /i, '')), { imap: linha }));
        else atual.concluir(respostas);
      }
    }
  }
  const aguardar = tag => new Promise((concluir, rejeitar) => {
    if (erroConexao) return rejeitar(erroConexao);
    const timer = setTimeout(() => { esperando = null; rejeitar(new Error('O e-mail demorou para responder.')); socket.destroy(); }, prazoMs);
    esperando = { tag, concluir, rejeitar, timer };
    processar();
  });
  return {
    saudacao: () => aguardar('*'),
    async enviar(comando) {
      if (!comandoPermitido(comando)) throw new Error('Comando IMAP não permitido: ' + comando.split(' ')[0]);
      const tag = 'A' + String(++numero).padStart(3, '0');
      const espera = aguardar(tag);
      socket.write(tag + ' ' + comando + '\r\n');
      return espera;
    }
  };
}

// Busca as mensagens novas desde o último UID lido, no máximo "limite" por vez. Devolve cabeçalhos e o começo do texto.
export async function buscarNovas({ host = 'imap.gmail.com', porta = 993, usuario, senha, desdeUid = 0, uidValidity = null, limite = 60, conectar }) {
  const semConexao = () => Object.assign(new Error('Sem conexão com o e-mail. Confira a internet.'), { status: 503 });
  const socket = conectar ? await conectar().catch(() => { throw semConexao(); }) : await new Promise((concluir, rejeitar) => {
    const conexao = conectarTls({ host, port: porta, servername: host, rejectUnauthorized: true, minVersion: 'TLSv1.2' }, () => concluir(conexao));
    conexao.once('error', erro => rejeitar(Object.assign(semConexao(), { causa: erro.code })));
  });
  const imap = sessao(socket);
  try {
    await imap.saudacao();
    try { await imap.enviar('LOGIN ' + aspas(usuario) + ' ' + aspas(senha)); }
    catch { throw Object.assign(new Error('O e-mail recusou o login. Confira o endereço da caixa e a senha de app.'), { status: 401 }); }
    const caixa = await imap.enviar('EXAMINE "INBOX"');
    const validade = Number(/UIDVALIDITY (\d+)/i.exec(caixa.map(item => item.linha).join('\n'))?.[1] ?? 0) || null;
    const inicio = uidValidity && validade && uidValidity !== validade ? 1 : desdeUid + 1;
    const busca = await imap.enviar('UID SEARCH UID ' + inicio + ':*');
    const uids = (/^\* SEARCH ?(.*)$/im.exec(busca.map(item => item.linha).join('\n'))?.[1] ?? '').split(/\s+/).map(Number).filter(uid => uid >= inicio).sort((a, b) => a - b);
    const escolhidos = uids.slice(-limite);
    const mensagens = [];
    if (escolhidos.length) {
      const resposta = await imap.enviar('UID FETCH ' + escolhidos.join(',') + ' (UID BODY.PEEK[HEADER.FIELDS (' + camposCabecalho + ')] BODY.PEEK[TEXT]<0.6000>)');
      let atual = null;
      for (const item of resposta) {
        const uid = /\bUID (\d+)/.exec(item.linha)?.[1];
        if (/^\* \d+ FETCH/.test(item.linha)) { atual = { uid: Number(uid ?? 0), cabecalho: '', texto: Buffer.alloc(0) }; mensagens.push(atual); }
        if (!atual) continue;
        if (uid && !atual.uid) atual.uid = Number(uid);
        if (item.literal && /HEADER\.FIELDS/i.test(item.linha)) { const utf8 = item.literal.toString('utf8'); atual.cabecalho = utf8.includes('�') ? item.literal.toString('latin1') : utf8; }
        else if (item.literal && /BODY\[TEXT\]/i.test(item.linha)) atual.texto = item.literal;
      }
    }
    return { mensagens, uidValidity: validade, ultimoUid: uids.at(-1) ?? desdeUid, mais: uids.length > escolhidos.length ? uids.length - escolhidos.length : 0 };
  } finally {
    try { await imap.enviar('LOGOUT'); } catch {}
    socket.destroy();
  }
}
