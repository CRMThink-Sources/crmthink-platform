/**
 * Catálogo dos códigos de erro estáveis do contrato. Fonte única: o OpenAPI monta as
 * respostas de erro de cada operação a partir daqui e `docs/technical/error-codes.md`
 * é gerado deste arquivo (`yarn docs:openapi`). Um código lançado no código-fonte e
 * ausente aqui derruba `src/docs/openapi/openapi.test.ts`.
 */

export type ErrorInfo = {
  status: number
  /** O que aconteceu, para quem lê a referência. */
  meaning: string
  /** O que o app (ou o operador) deve fazer. */
  action: string
  /** Onde o erro nasce, para quem mantém a plataforma. */
  origin: string
}

export const ERROR_CATALOG = {
  // Genéricos
  VALIDATION_ERROR: {
    status: 400,
    meaning:
      'Corpo ou parâmetros fora do schema; `details` lista `{path, message}`.',
    action: 'Corrigir a requisição; não repetir igual.',
    origin: 'shared/http/errors.ts (ZodError)',
  },
  UNAUTHORIZED: {
    status: 401,
    meaning:
      'Credencial ausente ou inválida (chave de API, token de operador, sessão do backoffice ausente ou expirada, ou auth do evento).',
    action: 'Conferir a credencial; após rotação, usar a nova.',
    origin: 'registry/http/auth.ts, backoffice/http/gate.ts, rotas de eventos',
  },
  NOT_FOUND: {
    status: 404,
    meaning: 'Rota ou recurso inexistente.',
    action: 'Conferir método e caminho.',
    origin: 'app.ts (fallback), shared/http/errors.ts',
  },
  INTERNAL_ERROR: {
    status: 500,
    meaning: 'Erro não tratado; registrado no log com o `X-Request-Id`.',
    action: 'Repetir com backoff; persistindo, reportar com o `X-Request-Id`.',
    origin: 'shared/http/errors.ts',
  },
  AUTH_MISSING: {
    status: 500,
    meaning:
      'Rota montada sem `appAuth` ou `adminGate` (defeito da plataforma).',
    action: 'Reportar; não é causado pelo app.',
    origin: 'registry/http/auth.ts, backoffice/http/actor.ts',
  },

  // Aplicação e credenciais
  APP_INACTIVE: {
    status: 403,
    meaning: 'Aplicação desativada ou inexistente.',
    action: 'Falar com o operador da plataforma.',
    origin:
      'registry/http/auth.ts, installations/application/session-service.ts',
  },
  APP_NOT_FOUND: {
    status: 404,
    meaning: 'appCode não cadastrado ou inativo.',
    action: 'Conferir o appCode.',
    origin:
      'registry/app-registry.ts, installations/application/install-service.ts',
  },
  APP_ALREADY_EXISTS: {
    status: 409,
    meaning: 'Já existe aplicação com este appCode.',
    action: 'Usar PATCH para alterar a existente.',
    origin: 'registry/app-registry.ts',
  },
  BITRIX_CLIENT_ID_IN_USE: {
    status: 409,
    meaning: 'O client_id do Bitrix já pertence a outra aplicação cadastrada.',
    action: 'Usar o client_id do app certo ou remover o cadastro antigo.',
    origin: 'registry/app-registry.ts',
  },
  TRIAL_CONFIG_INVALID: {
    status: 400,
    meaning: '`trialOnInstall` sem `trialDays` > 0 ou sem `trialPlanId`.',
    action: 'Informar os dois campos ou desligar `trialOnInstall`.',
    origin: 'registry/app-registry.ts',
  },

  // Instalação e autenticação do Bitrix
  BITRIX_TOKEN_REJECTED: {
    status: 403,
    meaning: 'O Bitrix recusou o access token enviado.',
    action: 'Obter nova autenticação pelo `BX24.getAuth()` e repetir.',
    origin: 'installations/application/bitrix-auth-verifier.ts',
  },
  TOKEN_APP_MISMATCH: {
    status: 403,
    meaning:
      'O access token pertence a outro app Bitrix (`CODE` do `app.info` diferente do `bitrixClientId` e do `bitrixAppCode`).',
    action:
      'Abrir pelo app Bitrix correto do ambiente; em app de parceiro (client_id `app.…`), cadastrar o `CODE` em `bitrixAppCode`.',
    origin: 'installations/application/bitrix-auth-verifier.ts',
  },
  MEMBER_ID_MISMATCH: {
    status: 403,
    meaning: 'memberId informado não é o do portal dono do token.',
    action: 'Enviar o memberId do `BX24.getAuth()` sem alterar.',
    origin: 'installations/application/bitrix-auth-verifier.ts',
  },
  DOMAIN_MISMATCH: {
    status: 403,
    meaning: 'Domínio informado não é o do portal dono do token.',
    action: 'Enviar o domínio do `BX24.getAuth()` sem alterar.',
    origin: 'installations/application/bitrix-auth-verifier.ts',
  },
  NOT_PORTAL_ADMIN: {
    status: 403,
    meaning: 'Instalar ou refazer instalação exige administrador do portal.',
    action: 'Pedir a um administrador do portal.',
    origin: 'installations/application/bitrix-auth-verifier.ts',
  },
  BITRIX_USER_UNKNOWN: {
    status: 403,
    meaning: 'O Bitrix não devolveu o usuário do token.',
    action: 'Reabrir o app no portal e repetir.',
    origin: 'installations/application/bitrix-auth-verifier.ts',
  },
  BITRIX_UNAVAILABLE: {
    status: 503,
    meaning: 'O portal Bitrix24 não respondeu a tempo.',
    action: 'Repetir com backoff.',
    origin:
      'installations/application/bitrix-auth-verifier.ts, installations/application/token-vault.ts',
  },
  CRMTHINK_UNAVAILABLE: {
    status: 503,
    meaning: 'O portal CRMThink (SPAs) não respondeu durante a instalação.',
    action: 'Repetir a instalação; ela retoma sem duplicar.',
    origin: 'installations/application/install-service.ts',
  },
  EVENT_BIND_FAILED: {
    status: 502,
    meaning:
      'Falha ao registrar `ONAPPINSTALL`/`ONAPPUNINSTALL` no portal (503 se o portal não respondeu).',
    action: 'Repetir a instalação; ela retoma sem duplicar.',
    origin: 'installations/application/install-service.ts',
  },
  INSTALLATION_MISMATCH: {
    status: 403,
    meaning: 'Retry de instalação para portal diferente do registrado.',
    action: 'Refazer pela instalação original do portal.',
    origin: 'installations/application/install-service.ts',
  },
  INSTALLATION_NOT_PENDING: {
    status: 409,
    meaning: 'Retry pedido para instalação que não está `INSTALL_PENDING`.',
    action: 'Nada a refazer; consultar o status da instalação.',
    origin: 'installations/application/install-service.ts',
  },
  ORIGIN_NOT_ALLOWED: {
    status: 403,
    meaning:
      'Origem do navegador não autorizada: para o appCode (`SESSION_CORS_ORIGINS`) na sessão do iframe, ou fora de `BACKOFFICE_ORIGINS` numa mutação com sessão de operador (proteção contra requisição forjada).',
    action:
      'App: pedir ao operador o cadastro da origem do frontend. Backoffice: usar a interface da própria plataforma; scripts usam token de `ADMIN_API_TOKENS`.',
    origin:
      'installations/http/routes.ts, backoffice/http/gate.ts, backoffice/http/routes.ts',
  },
  INSTALLATION_NOT_ACTIVE: {
    status: 403,
    meaning:
      'Sem instalação `ACTIVE` do app no portal (sessão: 403; checkout e renovação forçada de token pelo operador: 409).',
    action: 'Concluir ou refazer a instalação.',
    origin:
      'installations/application/session-service.ts, billing/application/checkout-service.ts',
  },
  MEMBER_ID_REQUIRED: {
    status: 400,
    meaning: 'Query `memberId` ausente.',
    action: 'Informar `?memberId=`.',
    origin: 'installations/http/routes.ts',
  },
  INSTALLATION_NOT_FOUND: {
    status: 404,
    meaning:
      'Instalação inexistente, de outro app ou desvinculada do SPA 1060.',
    action: 'Conferir o id; não diferencia "não existe" de "não é sua".',
    origin: 'installations/application/installation-queries.ts, billing',
  },

  // Tokens
  INSTALLATION_UNINSTALLED: {
    status: 410,
    meaning: 'O app foi removido do portal; não há mais token.',
    action: 'Parar de chamar o Bitrix para esta instalação.',
    origin: 'installations/application/token-vault.ts',
  },
  AUTH_ERROR: {
    status: 409,
    meaning: 'Credencial do Bitrix inválida; é preciso reinstalar o app.',
    action:
      'Orientar o cliente a reinstalar; aguardar `installation.auth_restored`.',
    origin: 'installations/application/token-vault.ts',
  },
  TOKEN_REFRESH_BUSY: {
    status: 503,
    meaning: 'Outra renovação do mesmo token está em andamento.',
    action: 'Repetir em alguns segundos.',
    origin: 'installations/application/token-vault.ts',
  },
  TOKEN_REFRESH_FAILED: {
    status: 502,
    meaning:
      'O OAuth do Bitrix falhou ao renovar o token. Na renovação forçada pelo operador, `details.reason` traz o código devolvido (ex.: `invalid_grant`) e a falha conta nas falhas da credencial.',
    action:
      'Apps: repetir com backoff. Operador: ver `details.reason`; `invalid_grant` pede reinstalar o app.',
    origin: 'installations/application/token-vault.ts',
  },

  // Catálogo (backoffice)
  CATALOG_READ_ONLY: {
    status: 409,
    meaning:
      'O catálogo só é editado no ambiente de produção; fora dela é somente leitura.',
    action: 'Editar produtos e planos pelo backoffice da produção.',
    origin: 'billing/application/catalog-admin.ts',
  },
  PRODUCT_IN_USE: {
    status: 409,
    meaning:
      'Produto em uso (vinculado a app ou com planos): não se exclui nem muda de modelo de cobrança. `details` traz o uso.',
    action:
      'Desativar o produto, ou criar um produto novo e desativar este; para excluir, primeiro excluir os planos e desvincular os apps.',
    origin: 'billing/application/catalog-admin.ts',
  },
  PLAN_IN_USE: {
    status: 409,
    meaning:
      'Plano em uso (assinaturas ou plano de trial de app): não se exclui nem troca preço, trial ou intervalo. `details` traz o uso.',
    action: 'Criar um plano novo e desativar este.',
    origin: 'billing/application/catalog-admin.ts',
  },
  PRODUCT_NOT_FOUND: {
    status: 404,
    meaning: 'Produto inexistente no catálogo.',
    action: 'Usar um id de `GET /admin/catalog/products`.',
    origin: 'billing/application/catalog-admin.ts',
  },
  PLAN_INVALID_FOR_PRODUCT: {
    status: 422,
    meaning:
      'Plano incoerente: intervalo em produto de compra única, assinatura sem intervalo, trial com preço ou plano pago sem preço.',
    action: 'Corrigir o intervalo, a chave de trial ou os ids de preço.',
    origin: 'billing/application/catalog-admin.ts',
  },
  PRICE_ALREADY_USED: {
    status: 422,
    meaning:
      'O id de preço do Stripe já está em outro plano no mesmo ambiente, ou repete o do outro ambiente do próprio plano. `details` traz `{ planId, field }`: quem já o usa (`null` = o plano sendo criado) e o campo (`priceHomolog` ou `priceProduction`).',
    action:
      'Conferir o id colado: cada plano tem o seu preço no Stripe, distinto entre homologação e produção.',
    origin: 'billing/application/catalog-admin.ts',
  },
  CATALOG_WRITE_FAILED: {
    status: 502,
    meaning:
      'O Bitrix recusou a gravação ou a releitura mostrou campo não gravado. Quando a escrita foi aceita, `details` traz `{ id, created, lost }`: o item (`created: true` se foi criado, e a auditoria registra esse id), e os campos que não ficaram gravados (vazio se a releitura falhou).',
    action:
      'Conferir o item no portal (e excluir o criado pela metade, se houver); repetir.',
    origin: 'billing/application/catalog-admin.ts',
  },

  // Assinaturas manuais (backoffice)
  SUBSCRIPTIONS_READ_ONLY: {
    status: 409,
    meaning:
      'Assinaturas manuais só são criadas no ambiente de produção; fora dela a rota é somente leitura.',
    action: 'Criar a assinatura pelo backoffice da produção.',
    origin: 'billing/application/manual-subscription-service.ts',
  },
  INVALID_PERIOD: {
    status: 422,
    meaning:
      'Período da assinatura inválido: data inexistente, fim igual ou anterior ao início, ou mais de 24 meses.',
    action: 'Corrigir as datas e repetir.',
    origin: 'billing/application/manual-subscription-service.ts',
  },
  SUBSCRIPTION_WRITE_FAILED: {
    status: 502,
    meaning:
      'O Bitrix aceitou a criação da assinatura, mas a releitura não confere com o pedido. `details` traz `{ id, created, lost }` com o item criado e os campos que divergem; nenhum evento foi enviado ao app.',
    action:
      'Conferir o item pelo id no SPA de assinaturas, corrigir ou excluir, e repetir a criação.',
    origin: 'billing/application/manual-subscription-service.ts',
  },

  // Destinatários de eventos
  WEBHOOK_ENDPOINT_NOT_FOUND: {
    status: 404,
    meaning: 'Não existe destinatário de eventos com esse id.',
    action: 'Conferir o id na lista de destinatários.',
    origin: 'events/webhook-endpoints.ts',
  },
  WEBHOOK_DELIVERY_NOT_FOUND: {
    status: 404,
    meaning: 'Não existe entrega a destinatário com esse id.',
    action: 'Conferir o id na lista de entregas do destinatário.',
    origin: 'events/webhook-delivery.ts',
  },
  WEBHOOK_URL_NOT_ALLOWED: {
    status: 422,
    meaning:
      'A URL do destinatário não é aceita: precisa ser HTTPS, ter até 500 caracteres, não ter usuário e senha e não apontar para localhost nem para endereço interno (IP privado, loopback ou link-local).',
    action: 'Cadastrar uma URL HTTPS pública.',
    origin: 'events/webhook-endpoints.ts',
  },
  WEBHOOK_APP_UNKNOWN: {
    status: 400,
    meaning:
      'O filtro de apps do destinatário cita um app que não está cadastrado.',
    action:
      'Usar `appCode`s da lista de apps, ou deixar o filtro vazio para todos.',
    origin: 'events/webhook-endpoints.ts',
  },

  // Integrações de pagamento
  NOT_MANUAL_SUBSCRIPTION: {
    status: 422,
    meaning:
      'O aviso de pagamento aponta para uma assinatura que não é manual (por exemplo, Stripe), que se renova sozinha.',
    action: 'Não enviar avisos de pagamento para assinaturas do Stripe.',
    origin: 'billing/application/payment-notice-service.ts',
  },
  SUBSCRIPTION_NOT_RENEWABLE: {
    status: 409,
    meaning:
      'A assinatura não está `active` nem `past_due` (está cancelada, encerrada ou em trial), então um pagamento não a renova. `details` traz `{ subscriptionId, status }`.',
    action:
      'Conferir a assinatura no backoffice; se for um cliente novo, criar a assinatura manual antes do aviso.',
    origin: 'billing/application/payment-notice-service.ts',
  },
  EXTERNAL_ID_REUSED: {
    status: 409,
    meaning:
      'O `externalId` já foi usado por esta integração para outra assinatura ou instalação: ele identifica um pagamento só.',
    action:
      'Enviar o id do pagamento (por exemplo, o id do boleto), diferente a cada pagamento. Repetir o mesmo aviso para a mesma assinatura é seguro.',
    origin: 'billing/application/payment-notice-service.ts',
  },
  INVALID_JSON: {
    status: 400,
    meaning: 'O corpo do aviso de pagamento não é um JSON válido.',
    action: 'Enviar `Content-Type: application/json` com um JSON válido.',
    origin: 'billing/http/payment-webhook-routes.ts',
  },
  PAYLOAD_TOO_LARGE: {
    status: 413,
    meaning: 'O corpo do aviso de pagamento passa de 16 KB.',
    action: 'Enviar só os campos do contrato (o aviso tem poucos campos).',
    origin: 'billing/http/payment-webhook-routes.ts',
  },
  PAYMENT_INTEGRATION_NOT_FOUND: {
    status: 404,
    meaning: 'Não existe integração de pagamento com esse id.',
    action: 'Conferir o id na lista de integrações.',
    origin: 'billing/application/payment-integrations.ts',
  },
  INTEGRATION_INACTIVE: {
    status: 403,
    meaning:
      'A integração de pagamento dona da chave está desativada; nenhum aviso é aceito.',
    action: 'Reativar a integração no backoffice ou usar outra integração.',
    origin: 'billing/application/payment-integrations.ts',
  },

  // Cobrança
  PLAN_NOT_FOUND: {
    status: 404,
    meaning: 'Plano inexistente ou de produto não vinculado ao app.',
    action: 'Usar um id de `GET /v1/plans`.',
    origin: 'billing/application/plan-catalog.ts',
  },
  PLAN_INACTIVE: {
    status: 422,
    meaning: 'Plano ou produto inativo.',
    action: 'Recarregar `GET /v1/plans`.',
    origin: 'billing/application/plan-catalog.ts',
  },
  PLAN_TYPE_MISMATCH: {
    status: 400,
    meaning:
      'Plano de assinatura com `intent=purchase` ou avulso com `intent=subscribe`.',
    action: 'Usar o `intent` correspondente ao `type` do plano.',
    origin: 'billing/application/plan-catalog.ts',
  },
  PLAN_NOT_PURCHASABLE: {
    status: 422,
    meaning: 'Plano sem preço Stripe no ambiente atual.',
    action: 'Falar com o operador (configuração do plano).',
    origin: 'billing/application/plan-catalog.ts',
  },
  SUBSCRIPTION_NOT_FOUND: {
    status: 404,
    meaning: 'Assinatura inexistente ou de instalação de outro app.',
    action:
      'Usar o `subscriptionId` de `GET /v1/installations/{id}/subscription`.',
    origin: 'billing/application/billing-context.ts',
  },
  NO_SUBSCRIPTION: {
    status: 404,
    meaning: 'A instalação não tem assinatura vigente.',
    action: 'Oferecer trial ou checkout.',
    origin: 'billing/application/subscription-queries.ts',
  },
  SUBSCRIPTION_ALREADY_EXISTS: {
    status: 409,
    meaning:
      'A instalação já tem assinatura vigente (Stripe ou manual, ativa ou em atraso). Na criação pelo operador, `details` traz `{ subscriptionId, modality, status }` da existente.',
    action:
      'Usar troca de plano ou o Customer Portal; para trocar de modalidade, cancelar a atual antes.',
    origin:
      'billing/application/checkout-service.ts, billing/application/trial-service.ts, billing/application/manual-subscription-service.ts',
  },
  NO_ACTIVE_SUBSCRIPTION: {
    status: 422,
    meaning: 'Compra avulsa exige assinatura ativa ou em trial.',
    action: 'Assinar antes de comprar.',
    origin: 'billing/application/checkout-service.ts',
  },
  NO_GATEWAY_SUBSCRIPTION: {
    status: 422,
    meaning:
      'Assinatura sem cobrança Stripe ativa (trial, manual ou encerrada).',
    action: 'Não oferecer portal/troca de plano para esta assinatura.',
    origin: 'billing/application/subscription-queries.ts',
  },
  MANUAL_SUBSCRIPTION: {
    status: 422,
    meaning: 'Assinatura manual: plano é alterado no SPA pelo time comercial.',
    action: 'Encaminhar ao comercial.',
    origin: 'billing/application/subscription-queries.ts',
  },
  SAME_PLAN: {
    status: 400,
    meaning: 'A assinatura já está no plano pedido.',
    action: 'Nada a fazer.',
    origin: 'billing/application/subscription-queries.ts',
  },
  SUBSCRIPTION_ENDED: {
    status: 422,
    meaning: 'Assinatura cancelada ou com trial expirado não aceita itens.',
    action: 'Assinar de novo antes de alterar itens.',
    origin: 'billing/application/items-service.ts',
  },
  ITEM_NOT_FOUND: {
    status: 404,
    meaning: 'Item inexistente ou de outra assinatura.',
    action: 'Conferir o `itemId`.',
    origin: 'billing/application/items-service.ts',
  },
  BILLING_BUSY: {
    status: 409,
    meaning:
      'Outra operação de cobrança da mesma instalação está em andamento.',
    action: 'Repetir em alguns segundos.',
    origin: 'billing/application/billing-context.ts',
  },
  PAYMENTS_UNAVAILABLE: {
    status: 503,
    meaning: 'Stripe não configurado neste ambiente.',
    action: 'Falar com o operador.',
    origin: 'billing/application/checkout-service.ts',
  },
  GATEWAY_ERROR: {
    status: 502,
    meaning: 'O Stripe recusou ou falhou na operação.',
    action: 'Repetir com backoff; persistindo, reportar.',
    origin:
      'billing/application/checkout-service.ts, billing/application/items-service.ts',
  },
  TRIAL_NOT_CONFIGURED: {
    status: 422,
    meaning: 'O app não tem trial configurado.',
    action:
      'Pedir ao operador para configurar `trialDays`/`trialPlanId` no cadastro do app.',
    origin: 'billing/application/trial-service.ts',
  },
  TRIAL_ALREADY_USED: {
    status: 409,
    meaning:
      'A instalação já usou o trial (na rota de operador, também quando o trial está vigente).',
    action:
      'Oferecer checkout. Na solicitação do app, o contato enviado já foi gravado.',
    origin: 'billing/application/trial-service.ts',
  },

  // Webhooks recebidos
  INVALID_SIGNATURE: {
    status: 400,
    meaning: 'Assinatura `Stripe-Signature` inválida ou ausente.',
    action: 'Conferir `STRIPE_WEBHOOK_SECRET` do endpoint.',
    origin: 'billing/http/routes.ts',
  },

  // Backoffice (operadores)
  INVALID_CREDENTIALS: {
    status: 401,
    meaning:
      'Login do backoffice recusado: e-mail, senha ou código TOTP errados, conta inativa ou bloqueada. O motivo não é revelado.',
    action:
      'Conferir os dados. Após 5 falhas a conta fica 15 min bloqueada; outro `operator` pode redefinir o acesso.',
    origin:
      'backoffice/application/login.ts, backoffice/application/operators.ts',
  },
  CHALLENGE_EXPIRED: {
    status: 401,
    meaning:
      'O desafio do login (entre a senha e o código do autenticador) venceu, já foi usado, esgotou as 5 tentativas ou não existe.',
    action:
      'Voltar à tela de login e entrar de novo com e-mail e senha: um desafio novo vale por 5 minutos.',
    origin: 'backoffice/application/login.ts',
  },
  TOO_MANY_REQUESTS: {
    status: 429,
    meaning: 'Limite de tentativas de login por IP excedido (20 em 15 min).',
    action: 'Aguardar o tempo de `Retry-After` (segundos).',
    origin: 'backoffice/application/login.ts',
  },
  FORBIDDEN_ROLE: {
    status: 403,
    meaning: 'O papel do operador não permite esta rota (`viewer` só lê).',
    action: 'Pedir a um `operator`.',
    origin: 'backoffice/http/gate.ts (papel em backoffice/http/policy.ts)',
  },
  REASON_REQUIRED: {
    status: 400,
    meaning:
      'Ação de alto impacto (rotação de chave ou segredo, desativação de app, reenvio em lote, chave do JWT, redefinição de acesso, exclusão e desativação de produto ou plano do catálogo) sem o header `X-Admin-Reason`; nada foi executado.',
    action:
      'Repetir informando o motivo (1 a 500 caracteres) em `X-Admin-Reason`.',
    origin:
      'backoffice/http/gate.ts (alto impacto em backoffice/http/policy.ts)',
  },
  RESEND_TOO_LARGE: {
    status: 422,
    meaning:
      'O filtro do reenvio em lote encontrou mais de 5000 eventos (`details.matched` e `details.limit`); nada foi reenviado.',
    action:
      'Reduzir o período ou filtrar por instalação e repetir; use `dryRun` para ver a quantidade.',
    origin: 'events/event-delivery.ts',
  },
  REASON_INVALID: {
    status: 400,
    meaning:
      '`X-Admin-Reason` com mais de 500 caracteres ou com quebra de linha.',
    action: 'Enviar o motivo em uma linha, com até 500 caracteres.',
    origin: 'backoffice/http/gate.ts',
  },
  PASSWORD_CHANGE_REQUIRED: {
    status: 403,
    meaning:
      'A conta está com senha provisória: só a troca de senha é permitida.',
    action: 'Trocar a senha em `POST /admin/auth/password`.',
    origin: 'backoffice/http/gate.ts',
  },
  SESSION_REQUIRED: {
    status: 400,
    meaning:
      'Rota exclusiva de sessão de operador chamada com token de script.',
    action: 'Usar a sessão do backoffice.',
    origin: 'backoffice/http/actor.ts',
  },
  OPERATOR_NOT_FOUND: {
    status: 404,
    meaning: 'Operador inexistente.',
    action: 'Conferir o id em `GET /admin/operators`.',
    origin: 'backoffice/application/operators.ts',
  },
  OPERATOR_EMAIL_TAKEN: {
    status: 409,
    meaning: 'Já existe operador com este e-mail (sem diferenciar maiúsculas).',
    action: 'Usar a conta existente ou redefinir o acesso dela.',
    origin: 'backoffice/application/operators.ts',
  },
  LAST_OPERATOR: {
    status: 409,
    meaning: 'A mudança deixaria a plataforma sem nenhum `operator` ativo.',
    action: 'Promover outra conta a `operator` antes.',
    origin: 'backoffice/application/operators.ts',
  },
  OPERATOR_SELF_CHANGE: {
    status: 409,
    meaning: 'Um operador não pode desativar nem rebaixar a própria conta.',
    action: 'Pedir a outro `operator`.',
    origin: 'backoffice/application/operators.ts',
  },

  // Aba da SPA 1060 (placement)
  PLACEMENT_DISABLED: {
    status: 404,
    meaning:
      'A aba da SPA 1060 está desligada nesta plataforma (`PLACEMENT_APP_CODE` vazio).',
    action:
      'Configurar `PLACEMENT_APP_CODE` e registrar o placement no portal.',
    origin: 'placement/application/placement-auth.ts',
  },
  PLACEMENT_DOMAIN_NOT_ALLOWED: {
    status: 403,
    meaning:
      'O POST do placement veio de um portal diferente de `PLACEMENT_PORTAL_DOMAIN`.',
    action: 'Abrir a aba pelo portal CRMThink.',
    origin: 'placement/application/placement-auth.ts',
  },
  PLACEMENT_FORBIDDEN: {
    status: 403,
    meaning:
      'O usuário do Bitrix não é administrador do portal ou não está em `PLACEMENT_ALLOWED_USER_IDS`.',
    action: 'Pedir acesso a um administrador da plataforma.',
    origin: 'placement/application/placement-auth.ts',
  },
  PLACEMENT_SESSION_MISMATCH: {
    status: 403,
    meaning: 'A sessão da página foi emitida para outra instalação.',
    action: 'Reabrir a aba da instalação desejada.',
    origin: 'placement/http/placement-routes.ts',
  },
} as const satisfies Record<string, ErrorInfo>

export type ErrorCode = keyof typeof ERROR_CATALOG

export const isErrorCode = (code: string): code is ErrorCode =>
  Object.prototype.hasOwnProperty.call(ERROR_CATALOG, code)
