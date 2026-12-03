Sim, dá para migrar sem pedir reinstalação, e o repositório já tem esse caminho. Foi desenhado para esse caso, porque o ThinkZap está hoje no hub-core. O roteiro está em docs/migration/hub-core.md (seções 2 e 3) e o script é scripts/import-hub-core.ts.

Como funciona

1. Instalações e tokens. O script lê o banco do hub-core (core_apps, core_domains, core_credentials) e, para cada cliente:
- cria o installation na plataforma, com installationId igual ao spa_id, o item que já existe no SPA 1060;
- decifra o token do hub-core e grava de novo com a chave da plataforma;
- marca trial_used e ever_activated, então ninguém ganha trial novo e a próxima instalação conta como reinstalação.

Ele roda em dry-run por padrão e só grava com --apply. Instalação que já existe na plataforma não é tocada, então dá para repetir a execução.

2. Assinaturas e itens (WhatsApp Business e WhatsApp Web). Não precisam migrar. Os SPAs 1142 (assinaturas) e 1146 (itens) são os mesmos do hub-core e guardam o id do Stripe (ufCrm91GatewayId e ufCrm93GatewayId). A plataforma localiza a assinatura por esse id, então os eventos do Stripe das assinaturas atuais são roteados sem mudar nada no Stripe. Para as assinaturas ativas, o roteiro ainda manda fazer um backfill de metadata no Stripe (installationId e intent: subscribe). Isso é recomendado, mas até ele ser feito o roteamento pelo SPA cobre.

3. Cutover (seção 3 da doc).
- Cadastrar o app na plataforma com o mesmo client_id do app Bitrix atual. O import só funciona assim.
- Rodar o import.
- Trocar a URL de instalação e de eventos do app Bitrix para a plataforma.
- Fazer o event.bind de ONAPPUNINSTALL.
- Fazer o hub-core ignorar o Stripe desse appCode.
- Trocar o login do frontend por POST /v1/sessions.

Pontos que podem dar problema

- Congelar a renovação no hub-core antes do import. O refresh token é rotacionado. Se os dois lados renovarem, a credencial dos clientes cai. Esse é o maior risco.
- spa_id precisa estar preenchido em todos os core_apps. Quem não tem item no SPA é pulado. Há um backfill no hub-core para isso.
- application_token não existe no hub-core. Até o próximo ONAPPINSTALL, a plataforma só aceita ONAPPUNINSTALL dessas instalações se o portal já recusar o token delas.
- Desligue o trial_on_install no cadastro do app se hoje o ThinkZap não dá trial na instalação.
- Modelagem dos dois preços. Pelo que li, o modelo de itens da plataforma cobre isso. Não verifiquei se os planos e itens do ThinkZap já estão cadastrados como a plataforma espera (SPA 1138 e items-service).

Próximo passo

Posso fazer um dry-run em staging, se você me passar a URL do banco do hub-core. Também posso conferir se os planos do ThinkZap estão completos nos SPAs, ou abrir uma change no OpenSpec para o app ThinkZap. Ainda não rodei nada nem toquei em Stripe ou portal.