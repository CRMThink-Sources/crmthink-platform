## Purpose

Tratar como um só cliente os registros do Stripe que representam a mesma pessoa/empresa, marcados com o metadado `duplicate_of`, para que assinaturas e compras apareçam juntas.

## ADDED Requirements

### Requirement: Resolução do cliente unificado
Dado o cliente Stripe de uma instalação, o sistema MUST resolver o conjunto unificado: o próprio cliente, o original indicado por `metadata.duplicate_of` (seguindo a cadeia) e os clientes cujo `duplicate_of` aponta para qualquer cliente do conjunto. A cadeia MUST ter limite de profundidade e MUST NOT entrar em laço quando houver ciclo. Um `duplicate_of` que aponte para cliente inexistente ou apagado MUST ser ignorado e sinalizado, sem derrubar a consulta.

#### Scenario: Instalação no cliente duplicado
- **WHEN** a assinatura da instalação está no cliente `cus_B` com `duplicate_of = cus_A`
- **THEN** o conjunto unificado contém `cus_A` e `cus_B`, e o original é identificado como `cus_A`

#### Scenario: Instalação no cliente original
- **WHEN** a assinatura está em `cus_A` e `cus_B` aponta para ele com `duplicate_of`
- **THEN** o conjunto contém `cus_A` e `cus_B`

#### Scenario: Ciclo
- **WHEN** `cus_A` aponta para `cus_B` e `cus_B` aponta para `cus_A`
- **THEN** a resolução termina, o conjunto contém os dois e a página sinaliza o ciclo

#### Scenario: Original inexistente
- **WHEN** `duplicate_of` aponta para um cliente que não existe mais
- **THEN** o conjunto contém só os clientes encontrados e a página avisa que o original não foi achado

### Requirement: Agregação de assinaturas e compras
O sistema MUST listar assinaturas, compras avulsas, faturas e reembolsos de todos os clientes do conjunto, cada item com o cliente de origem. A agregação MUST ser somente leitura: o sistema MUST NOT alterar clientes, assinaturas ou o metadado `duplicate_of` no Stripe.

#### Scenario: Compras nos dois clientes
- **WHEN** há uma assinatura em `cus_B` e uma compra avulsa em `cus_A`
- **THEN** a página lista as duas, cada uma identificando o cliente de origem

### Requirement: Falha do Stripe não derruba a página
Quando o Stripe estiver indisponível ou limitar as chamadas, o sistema MUST mostrar os dados locais da instalação e indicar que a visão unificada está indisponível, sem erro técnico para o usuário.

#### Scenario: Stripe fora do ar
- **WHEN** a consulta de clientes ao Stripe falha
- **THEN** a página mostra a instalação e as assinaturas locais, com aviso de que os dados do Stripe não puderam ser carregados
