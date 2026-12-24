import { spawn } from 'node:child_process';

const modo = process.argv[2];
if (modo === 'esperar') {
  const filho = spawn(process.execPath, ['-e', 'setTimeout(() => {}, 60000)'], { shell: false, windowsHide: true, stdio: 'ignore' });
  console.log(JSON.stringify({ tipo: 'pronto', filho: filho.pid }));
  setTimeout(() => {}, 60_000);
} else {
  const partes = [];
  for await (const parte of process.stdin) partes.push(parte);
  const texto = Buffer.concat(partes).toString('utf8');
  if (modo === 'ambiente') {
    const chaves = ['ANTHROPIC_API_KEY', 'ANTHROPIC_AUTH_TOKEN', 'OPENAI_API_KEY', 'CODEX_API_KEY'];
    console.log(JSON.stringify({ removidas: chaves.every(chave => !Object.keys(process.env).some(nome => nome.toUpperCase() === chave)) }));
  } else {
    const saida = Buffer.from(JSON.stringify({ tipo: 'texto', texto }) + '\n' + JSON.stringify({ tipo: 'final', texto }) + '\n');
    const acento = saida.indexOf(Buffer.from('ç')) + 1;
    process.stdout.write(saida.subarray(0, acento));
    process.stdout.write(saida.subarray(acento, acento + 1));
    process.stdout.write(saida.subarray(acento + 1));
  }
}
