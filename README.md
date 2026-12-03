# Bot de Incorporação — Corporações

Bot Discord em `discord.js v14` para cadastro, aprovação/recusa, atribuição de cargos e atualização de nickname.

## Requisitos

- Node.js 18.12 ou superior.
- Um bot criado no Discord Developer Portal.
- O bot precisa estar no servidor configurado.

## Instalação

1. Extraia o ZIP em uma pasta.
2. Copie `.env.example` para `.env` (no Windows PowerShell: `Copy-Item .env.example .env`).
3. Abra `.env` e informe o token em `DISCORD_TOKEN`.
4. Abra um terminal nessa pasta e execute:

```bash
npm install
npm test
npm start
```

O bot registra o comando `/painel` no servidor configurado ao iniciar. Não é necessário executar um `deploy.js` separado.

## Como publicar o painel

Use `/painel` no servidor. Somente administradores do Discord ou membros com o cargo autorizador podem publicar. O painel será enviado ao canal definido em `config.js`. Ao publicar novamente, o bot tenta apagar o painel anterior que ele próprio publicou.

## Fluxo do cadastro

1. O usuário clica em **Iniciar Cadastro**.
2. Preenche somente **Nome de Guerra**.
3. Seleciona corporação, patente (quando aplicável) e unidade.
4. Confere os dados e envia para análise.
5. Administradores ou membros com o cargo autorizador aprovam ou recusam.
6. A mensagem pendente é removida e o resultado final é enviado ao canal de logs.

Na aprovação, o bot mantém os cargos que não pertencem ao sistema, garante o cargo geral, atribui os cargos da corporação/unidade aplicáveis, remove cargos de corporações/unidades anteriores e atualiza o nickname. A Receita Federal, enquanto não tiver cargo próprio configurado, recebe somente o cargo geral.

## Permissões e configuração do bot no Discord

Ative **Server Members Intent** em *Developer Portal → Bot → Privileged Gateway Intents*.

Ao convidar o bot, inclua os escopos `bot` e `applications.commands`. Permissões necessárias:

- Gerenciar Cargos;
- Gerenciar Apelidos;
- Ver Canais;
- Enviar Mensagens;
- Incorporar Links;
- Ler Histórico de Mensagens.

**Importante:** o cargo do bot precisa ficar acima de todos os cargos que ele atribui/remove e acima dos membros cujos nicknames serão alterados. A hierarquia do Discord pode impedir a operação mesmo quando as permissões estão marcadas.

## IDs

Os IDs do servidor, canais, cargo autorizador, cargo geral, corporações e unidades ficam centralizados em `config.js`. Para alterar IDs, edite esse arquivo antes de iniciar o bot. O token fica exclusivamente no `.env`.

## Dados persistidos

As solicitações pendentes e o ID do último painel publicado por este bot ficam em `data/state.json`, criado automaticamente. Não apague esse arquivo enquanto houver solicitações aguardando decisão.

## Observação sobre nicknames

O Discord permite até 32 caracteres no nickname. Quando o título da patente e o Nome de Guerra excederem esse limite, o bot abrevia alguns títulos longos de PF e limita o trecho do Nome de Guerra para respeitar o limite da plataforma.
