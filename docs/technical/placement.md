# Aba da instalação no Bitrix (placement)

Código: `src/modules/placement/`. Variáveis: ver
[configuration.md](configuration.md) (`PLACEMENT_*`).

Aba **Instalação CRMThink** no card dos itens do SPA 1060 do portal `crmthink.bitrix24.com.br`
(placement `CRM_DYNAMIC_1060_DETAIL_TAB`). Só para o time interno: sem login próprio, só abre
dentro do Bitrix. Mostra a instalação, as assinaturas e compras do cliente **unificado** do
Stripe e permite agir (trial, assinatura manual, renovar token, reenviar evento).

## Como a aba abre

1. O Bitrix faz `POST /placement/installation` (form-urlencoded) com `AUTH_ID`, `DOMAIN` e
   `PLACEMENT_OPTIONS` (JSON com o id do item).
2. `PlacementAuth.open` valida o `AUTH_ID` **contra o portal fixo** `PLACEMENT_PORTAL_DOMAIN`
   (`app.info`, `user.current`, `user.admin`). O `DOMAIN` do POST só é conferido, nunca usado
   para escolher o portal. O app tem de ser o `PLACEMENT_APP_CODE`; com
   `PLACEMENT_ALLOWED_USER_IDS` preenchido, só esses usuários entram.
3. Devolve a página HTML com uma **sessão curta** (JWT HS256, audiência `crmthink.placement`,
   presa à instalação e ao usuário do Bitrix, validade `PLACEMENT_SESSION_TTL_MINUTES`).
4. A página chama `/placement/api/installations/:id/*` com a sessão no `Authorization`
   (sem cookie, logo sem CSRF). Sessão de outra instalação → 403 `PLACEMENT_SESSION_MISMATCH`.

Cabeçalhos da página: CSP `default-src 'none'` com `script-src`/`style-src`/`connect-src`
`'self'` e `frame-ancestors https://<portal>`, `Cache-Control: no-store`,
`Referrer-Policy: no-referrer`, `nosniff`. Sem scripts ou estilos inline; o JS usa só
`textContent`.

## Cliente unificado (Stripe)

`UnifiedCustomerService` parte do cliente da assinatura mais recente da instalação, sobe pela
cadeia `metadata.duplicate_of` (máx. 5 níveis), acha os duplicados do original com
`customers.search` e junta tudo (máx. 25 clientes). Ciclo, truncamento, original não
encontrado e cliente inexistente viram **avisos** na resposta, não erro. Leitura apenas, com
cache de 60 s. Ids que não casam `cus_[A-Za-z0-9]+` nunca chegam ao Stripe.

## Ações e auditoria

| Rota | Efeito | Motivo (`X-Admin-Reason`) |
| --- | --- | --- |
| `POST …/trial` | concede trial | opcional |
| `POST …/subscriptions` | assinatura manual ou bonificação (só em produção) | obrigatório |
| `POST …/token/refresh` | renova o token do cofre | opcional |
| `POST …/events/:eventId/resend` | reenvia evento da própria instalação | opcional |

Toda escrita entra em `admin_audit_log` com ator `bitrix:<id>`, papel `operator` e
`summary {via:'placement', userName}`. Acesso negado grava `placement.open_denied`. Sem
migration: a coluna do ator é texto livre.

## Registro da aba

O `placement.bind` só vale em contexto de aplicação, e antes da aba existir não há token nem
`BX24` no console. Por isso **abrir o app pelo menu do portal registra a aba**:

1. Criar o app local no portal `crmthink.bitrix24.com.br` (escopos `crm` e `placement`; caminho do
   manipulador e de instalação `https://<plataforma>/placement/installation`) e cadastrá-lo no
   registro de apps da plataforma. Definir `PLACEMENT_APP_CODE`.
2. Como administrador do portal, clicar em **Abrir aplicativo** (ou no item de menu do app). Sem
   item da SPA no `PLACEMENT_OPTIONS`, a página entra em modo de configuração: valida o token como
   sempre, chama `placement.get`/`placement.bind` com ele (troca um handler antigo do mesmo
   placement, não duplica) e mostra o resultado. Fica na auditoria como `placement.setup`.
3. Abrir um item do SPA 1060: a aba **Instalação CRMThink** aparece.

Se o Bitrix recusar (ex.: falta o escopo `placement`), a página mostra o código do erro.
Confirmar também o formato real de `PLACEMENT_OPTIONS` (o parser aceita `ID`, `ENTITY_ID` e
`entityId`).
