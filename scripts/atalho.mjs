// Cria ou remove o ícone "INTEGREX.IA" na área de trabalho e os nomes "integrex" e "ia" do Win + R, só para o usuário atual.
// Sem VBScript, sem administrador, sem mudar a política do PowerShell: roteiro fixo codificado e caminhos por variáveis de ambiente.
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { executar, localizarPrograma } from '../src/processos.mjs';

const raiz = fileURLToPath(new URL('../', import.meta.url)).replace(/[\\/]$/, '');
const abridor = join(raiz, 'scripts', 'abrir.mjs');
const nomes = ['integrex', 'ia'];

const roteiroComum = String.raw`
$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = [Text.Encoding]::UTF8
$shell = New-Object -ComObject WScript.Shell
$saida = [ordered]@{ atalhos = @(); nomes = @() }
$areaDeTrabalho = [Environment]::GetFolderPath('Desktop')
$pastaWinR = Join-Path $env:LOCALAPPDATA 'integrex-ia'
$atalhos = @((Join-Path $areaDeTrabalho 'INTEGREX.IA.lnk'), (Join-Path $pastaWinR 'INTEGREX.IA.lnk'))
function DesteProjeto($caminho) { $l = $shell.CreateShortcut($caminho); return $l.Arguments.ToLower().Contains($env:IX_ABRIDOR.ToLower()) }
function DoIntegrex($caminho) { $l = $shell.CreateShortcut($caminho); return $l.Description -eq 'INTEGREX.IA' -and $l.Arguments.Contains('abrir.mjs') }
function Chave($nome) { return "HKCU:\Software\Microsoft\Windows\CurrentVersion\App Paths\$nome.exe" }
`;

const roteiroCriar = roteiroComum + String.raw`
New-Item -ItemType Directory -Force -Path $pastaWinR | Out-Null
foreach ($caminho in $atalhos) {
  if ((Test-Path -LiteralPath $caminho) -and -not (DoIntegrex $caminho)) { $saida.atalhos += @{ caminho = $caminho; situacao = 'já existe outro atalho com esse nome; não foi alterado' }; continue }
  $l = $shell.CreateShortcut($caminho)
  $l.TargetPath = $env:IX_POWERSHELL
  $l.Arguments = $env:IX_ARGUMENTOS
  $l.WorkingDirectory = $env:IX_RAIZ
  $l.IconLocation = $env:IX_ICONE + ',0'
  $l.WindowStyle = 7
  $l.Description = 'INTEGREX.IA'
  $l.Save()
  $saida.atalhos += @{ caminho = $caminho; situacao = 'criado' }
}
foreach ($nome in $env:IX_NOMES.Split(',')) {
  $chave = Chave $nome
  $existente = Get-Command $nome -ErrorAction SilentlyContinue
  $maquina = Test-Path "HKLM:\Software\Microsoft\Windows\CurrentVersion\App Paths\$nome.exe"
  $propria = (Test-Path $chave) -and ((Get-ItemProperty -Path $chave -Name IntegrexIA -ErrorAction SilentlyContinue).IntegrexIA)
  if ($existente -or $maquina -or ((Test-Path $chave) -and -not $propria)) { $saida.nomes += @{ nome = $nome; situacao = 'já usado por outro programa; não foi registrado' }; continue }
  New-Item -Path $chave -Force | Out-Null
  Set-ItemProperty -Path $chave -Name '(default)' -Value $atalhos[1]
  Set-ItemProperty -Path $chave -Name 'IntegrexIA' -Value $env:IX_RAIZ
  $saida.nomes += @{ nome = $nome; situacao = 'registrado' }
}
$saida | ConvertTo-Json -Depth 4 -Compress
`;

const roteiroRemover = roteiroComum + String.raw`
foreach ($caminho in $atalhos) {
  if (-not (Test-Path -LiteralPath $caminho)) { continue }
  if (DesteProjeto $caminho) { Remove-Item -LiteralPath $caminho; $saida.atalhos += @{ caminho = $caminho; situacao = 'removido' } }
  else { $saida.atalhos += @{ caminho = $caminho; situacao = 'aponta para outro lugar; mantido' } }
}
if ((Test-Path $pastaWinR) -and -not (Get-ChildItem -LiteralPath $pastaWinR)) { Remove-Item -LiteralPath $pastaWinR }
foreach ($nome in $env:IX_NOMES.Split(',')) {
  $chave = Chave $nome
  if (-not (Test-Path $chave)) { continue }
  $dono = (Get-ItemProperty -Path $chave -Name IntegrexIA -ErrorAction SilentlyContinue).IntegrexIA
  if ($dono -and $dono.ToLower() -eq $env:IX_RAIZ.ToLower()) { Remove-Item -Path $chave -Recurse; $saida.nomes += @{ nome = $nome; situacao = 'removido' } }
  else { $saida.nomes += @{ nome = $nome; situacao = 'não foi criado por este projeto; mantido' } }
}
$saida | ConvertTo-Json -Depth 4 -Compress
`;

export async function atalho(acao) {
  const powershell = localizarPrograma('powershell');
  if (!powershell) throw new Error('PowerShell não encontrado. Ele vem com o Windows; confira a instalação.');
  const aspas = texto => "'" + texto.replace(/'/g, "''") + "'";
  const ambiente = {
    ...process.env,
    IX_RAIZ: raiz,
    IX_ABRIDOR: abridor,
    IX_POWERSHELL: powershell.comando,
    IX_ARGUMENTOS: `-NoProfile -WindowStyle Hidden -Command "& ${aspas(process.execPath)} ${aspas(abridor)}"`,
    IX_ICONE: join(raiz, 'publico', 'integrex.ico'),
    IX_NOMES: nomes.join(',')
  };
  // Roteiro fixo do projeto, em -EncodedCommand: com -Command -, o PowerShell ignora blocos de várias linhas.
  const codificado = Buffer.from(acao === 'remover' ? roteiroRemover : roteiroCriar, 'utf16le').toString('base64');
  const resultado = await executar(powershell, ['-NoProfile', '-NonInteractive', '-EncodedCommand', codificado], { tempoMs: 30_000, ambiente });
  const linha = resultado.stdout.trim().split(/\r?\n/).at(-1);
  try { return JSON.parse(linha); }
  catch { throw new Error('Não foi possível concluir. ' + (resultado.stderr.trim().split(/\r?\n/)[0] ?? '')); }
}

if (process.argv[1] && fileURLToPath(import.meta.url).toLowerCase() === process.argv[1].toLowerCase()) {
  const acao = process.argv[2] === 'remover' ? 'remover' : 'criar';
  try {
    const resultado = await atalho(acao);
    for (const item of resultado.atalhos ?? []) console.log(`Atalho ${item.caminho}: ${item.situacao}.`);
    for (const item of resultado.nomes ?? []) console.log(`Win + R "${item.nome}": ${item.situacao}.`);
    if (acao === 'criar') console.log('Pronto. Abra pelo ícone INTEGREX.IA ou pelo Win + R, digitando integrex ou ia.');
  } catch (erro) { console.error(erro.message); process.exitCode = 1; }
}
