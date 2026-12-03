# Proposal

## Why

O time interno consulta e opera uma instalação em vários lugares (SPA 1060 no portal, backoffice, dashboard do Stripe). Um caso real de cliente duplicado no Stripe (marcado à mão com o metadado `duplicate_of`) mostrou que falta uma visão única: assinaturas e compras ficam divididas entre dois `customer` e ninguém vê isso sem abrir o Stripe. Uma aba dentro da própria SPA 1060 junta o que importa e dá as ações do dia a dia sem sair do Bitrix.

## What Changes

- Nova aba de placement `CRM_DYNAMIC_1060_DETAIL_TAB` no portal `crmthink.bitrix24.com.br`, criada manualmente no portal. O Bitrix carrega nossa página num iframe ao abrir o item da SPA 1060.
- Nova página servida pela API (HTML + JS próprios, sem build do backoffice) que mostra, para a instalação aberta:
  - dados da instalação (SPA 1060 + `Installation`) e saúde dos tokens (existência, expiração, último refresh; nunca o valor);
  - assinaturas, itens, compras avulsas, faturas e reembolsos do cliente **unificado** do Stripe;
  - eventos recentes (outbox/entregas e eventos Stripe roteados para a instalação);
  - link para o cliente no dashboard do Stripe.
- **Cliente unificado**: o cliente da instalação, o original apontado por `metadata.duplicate_of` (seguindo a cadeia, com limite de profundidade e proteção contra ciclo) e os clientes que apontam para ele. Cada registro mostra de qual cliente veio.
- Ações a partir da página, todas auditadas e com o ator real (usuário do Bitrix): nova assinatura (checkout), conceder trial, abrir Customer Portal, reenviar evento. Ações de alto impacto exigem motivo, como no backoffice.
- Acesso sem login próprio, só para quem abre a aba dentro do Bitrix: o token do placement é validado contra o portal `crmthink.bitrix24.com.br` (nada que venha do navegador vale como identidade) e a página só pode ser embutida por esse portal.
- Porta `payment-gateway` ganha leitura de cliente e busca de duplicatas por `duplicate_of`.
- Rotas novas ficam no contrato OpenAPI (documentação, SDK não é afetado se a rota não for pública) e ganham código de erro próprio quando necessário.

## Capabilities

### New Capabilities

- `installation-placement`: página do placement na SPA 1060: autenticação pelo token do Bitrix, sessão curta da página, restrição ao portal CRMThink, leitura da instalação e ações do operador com auditoria.
- `unified-customer`: resolução do cliente Stripe unificado por `duplicate_of` e agregação de assinaturas, compras, faturas e reembolsos desses clientes.

### Modified Capabilities

- `admin-audit`: ações feitas pela página passam a registrar como ator um usuário do Bitrix (id e nome), além do operador do backoffice.
- `technical-documentation`: documentar o placement, o cadastro manual da aba e as novas variáveis de ambiente.

## Impact

- Código: `src/modules/installations` (verificação do token do placement), `src/modules/billing` (porta e gateway Stripe, agregação por cliente unificado), `src/modules/backoffice` (reuso de leituras e ações, ator Bitrix na auditoria), `src/app.ts` (rotas e cabeçalhos da página), novo registro de placement (script em `scripts/` ou comando `admin:`).
- API/contrato: rotas novas (não públicas), `docs/api/*.json`, `docs/technical/error-codes.md`, `docs/technical/README.md`. Mudança em `openapi-admin.json` exige `yarn gen:api` no backoffice se as rotas entrarem nele.
- Config: variáveis novas (portal permitido, app Bitrix do placement, lista opcional de usuários liberados), em `.env.example` e na doc.
- Sistemas externos: Bitrix (placement criado manualmente no portal) e Stripe (`customers.retrieve`/`search`, só leitura). Nada de escrita no Stripe além das ações já existentes (checkout, portal).
- Risco principal: a página dá acesso a ações sem login próprio; a segurança depende da validação do token no portal e da lista de quem pode abrir (ver design).
