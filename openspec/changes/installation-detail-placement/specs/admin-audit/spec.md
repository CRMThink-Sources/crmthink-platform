## ADDED Requirements

### Requirement: Registro de ações feitas pela página do placement
Toda ação de escrita feita pela página do placement MUST gerar registro de auditoria com ator `bitrix:<id do usuário do Bitrix>`, o nome do usuário no resumo, ação, alvo (instalação), resultado, IP, user-agent e request id, inclusive quando a ação falha ou é negada. O registro MUST NOT conter token do Bitrix, sessão da página nem corpo cru. Esses registros MUST aparecer em `GET /admin/audit` e MUST ser filtráveis por ator.

#### Scenario: Ação negada registrada
- **WHEN** um usuário não autorizado tenta conceder trial pela página
- **THEN** existe registro com ator `bitrix:<id>` e resultado 403

#### Scenario: Consulta por ator
- **WHEN** um operador consulta `GET /admin/audit?actor=bitrix:42`
- **THEN** recebe só as ações feitas pelo usuário 42 do Bitrix
