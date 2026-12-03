## Purpose

Aba de placement na SPA 1060 do portal CRMThink: mostra a instalação aberta e permite ao time interno operar sobre ela, sem login próprio, só de dentro do Bitrix.

## ADDED Requirements

### Requirement: Página só acessível de dentro do portal CRMThink
O sistema MUST servir a página do placement apenas como resposta ao POST que o Bitrix faz ao abrir a aba. O sistema MUST validar o token recebido (`AUTH_ID`) no portal configurado (`crmthink.bitrix24.com.br`) e MUST ignorar o domínio informado no corpo do POST; um POST cujo `DOMAIN` seja outro MUST ser recusado. A resposta MUST declarar que só o portal configurado pode embutir a página (`frame-ancestors`). Um GET direto na URL do placement MUST NOT mostrar dados da instalação.

#### Scenario: Abertura pela aba
- **WHEN** um administrador do portal abre a aba de uma instalação no SPA 1060
- **THEN** o Bitrix envia o POST, o token é validado no portal CRMThink e a página abre com os dados dessa instalação

#### Scenario: Token de outro portal
- **WHEN** chega um POST com `DOMAIN` de outro portal ou com um token que o portal CRMThink recusa
- **THEN** a resposta é 403 e nenhum dado de instalação é enviado

#### Scenario: Acesso direto pelo navegador
- **WHEN** alguém abre a URL do placement com GET, ou dentro de uma página de outro domínio
- **THEN** não vê dados da instalação e o navegador recusa o embed fora do portal CRMThink

### Requirement: Quem pode abrir
O sistema MUST permitir a página apenas a usuários que o portal confirme como administradores. Quando uma lista de usuários liberados estiver configurada, o sistema MUST exigir também que o usuário esteja nela. Um usuário não autorizado MUST ver uma mensagem de acesso negado, sem dados.

#### Scenario: Usuário comum do portal
- **WHEN** um usuário que não é administrador abre a aba
- **THEN** a página mostra acesso negado e nenhuma leitura ou ação é executada

### Requirement: Instalação resolvida pelo item da SPA
O sistema MUST localizar a instalação pelo item da SPA 1060 que o Bitrix informa. Um item sem instalação vinculada MUST mostrar "instalação não encontrada" sem erro técnico.

#### Scenario: Item desvinculado
- **WHEN** a aba é aberta num item da SPA 1060 que não corresponde a nenhuma instalação
- **THEN** a página informa que a instalação não foi encontrada

### Requirement: Sessão curta da página
Depois de validar o token, o sistema MUST emitir uma sessão curta presa àquela instalação e àquele usuário do Bitrix, enviada pela página em cabeçalho (não em cookie) nas leituras e ações. A sessão MUST expirar em poucos minutos, MUST NOT valer para outra instalação e MUST NOT dar acesso às rotas `/admin/*` do backoffice. Requisições sem sessão válida MUST responder 401.

#### Scenario: Sessão de outra instalação
- **WHEN** uma ação é enviada com a sessão emitida para a instalação 10 contra a instalação 11
- **THEN** a resposta é 403 e nada é alterado

#### Scenario: Sessão expirada
- **WHEN** a página usa uma sessão vencida
- **THEN** a resposta é 401 e a página pede para reabrir a aba

### Requirement: Dados exibidos
A página MUST mostrar: dados da instalação (app, domínio, status, datas, contato), saúde dos tokens (existe, expira em, último refresh) sem nunca expor valores de token, assinaturas e itens, compras avulsas, faturas e reembolsos, eventos recentes e o link do cliente no dashboard do Stripe. Segredos, tokens e chaves MUST NOT aparecer em nenhuma resposta da página.

#### Scenario: Tokens sem valor
- **WHEN** a página carrega uma instalação ativa
- **THEN** mostra se há token e quando expira, e nenhuma resposta contém access token, refresh token ou chave de API

### Requirement: Ações do operador com auditoria
A página MUST oferecer: nova assinatura (gera link de checkout), conceder trial, abrir Customer Portal e reenviar evento. Cada ação MUST seguir as mesmas regras de negócio da rota equivalente do backoffice (por exemplo, `TRIAL_ALREADY_USED` e `SUBSCRIPTION_ALREADY_EXISTS` no trial). Toda ação MUST gerar registro de auditoria com ator `bitrix:<id do usuário>`, nome, ação, instalação alvo e resultado, inclusive quando falha. Ações de alto impacto MUST exigir um motivo informado na página.

#### Scenario: Conceder trial
- **WHEN** um administrador concede trial a uma instalação sem trial usado
- **THEN** o trial é criado como na rota do backoffice, a página mostra o fim do trial e existe registro de auditoria com ator `bitrix:<id>`

#### Scenario: Trial não cabe
- **WHEN** a instalação já usou o trial
- **THEN** a página mostra o erro `TRIAL_ALREADY_USED` e o registro de auditoria guarda o resultado 409

#### Scenario: Alto impacto sem motivo
- **WHEN** uma ação de alto impacto é enviada sem motivo
- **THEN** a resposta é 400 `REASON_REQUIRED` e nada é alterado

### Requirement: Registro do placement
O sistema MUST fornecer um comando para registrar (e remover) o placement no portal CRMThink de forma idempotente, apontando para a URL pública da API. Registrar duas vezes MUST NOT falhar nem duplicar.

#### Scenario: Registro repetido
- **WHEN** o comando de registro roda duas vezes
- **THEN** a segunda execução termina sem erro e o portal continua com uma só aba
