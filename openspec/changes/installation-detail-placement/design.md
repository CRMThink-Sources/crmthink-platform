# Design

## Context

Ver `proposal.md` (Why). Estado atual relevante:

- O backoffice (`/admin/*`) já tem leituras de instalação (`installation-reads.ts`), trial do operador, reenvio de eventos e auditoria (`AdminAuditLog`, ator em texto livre de 100 caracteres). Tudo atrás de `adminGate` com sessão de operador, 2 passos e papéis.
- `BitrixAuthVerifier` já valida tokens no portal (`app.info`, `user.current`, `user.admin`) e a plataforma já emite JWT curto para iframe (`sessionRoutes`).
- `Installation.spaItemId` é único e liga o item da SPA 1060 à instalação: serve de chave para o placement.
- O ID do cliente Stripe não está no banco; vem de `GatewaySubscriptionState.customerId`. A porta `payment-gateway` não lê clientes.
- O Bitrix abre o placement com POST form-urlencoded (`AUTH_ID`, `REFRESH_ID`, `member_id`, `DOMAIN`, `PLACEMENT`, `PLACEMENT_OPTIONS`) e o token é do app que fez o `placement.bind`.

## Goals / Non-Goals

**Goals:**
- Uma página única, só leitura por padrão, com ações pontuais auditadas.
- Reaproveitar serviços existentes; a página não reimplementa regra de trial, checkout ou reenvio.
- Segurança equivalente à do backoffice para as ações, apesar de não haver login próprio.

**Non-Goals:**
- Editar ou gravar `duplicate_of` no Stripe, ou mesclar clientes (a página só lê).
- Persistir o cliente unificado no banco; é calculado na leitura, com cache curto.
- Substituir o backoffice React ou suas telas.
- Atender clientes finais ou outros portais.

## Decisions

**1. Identidade = token do placement validado no portal fixo.** A API chama `user.current` e `user.admin` com o `AUTH_ID` em `crmthink.bitrix24.com.br` (domínio de configuração, nunca o do POST). Um token de outro portal falha nessa chamada. Alternativa descartada: confiar em `DOMAIN`/`member_id` do corpo, que é forjável. Exigimos também que o `app.info` do token seja do app do placement.

**2. App Bitrix do placement cadastrado no registry** como app interno (ex.: `crmthink.internal`), para reusar `assertTokenBelongsToApp`. Alternativa: usar um dos apps de produto; descartada porque o placement ficaria atrelado ao ciclo de vida desse app.

**3. Autorização = admin do portal, com lista opcional.** `user.admin` verdadeiro; se `PLACEMENT_ALLOWED_USER_IDS` estiver preenchida, o usuário precisa constar nela. Cobre "poucas pessoas têm acesso" sem exigir manutenção de lista, e permite restringir depois sem mudar código.

**4. Sessão da página = JWT curto (jose) em cabeçalho `Authorization`, não cookie.** Preso a `installationId` + `bitrixUserId`, com audiência própria e TTL de poucos minutos, renovado reabrindo a aba. Sem cookie não há CSRF e não depende de cookie de terceiros em iframe. A audiência própria impede o uso nas rotas `/admin/*`. Alternativa: sessão de operador do backoffice; descartada porque o requisito é não ter login.

**5. Rotas próprias `/placement/*`, serviços compartilhados.** `POST /placement/installation` (entrada do Bitrix, devolve HTML) e `GET/POST /placement/api/...` (JSON com a sessão). Os handlers chamam os mesmos serviços do backoffice (`InstallationReads`, trial do operador, checkout, portal, reenvio). Alternativa: reaproveitar `/admin/*` com um segundo tipo de credencial; descartada para não ampliar a superfície do `adminGate` nem misturar papéis.

**6. Auditoria no mesmo `AdminAuditLog`, ator `bitrix:<id>`.** Sem migration: a coluna `actor` já é texto livre. Nome do usuário vai no `summary`. Reaproveita o mecanismo de motivo (`X-Admin-Reason`) para ações de alto impacto, definidas numa política própria do placement (`placement-policy.ts`) com teste de cobertura igual ao de `policy.ts`.

**7. Cliente unificado calculado na leitura.** Novo `getCustomer(id)` e `findCustomersDuplicateOf(id)` na porta `payment-gateway` (Stripe: `customers.retrieve` e `customers.search` com `metadata['duplicate_of']:'…'`). O serviço de agregação segue a cadeia para cima (limite fixo, ex. 5) e busca duplicatas dos nós, com conjunto de visitados contra ciclo. Resultado em cache curto (Redis, ~60 s) invalidado nas ações de escrita. O `search` do Stripe tem atraso de indexação (cerca de 1 minuto), então o conjunto pode demorar a refletir um `duplicate_of` recém-criado; a página mostra o horário da leitura. Alternativa: guardar o ID do cliente no banco no webhook; descartada agora por exigir migration e backfill sem ganho para a primeira versão.

**8. Cabeçalhos da página.** `Content-Security-Policy: frame-ancestors https://crmthink.bitrix24.com.br`, mais `default-src 'self'` e sem scripts inline além de um nonce, `Cache-Control: no-store`, `Referrer-Policy: no-referrer`. `X-Frame-Options` não é usado (não aceita lista). A página é servida por rota própria, fora do `backofficeWeb` (que usa `frame-ancestors 'none'`).

**9. Front sem build novo.** HTML e JS estáticos pequenos (módulo único, sem framework) servidos pela API, na linha de `install-page.ts`. Evita um segundo projeto com dependências próprias. Se crescer, migra para `web/backoffice` numa mudança futura.

**10. Placement criado manualmente no portal** (decisão do usuário): sem comando de bind na plataforma; o handler é `https://<plataforma>/placement/installation`.

## Risks / Trade-offs

- [Sem login próprio, qualquer admin do portal opera] → lista opcional de usuários, auditoria com ator real, motivo obrigatório nas ações de alto impacto e sessão curta.
- [Token do Bitrix vazar via log ou erro] → `REDACT_PATHS` cobre `AUTH_ID`/`REFRESH_ID`; o corpo cru do POST nunca é logado nem auditado; o `REFRESH_ID` nem é lido.
- [Bitrix indisponível na abertura] → resposta 503 `BITRIX_UNAVAILABLE` com mensagem amigável na página; já existe o erro.
- [Stripe `search` atrasado ou com limite de taxa] → cache, aviso de "dados de HH:MM" e degradação para dados locais (spec `unified-customer`).
- [Cadeia de `duplicate_of` com ciclo ou apontando para cliente apagado] → conjunto de visitados, profundidade máxima e sinalização na página.
- [A mesma instalação ter assinatura no duplicado e nova assinatura sendo criada no original] → a ação "nova assinatura" mostra aviso quando o conjunto unificado já tem assinatura aberta; a regra de `SUBSCRIPTION_ALREADY_EXISTS` continua valendo só para a assinatura local.
- [Compra avulsa e checkout seguem usando o `customerId` da assinatura atual (PR #38)] → fora do escopo mudar isso agora; fica como decisão futura se o checkout deve preferir o cliente original.

## Migration Plan

1. Publicar código (sem migration) em `develop`/staging; cadastrar o app interno no registry de staging e criar o placement à mão no portal de homologação, se existir, antes de produção.
2. Em produção: variáveis novas no ambiente, cadastro do app interno e criação manual do placement.
3. Rollback: remover a aba à mão no portal; as rotas podem ficar sem efeito. Sem dados novos a reverter.

## Open Questions

- Nome e `client_id` do app Bitrix interno no portal CRMThink (depende de criar o app local no portal).
- Texto e rótulo da aba no Bitrix.
