// Tela do agente de E-mail (tarefa 09). Carregada só ao abrir. Textos montados com nós do DOM; nada de e-mail vira HTML.
import { nodo, textoBotao, avisar, dialogo, campo } from './ui.mjs';

const categorias = ['Responder', 'Pagar ou resolver', 'Só saber', 'Ignorar'];

export async function abrirEmail({ api, origem }) {
  const { caixa, corpo } = dialogo('E-mail', origem, 'ix-uso-painel');
  const desenhar = estado => estado.ligado ? lista(estado) : configurar(estado);

  function configurar(estado) {
    const endereco = campo('Endereço da caixa criada só para o agente', 'email'); endereco.controle.autocomplete = 'off';
    const senha = campo('Senha de app dessa caixa (nunca aparece de novo)', 'password'); senha.controle.autocomplete = 'new-password';
    const contas = ['Gmail 1', 'Gmail 2', 'Gmail 3', 'Hotmail'].map(nome => { const item = campo('Endereço original — ' + nome, 'email'); item.controle.autocomplete = 'off'; return { nome, item }; });
    const aoAbrir = nodo('label', 'ix-campo-linha'); const marca = nodo('input'); marca.type = 'checkbox'; marca.checked = estado.lerAoAbrir; aoAbrir.append(marca, nodo('span', '', 'Ler ao abrir o sistema'));
    const falha = nodo('p', 'ix-aviso ix-aviso--erro'); falha.hidden = true; falha.setAttribute('role', 'alert');
    corpo.replaceChildren(nodo('p', '', 'O sistema lê só uma caixa nova, criada para ele, que recebe cópia das suas contas. Ele não envia, não apaga, não move e não marca e-mails. O passo a passo está em docs/LIGAR-EMAIL.md.'),
      endereco.grupo, senha.grupo, ...contas.map(conta => conta.item.grupo), aoAbrir, falha,
      textoBotao('Salvar e ligar', async alvo => {
        alvo.disabled = true;
        try {
          const contasValidas = contas.filter(conta => conta.item.controle.value.trim()).map(conta => ({ nome: conta.nome, endereco: conta.item.controle.value.trim() }));
          desenhar(await api('email/config', 'POST', { endereco: endereco.controle.value.trim(), senha: senha.controle.value, contas: contasValidas, lerAoAbrir: marca.checked }));
          senha.controle.value = ''; avisar('Caixa ligada. Clique em Atualizar para ler.');
        } catch (problema) { falha.textContent = problema.message; falha.hidden = false; alvo.disabled = false; }
      }));
    endereco.controle.focus();
  }

  function lista(estado) {
    const topo = nodo('p', 'ix-secundario', (estado.ultimaLeitura ? 'Última leitura ' + new Date(estado.ultimaLeitura).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' }) : 'Ainda não lido') + (estado.tokens ? ' · ' + ((estado.tokens.entrada ?? 0) + (estado.tokens.saida ?? 0) + (estado.tokens.cacheCriacao ?? 0)).toLocaleString('pt-BR') + ' tokens' : '') + (estado.mais ? ' · há mais ' + estado.mais + ' e-mails; clique em Atualizar de novo' : '') + (estado.inventados ? ' · ' + estado.inventados + ' item(ns) inventado(s) pela IA foram descartados' : ''));
    const falha = nodo('p', 'ix-aviso ix-aviso--erro'); falha.hidden = true; falha.setAttribute('role', 'alert');
    const acoesTopo = nodo('div', 'ix-dev-acoes');
    acoesTopo.append(textoBotao('Atualizar', async alvo => {
      alvo.disabled = true; avisar('Lendo a caixa do agente…');
      try { const novo = await api('email/atualizar', 'POST', {}); desenhar(novo); avisar(novo.novos + ' e-mails novos.'); }
      catch (problema) { falha.textContent = problema.message; falha.hidden = false; alvo.disabled = false; }
    }), textoBotao('Configurar', () => configurar(estado)), textoBotao('Desligar e apagar a senha', async () => { desenhar(await api('email/desligar', 'POST', {})); avisar('Caixa desligada. A senha foi apagada.'); }));
    const secoes = categorias.map(categoria => {
      const itens = estado.itens.filter(item => item.categoria === categoria).sort((a, b) => Number(b.importante) - Number(a.importante) || Number(b.desconfie) - Number(a.desconfie));
      const secao = nodo('section', 'ix-pilha');
      secao.append(nodo('h3', '', categoria + ' (' + itens.length + ')'));
      if (!itens.length) secao.append(nodo('p', 'ix-secundario', 'Nada aqui.'));
      for (const item of itens) {
        const bloco = nodo('div', 'ix-email-item');
        bloco.append(nodo('p', '', item.frase || '(sem resumo)'));
        const info = nodo('ul', 'ix-dev-info');
        info.append(nodo('li', '', item.remetente + ' · ' + item.conta + (item.data ? ' · ' + new Date(item.data).toLocaleDateString('pt-BR') : '') + (item.importante ? ' · sempre importante' : '') + (item.ignoradoSemIa ? ' · separado sem IA' : '')));
        if (item.desconfie) { const alerta = nodo('li', '', 'Desconfie: ' + (item.motivo || 'mensagem estranha')); alerta.dataset.nivel = 'erro'; info.append(alerta); }
        const acoes = nodo('div', 'ix-dev-acoes');
        acoes.append(textoBotao('Abrir e-mail', () => api('email/abrir', 'POST', { id: item.id }).then(() => avisar('Aberto no navegador.'))),
          textoBotao('Já resolvi', async () => desenhar(await api('email/resolvido', 'POST', { id: item.id }))),
          textoBotao('Sempre importante', async () => desenhar(await api('email/regra', 'POST', { id: item.id, tipo: 'importante' }))),
          textoBotao('Sempre ignorar', async () => desenhar(await api('email/regra', 'POST', { id: item.id, tipo: 'ignorar' }))));
        bloco.append(info, acoes); secao.append(bloco);
      }
      return secao;
    });
    corpo.replaceChildren(topo, acoesTopo, falha, ...secoes);
  }

  try { desenhar(await api('email')); } catch (problema) { corpo.replaceChildren(nodo('p', 'ix-aviso ix-aviso--erro', problema.message)); }
  return caixa;
}
