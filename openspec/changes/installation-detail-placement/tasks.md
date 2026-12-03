# Tasks

## 1. Porta do gateway e cliente unificado

- [x] 1.1 Adicionar `getCustomer(id)` e `findCustomersDuplicateOf(id)` à porta `payment-gateway`, ao `StripeGateway` e ao `cache-invalidating-gateway`; criar os dublês no `FakeGateway`. Verificar: testes do gateway com `duplicate_of` presente, ausente e cliente apagado.
- [x] 1.2 Criar o serviço de cliente unificado em `billing/application` (cadeia para cima com profundidade máxima, busca de duplicatas, conjunto de visitados, sinalização de ciclo e de original inexistente, cache curto). Verificar: `unified-customer.test.ts` cobre os quatro cenários da spec `unified-customer` e a falha do Stripe com degradação.
- [x] 1.3 Agregar assinaturas, compras, faturas e reembolsos por cliente do conjunto, com o cliente de origem em cada item, somente leitura. Verificar: teste "compras nos dois clientes" e teste de que nenhuma escrita é feita no gateway.

## 2. Autenticação do placement

- [x] 2.1 Variáveis de ambiente (`PLACEMENT_PORTAL_DOMAIN`, `PLACEMENT_APP_CODE`, `PLACEMENT_ALLOWED_USER_IDS`, TTL da sessão) em `src/config/env.ts`, `.env.example` e `docs/technical/`. Verificar: `yarn test` (deriva de env) e `yarn check-types`.
- [x] 2.2 Serviço que valida o POST do Bitrix: recusa `DOMAIN` diferente do portal, chama `user.current`/`user.admin` no domínio configurado via `BitrixAuthVerifier.verifyUser`, aplica a lista opcional e resolve a instalação por `spaItemId`. Verificar: testes de token de outro portal (403), usuário comum (acesso negado), item sem instalação e Bitrix indisponível (503).
- [x] 2.3 Emitir e verificar o JWT curto da página (audiência própria, preso a instalação e usuário, em cabeçalho). Verificar: testes de expirada (401), outra instalação (403) e de que a sessão não abre `/admin/*`.

## 3. Rotas e página

- [x] 3.1 Montar `POST /placement/installation` (HTML) e `GET /placement/installation` sem dados, com `frame-ancestors` do portal, CSP com nonce, `no-store` e sem `X-Frame-Options`, na ordem certa em `src/app.ts` (form-urlencoded, sem `express.json()` global). Verificar: testes de cabeçalhos e de GET direto sem dados.
- [x] 3.2 Rotas JSON de leitura (instalação, saúde dos tokens sem valores, assinaturas/itens/compras/faturas/reembolsos unificados, eventos recentes, link do Stripe) reusando `InstallationReads` e eventos existentes. Verificar: testes de integração com `http(h)` e conferência contra o OpenAPI; teste de que nenhuma resposta contém token ou chave.
- [x] 3.3 Front estático (HTML + JS sem build): resumo, abas de assinaturas/compras/eventos, aviso de duplicidade com link ao original, estados de erro e de sessão expirada. Verificar: teste do HTML servido (sem scripts inline fora do nonce) e conferência manual dentro do Bitrix de staging (**pendente**: depende do app interno instalado no portal).

## 4. Ações com auditoria

- [x] 4.1 Política do placement (`placement-policy.ts`) com alvo e alto impacto por rota, motivo obrigatório, e teste de que toda rota de escrita tem entrada. Verificar: `placement-policy.test.ts`.
- [x] 4.2 Rotas de ação: conceder trial, assinatura manual/bonificação (só em produção, motivo obrigatório; **no lugar** do link de checkout), renovar token, reenviar evento (só da própria instalação; **sem** Customer Portal), chamando os serviços já usados pelo backoffice. Verificar: testes de sucesso e dos erros `TRIAL_ALREADY_USED`, `SUBSCRIPTION_ALREADY_EXISTS`, `REASON_REQUIRED`.
- [x] 4.3 Gravar auditoria (inclui `placement.open_denied` no acesso negado) com ator `bitrix:<id>` e nome no `summary`, inclusive em falha e negação, sem token/sessão/corpo cru; permitir filtro `actor` em `GET /admin/audit` se ainda não houver. Verificar: testes dos cenários da spec `admin-audit` e de redação de segredos.
- [x] 4.4 Ligar a UI às ações (confirmação, campo de motivo, mensagens de erro por código). Verificar: teste do front e conferência manual no staging (**pendente**).

## 5. Registro, contrato e documentação

- [x] 5.1 ~~Comando de bind~~ Descartado: o placement é criado manualmente no portal. Documentado em `docs/technical/placement.md` e no runbook.
- [x] 5.2 Atualizar o contrato e a doc: erros novos no catálogo, rotas em `src/docs/` (marcadas como não públicas), `docs/technical/README.md` e `security.md` (placement, validação do token, sessão, auditoria, cliente unificado, variáveis). Verificar: `yarn docs:openapi`, conferir `git diff`, `yarn sdk:build` se `openapi.json` mudou.
- [x] 5.3 Verificação final: `yarn lint && yarn check-types && yarn test`; se as rotas entrarem em `openapi-admin.json`, `yarn gen:api` e os checks do `web/backoffice`. Verificar: tudo verde e `openspec validate installation-detail-placement`.
