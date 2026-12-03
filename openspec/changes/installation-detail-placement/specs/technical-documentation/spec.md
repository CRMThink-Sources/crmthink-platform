## ADDED Requirements

### Requirement: Documentação do placement
A documentação técnica MUST descrever a aba da SPA 1060: como registrar e remover o placement, a validação do token e do domínio, quem pode abrir, a sessão curta, as ações e sua auditoria, o cliente unificado por `duplicate_of` e as variáveis de ambiente novas. Cada variável nova MUST constar em `.env.example` e na tabela de ambiente.

#### Scenario: Variável documentada
- **WHEN** uma variável de ambiente do placement é adicionada ao código
- **THEN** ela aparece em `.env.example` e na documentação técnica, e o teste de deriva passa
