# Ligar o agente de E-mail

O INTEGREX.IA lê **uma caixa nova, criada só para ele**. As suas contas de verdade encaminham uma cópia para essa caixa. Assim o sistema nunca entra nas suas contas reais e nenhum erro consegue enviar ou apagar algo nelas. Ele só lê: não envia, não apaga, não move e não marca e-mails.

Leva uns 20 minutos. Faça um passo por vez.

## 1. Criar a caixa do agente

1. Abra `accounts.google.com/signup` e crie uma conta Gmail nova, só para o INTEGREX.IA (por exemplo, "seunome.agente").
2. Entre nessa conta nova e abra `myaccount.google.com/security`.
3. Em **Como você faz login no Google**, clique em **Verificação em duas etapas** e siga as telas até ela ficar **ativada**. Use o seu celular, não uma chave de segurança: com só chave de segurança, a senha de app não aparece.

## 2. Criar a senha de app

1. Ainda na conta nova, abra `myaccount.google.com/apppasswords` (pode pedir a senha de novo).
2. Em **Nome do app**, escreva `INTEGREX.IA` e clique em **Criar**.
3. Aparece uma senha de 16 letras, em quatro grupos. Copie. Ela só aparece uma vez.
4. Se você trocar a senha dessa conta um dia, o Google apaga as senhas de app: crie outra e ligue de novo.

## 3. Encaminhar cada Gmail (repita nas três contas)

Primeiro autorize o endereço:

1. Entre na conta Gmail original. Clique na engrenagem e em **Ver todas as configurações**.
2. Abra a aba **Encaminhamento e POP/IMAP** e clique em **Adicionar um endereço de encaminhamento**.
3. Digite o endereço da caixa do agente e confirme. O Google manda um código para a caixa do agente: abra a caixa do agente, copie o código e cole na conta original em **Verificar**.
4. Deixe marcada a opção **Desativar encaminhamento** nessa aba: o encaminhamento vai ser feito por filtro, para deixar códigos de acesso de fora.

Depois crie o filtro:

1. Na caixa de pesquisa do Gmail, clique no ícone de **Mostrar opções de pesquisa** (à direita).
2. No campo **Não contém**, escreva: `código OR code OR "verificação" OR "senha" OR "password" OR "recuperação"`. Assim, códigos de acesso e de recuperação de senha **não** são encaminhados.
3. Clique em **Criar filtro**, marque **Encaminhar para** e escolha a caixa do agente. Não marque "Excluir": a cópia original fica na sua conta.
4. Clique em **Criar filtro**.

## 4. Encaminhar o Hotmail

1. Entre em `outlook.live.com`, clique na engrenagem e em **Ver todas as configurações do Outlook**.
2. Abra **Email** → **Encaminhamento**.
3. Marque **Habilitar encaminhamento**, escreva o endereço da caixa do agente e marque **Manter uma cópia das mensagens encaminhadas**.
4. Clique em **Salvar**.

## 5. Ligar no INTEGREX.IA

1. Abra o INTEGREX.IA e clique no ícone de **E-mail** no canto esquerdo.
2. Preencha o endereço da caixa do agente e cole a senha de app. Ela fica guardada cifrada pela proteção do Windows, só para o seu usuário, e nunca mais aparece.
3. Em cada conta original, escreva o endereço dela. Isso serve só para mostrar de qual conta veio cada e-mail.
4. Clique em **Salvar e ligar** e depois em **Atualizar**.

Para desligar, use **Desligar e apagar a senha** na mesma tela. Para cortar de vez, apague a senha de app em `myaccount.google.com/apppasswords`.
