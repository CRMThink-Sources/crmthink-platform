/**
 * Front da aba da SPA 1060: um JS e um CSS pequenos, servidos pela própria API (CSP
 * `script-src 'self'`, sem script inline). Todo dado do servidor entra no DOM por
 * `textContent`: nada de `innerHTML`. O JS não usa crases nem `${}` (vive num template
 * literal) nem barras invertidas.
 */

export const PLACEMENT_CSS = `
:root { color-scheme: light; --fg:#1f2937; --muted:#6b7280; --line:#e5e7eb; --bg:#f9fafb; --card:#fff; --accent:#2563eb; --warn:#b45309; --warnbg:#fffbeb; --bad:#b91c1c; --badbg:#fef2f2; --ok:#047857; }
* { box-sizing: border-box; }
body { margin:0; padding:16px; font:14px/1.45 system-ui,-apple-system,"Segoe UI",sans-serif; color:var(--fg); background:var(--bg); }
h1 { font-size:18px; margin:0 0 4px; }
h2 { font-size:14px; margin:0 0 8px; text-transform:uppercase; letter-spacing:.04em; color:var(--muted); }
.muted { color:var(--muted); }
.card { background:var(--card); border:1px solid var(--line); border-radius:8px; padding:12px 14px; margin:0 0 12px; }
.grid { display:grid; grid-template-columns:repeat(auto-fit,minmax(200px,1fr)); gap:8px 16px; }
.kv b { display:block; font-size:12px; color:var(--muted); font-weight:500; }
.banner { border-radius:8px; padding:10px 12px; margin:0 0 12px; border:1px solid; }
.banner.warn { background:var(--warnbg); border-color:#fde68a; color:var(--warn); }
.banner.bad { background:var(--badbg); border-color:#fecaca; color:var(--bad); }
.banner.ok { background:#ecfdf5; border-color:#a7f3d0; color:var(--ok); }
table { width:100%; border-collapse:collapse; font-size:13px; }
th,td { text-align:left; padding:5px 8px; border-bottom:1px solid var(--line); vertical-align:top; }
th { font-size:12px; color:var(--muted); font-weight:500; }
.tag { display:inline-block; padding:0 6px; border-radius:999px; background:#eef2ff; color:#3730a3; font-size:12px; }
.tag.dup { background:#fef3c7; color:#92400e; }
button { font:inherit; padding:5px 10px; border-radius:6px; border:1px solid var(--line); background:#fff; cursor:pointer; }
button.primary { background:var(--accent); border-color:var(--accent); color:#fff; }
button:disabled { opacity:.5; cursor:not-allowed; }
input,select,textarea { font:inherit; padding:5px 8px; border:1px solid var(--line); border-radius:6px; max-width:100%; }
label { display:block; font-size:12px; color:var(--muted); margin:6px 0 2px; }
.actions { display:flex; flex-wrap:wrap; gap:8px; }
.row { display:flex; flex-wrap:wrap; gap:12px; align-items:flex-end; }
a { color:var(--accent); }
.mt { margin-top:8px; }
.mt2 { margin-top:14px; }
.hidden { display:none; }
.scroll { overflow-x:auto; }
.head { display:flex; flex-wrap:wrap; align-items:center; gap:8px 12px; margin:0 0 12px; }
.head h1 { margin:0; }
.head .sub { color:var(--muted); }
.tag.ok { background:#d1fae5; color:#065f46; }
.tag.warn { background:#fef3c7; color:#92400e; }
.tag.bad { background:#fee2e2; color:#991b1b; }
.tag.info { background:#dbeafe; color:#1e40af; }
.tag.muted { background:#f3f4f6; color:#4b5563; }
.tiles { display:grid; grid-template-columns:repeat(auto-fit,minmax(260px,1fr)); gap:12px; margin-top:8px; }
.tile { border:1px solid var(--line); border-radius:8px; padding:12px; background:#fcfcfd; }
.tile h3 { font-size:14px; margin:0 0 2px; }
.tile p { margin:0 0 8px; font-size:13px; }
.tile.wide { grid-column:1 / -1; }
.field { margin:0 0 8px; }
.field label { margin:0 0 2px; }
.field input, .field select { width:100%; }
.row .field { flex:1 1 200px; }
button.danger { background:#b45309; border-color:#b45309; color:#fff; }
.title { font-weight:600; }
.detail { color:var(--muted); font-size:12px; }
.nowrap { white-space:nowrap; }
.tabs { display:flex; flex-wrap:wrap; gap:4px; border-bottom:1px solid var(--line); margin:0 0 12px; }
.tab { border:0; border-bottom:2px solid transparent; border-radius:0; background:transparent; padding:8px 12px; color:var(--muted); font-weight:500; }
.tab.active { color:var(--accent); border-bottom-color:var(--accent); }
.tab .count { margin-left:6px; padding:0 6px; border-radius:999px; background:#f3f4f6; color:#4b5563; font-size:12px; }
.tab.active .count { background:#dbeafe; color:#1e40af; }
`

export const PLACEMENT_JS = `
(function () {
  'use strict'
  var body = document.body
  var id = body.getAttribute('data-installation')
  var token = body.getAttribute('data-session')
  var root = document.getElementById('app')
  var expired = false

  function el(tag, props, kids) {
    var node = document.createElement(tag)
    var keys = props ? Object.keys(props) : []
    for (var i = 0; i < keys.length; i++) {
      var k = keys[i]
      if (k === 'class') node.className = props[k]
      else if (k === 'text') node.textContent = props[k]
      else if (k === 'onclick') node.addEventListener('click', props[k])
      else node.setAttribute(k, props[k])
    }
    ;(kids || []).forEach(function (kid) {
      if (kid) node.appendChild(typeof kid === 'string' ? document.createTextNode(kid) : kid)
    })
    return node
  }
  function when(iso) { return iso ? new Date(iso).toLocaleString('pt-BR') : '-' }
  function day(iso) { return iso ? new Date(iso).toLocaleDateString('pt-BR', { timeZone: 'UTC' }) : '-' }
  function money(cents, currency) {
    try { return new Intl.NumberFormat('pt-BR', { style: 'currency', currency: String(currency || 'brl').toUpperCase() }).format(cents / 100) }
    catch (e) { return String(cents / 100) }
  }
  function has(text, part) { return String(text || '').indexOf(part) !== -1 }
  function kv(label, value) {
    var node = value && typeof value === 'object' ? value : el('span', { text: value === null || value === undefined || value === '' ? '-' : String(value) })
    return el('div', { class: 'kv' }, [el('b', { text: label }), node])
  }
  function card(title, kids) { return el('section', { class: 'card' }, [el('h2', { text: title })].concat(kids)) }
  function banner(kind, text) { return el('div', { class: 'banner ' + kind, text: text }) }
  function tag(text, tone) { return el('span', { class: 'tag ' + (tone || 'muted'), text: text }) }
  function table(head, rows) {
    if (!rows.length) return el('p', { class: 'muted', text: 'Nada para mostrar.' })
    return el('div', { class: 'scroll' }, [el('table', {}, [
      el('thead', {}, [el('tr', {}, head.map(function (h) { return el('th', { text: h }) }))]),
      el('tbody', {}, rows.map(function (r) { return el('tr', {}, r.map(function (c) { return el('td', {}, [c]) })) })),
    ])])
  }
  function cell(text) { return document.createTextNode(text === null || text === undefined || text === '' ? '-' : String(text)) }
  function two(title, detail) {
    return el('div', {}, [el('div', { class: 'title', text: title }), detail ? el('div', { class: 'detail', text: detail }) : null])
  }
  function link(href, text) {
    if (!href || href.indexOf('https://') !== 0) return cell(text)
    return el('a', { href: href, target: '_blank', rel: 'noopener noreferrer', text: text })
  }

  // Nomes em português
  var INSTALL_STATUS = { ACTIVE: ['Ativa', 'ok'], INSTALLING: ['Instalando', 'info'], INSTALL_PENDING: ['Instalação pendente', 'warn'], UNINSTALLED: ['Desinstalada', 'muted'], AUTH_ERROR: ['Erro de autenticação', 'bad'] }
  var TOKEN_HEALTH = { ok: ['Token saudável', 'ok'], refresh_failing: ['Renovação do token falhando', 'bad'], missing: ['Sem token', 'bad'] }
  var SUB_STATUS = { trialing: ['Em trial', 'info'], active: ['Ativa', 'ok'], past_due: ['Em atraso', 'warn'], cancelled: ['Cancelada', 'muted'], canceled: ['Cancelada', 'muted'], trial_expired: ['Trial expirado', 'muted'], incomplete: ['Incompleta', 'warn'], incomplete_expired: ['Expirada', 'muted'], unpaid: ['Não paga', 'bad'], paused: ['Pausada', 'muted'] }
  var INVOICE_STATUS = { paid: ['Paga', 'ok'], open: ['Em aberto', 'warn'], draft: ['Rascunho', 'muted'], void: ['Anulada', 'muted'], uncollectible: ['Incobrável', 'bad'] }
  var EVENT_STATUS = { pending: ['Aguardando envio', 'warn'], delivered: ['Entregue ao app', 'ok'], dead: ['Falhou (sem mais tentativas)', 'bad'] }
  var PURCHASE_STATUS = { paid: ['Paga', 'ok'], pending: ['Pendente', 'warn'], refunded: ['Reembolsada', 'muted'], partially_refunded: ['Reembolso parcial', 'warn'], failed: ['Falhou', 'bad'] }
  var MODALITY = { stripe: 'Cartão (Stripe)', manual: 'Manual' }
  var INTERVAL = { monthly: 'mês', quarterly: 'trimestre', semiannual: 'semestre', yearly: 'ano' }
  var EVENT_NAMES = {
    'installation.created': 'App instalado', 'installation.reinstalled': 'App reinstalado', 'installation.removed': 'App removido do portal',
    'installation.auth_error': 'Erro de autenticação do token', 'installation.auth_restored': 'Autenticação restaurada',
    'subscription.trial_started': 'Trial iniciado', 'subscription.activated': 'Assinatura ativada', 'subscription.renewed': 'Assinatura renovada',
    'subscription.plan_changed': 'Plano alterado', 'subscription.past_due': 'Pagamento em atraso', 'subscription.recovered': 'Pagamento regularizado',
    'subscription.cancel_scheduled': 'Cancelamento agendado', 'subscription.ended': 'Assinatura encerrada', 'subscription.period_ending': 'Período prestes a terminar',
    'subscription.item_changed': 'Item da assinatura alterado', 'purchase.paid': 'Compra paga', 'charge.refunded': 'Cobrança reembolsada', 'charge.disputed': 'Cobrança contestada',
  }
  var KIND_NAMES = { event: 'Evento enviado ao app', install_attempt: 'Instalação', purchase: 'Compra avulsa', admin_action: 'Ação da equipe' }
  function named(map, key) { var v = map[key]; return v ? tag(v[0], v[1]) : tag(key || '-', 'muted') }
  function planName(p) { return (p.productName ? p.productName + ' · ' : '') + (p.planName || ('Plano #' + p.planId)) }
  function planOption(p) {
    var price = p.amount ? ' · ' + money(p.amount, 'brl') + (p.interval ? '/' + INTERVAL[p.interval] : '') : ''
    return p.productName + ' · ' + p.name + price
  }
  function actorName(a) {
    var v = String(a || '')
    if (v.indexOf('bitrix:') === 0) return 'usuário do Bitrix #' + v.slice(7)
    if (v.indexOf('operator:') === 0) return 'operador do backoffice'
    if (v.indexOf('token:') === 0) return 'script'
    return v
  }
  function adminActionName(a) {
    if (has(a, '/trial')) return 'Trial concedido'
    if (has(a, '/subscriptions')) return 'Assinatura manual criada'
    if (has(a, '/token/refresh')) return 'Token do Bitrix renovado'
    if (has(a, '/resend')) return 'Evento reenviado'
    if (a === 'placement.open_denied') return 'Acesso negado à aba'
    if (a === 'placement.setup') return 'Aba registrada no portal'
    return a
  }
  var ERRORS = {
    TRIAL_ALREADY_USED: 'Esta instalação já usou o trial.',
    SUBSCRIPTIONS_READ_ONLY: 'Assinaturas manuais só podem ser criadas no ambiente de produção.',
    REASON_REQUIRED: 'Informe o motivo da ação.',
    REASON_INVALID: 'O motivo deve ter até 500 caracteres, em uma linha.',
    PLACEMENT_SESSION_MISMATCH: 'A sessão desta página é de outra instalação. Reabra a aba.',
  }

  function api(method, path, payload, reason) {
    var headers = { Authorization: 'Bearer ' + token }
    if (payload !== undefined) headers['Content-Type'] = 'application/json'
    if (reason) headers['X-Admin-Reason'] = reason
    return fetch('/placement/api/installations/' + id + path, {
      method: method, headers: headers, cache: 'no-store',
      body: payload === undefined ? undefined : JSON.stringify(payload),
    }).then(function (res) {
      return res.json().catch(function () { return {} }).then(function (data) {
        if (res.status === 401) { expired = true; document.title = 'Sessão expirada' }
        if (!res.ok) {
          var err = (data && data.error) || {}
          var e = new Error(err.message || ('Erro ' + res.status))
          e.code = err.code || 'ERROR'
          e.status = res.status
          throw e
        }
        return data
      })
    })
  }
  function explain(e) {
    if (e.status === 401) return 'Sessão expirada. Reabra a aba da instalação no Bitrix24.'
    var friendly = ERRORS[e.code]
    return friendly ? friendly + ' (' + e.code + ')' : (e.code ? e.code + ': ' : '') + e.message
  }

  var flash = el('div', {})
  function say(kind, text) { flash.replaceChildren(banner(kind, text)) }
  function run(button, fn, done) {
    button.disabled = true
    fn().then(function (r) { done(r); load() }, function (e) { say('bad', explain(e)) }).then(function () { button.disabled = expired })
  }

  var reasonInput = el('input', { type: 'text', maxlength: '500', placeholder: 'Ex.: cliente pediu extensão, cobrança duplicada' })

  function tile(title, text, kids, wide) {
    return el('div', { class: wide ? 'tile wide' : 'tile' }, [el('h3', { text: title }), el('p', { class: 'muted', text: text })].concat(kids))
  }
  function field(label, input, extraClass) {
    return el('div', { class: extraClass ? 'field ' + extraClass : 'field' }, [el('label', { text: label }), input])
  }

  function actionsCard(plans, trialUsed) {
    var trialBtn = el('button', { text: 'Conceder trial', onclick: function () {
      run(trialBtn, function () { return api('POST', '/trial', {}, reasonInput.value.trim()) },
        function (r) { say('ok', 'Trial concedido até ' + when(r.trialEndsAt)) })
    } })
    var refreshBtn = el('button', { text: 'Renovar token do Bitrix', onclick: function () {
      run(refreshBtn, function () { return api('POST', '/token/refresh', {}, reasonInput.value.trim()) },
        function (r) { say('ok', 'Token renovado, vale até ' + when(r.expiresAt)) })
    } })

    var offered = plans.filter(function (p) { return !p.trial && p.type === 'subscription' })
    var planPick
    if (offered.length) {
      planPick = el('select', {}, offered.map(function (p) { return el('option', { value: String(p.id), text: planOption(p) }) }))
      planPick.value = String(offered[0].id)
    } else {
      planPick = el('input', { type: 'number', min: '1', step: '1', placeholder: 'ID do plano' })
    }
    var kind = el('select', {}, [el('option', { value: 'manual', text: 'Manual (boleto, contrato)' }), el('option', { value: 'bonus', text: 'Bonificação (cortesia)' })])
    kind.value = 'manual'
    var next = new Date()
    next.setUTCFullYear(next.getUTCFullYear() + 1)
    var end = el('input', { type: 'date' })
    end.value = next.toISOString().slice(0, 10)
    var who = el('input', { type: 'text', maxlength: '200', placeholder: 'Nome de quem autorizou a bonificação' })
    var whoField = field('Autorizado por', who, 'hidden')
    kind.addEventListener('change', function () { whoField.className = kind.value === 'bonus' ? 'field' : 'field hidden' })

    var armed = false
    var subBtn = el('button', { class: 'primary', text: 'Criar assinatura', onclick: function () {
      if (!reasonInput.value.trim()) { say('bad', 'Informe o motivo antes de criar a assinatura.'); return }
      var chosen = Number(planPick.value)
      if (!chosen || !end.value) { say('bad', 'Escolha o plano e a data de fim do período.'); return }
      if (!armed) {
        armed = true
        subBtn.textContent = 'Confirmar criação'
        subBtn.className = 'danger'
        say('warn', 'Confirme: a assinatura será criada até ' + end.value.split('-').reverse().join('/') + ' e fica registrada na auditoria. Clique em Confirmar criação para concluir.')
        return
      }
      var payload = { planId: chosen, kind: kind.value, periodEnd: end.value }
      if (who.value.trim()) payload.approvedBy = who.value.trim()
      run(subBtn, function () { return api('POST', '/subscriptions', payload, reasonInput.value.trim()) },
        function (r) { say('ok', 'Assinatura #' + r.subscriptionId + ' criada (' + r.status + ').') })
    } })

    return card('Ações', [
      el('p', { class: 'muted', text: 'Tudo o que você fizer aqui fica registrado na auditoria com o seu usuário do Bitrix.' }),
      field('Motivo (opcional; obrigatório para criar assinatura)', reasonInput),
      el('div', { class: 'tiles' }, [
        tile('Conceder trial', trialUsed ? 'Esta instalação já usou o trial; a plataforma deve recusar.' : 'Libera o período de teste desta instalação (uma vez por instalação).', [trialBtn]),
        tile('Renovar token do Bitrix', 'Força a renovação do token de acesso ao portal do cliente. Use quando a integração parar de responder.', [refreshBtn]),
        tile('Nova assinatura manual', 'Cria uma assinatura sem passar pelo cartão: contrato, boleto ou cortesia. Só em produção.', [
          el('div', { class: 'row' }, [field('Plano', planPick), field('Tipo', kind), field('Válida até', end)]),
          whoField, subBtn,
        ], true),
      ]),
    ])
  }

  function renderHeader(s) {
    return el('div', { class: 'head' }, [
      el('h1', { text: (s.app ? s.app.name : s.appCode) + ' · ' + s.domain }),
      named(INSTALL_STATUS, s.status),
      named(TOKEN_HEALTH, (s.token || {}).health),
      el('span', { class: 'sub', text: 'Instalação #' + s.id }),
    ])
  }

  function renderSummary(s, billing) {
    var t = s.token || {}
    var sub = s.subscription && s.subscription.available ? s.subscription.current : null
    var current = '-'
    if (sub) {
      var match = billing ? billing.portalSubscriptions.filter(function (x) { return x.planId === sub.plan.id })[0] : null
      var name = match ? planName(match) : 'Plano #' + sub.plan.id
      current = el('span', {}, [name + ' · ', named(SUB_STATUS, sub.status), ' até ' + day(sub.periodEnd)])
    } else if (s.subscription && s.subscription.available) current = 'Nenhuma assinatura vigente'
    return card('Resumo', [el('div', { class: 'grid' }, [
      kv('Assinatura vigente', current),
      kv('Contato', s.contact ? [s.contact.name, s.contact.email, s.contact.phone].filter(Boolean).join(' · ') : '-'),
      kv('Instalada em', when(s.installedAt)), kv('Ativada em', when(s.activatedAt)), kv('Desinstalada em', s.uninstalledAt ? when(s.uninstalledAt) : '-'),
      kv('Trial', s.trialUsed ? 'já usado' : 'disponível'),
      kv('Token expira em', when(t.expiresAt)), kv('Falhas de renovação do token', t.refreshFailures === undefined ? '-' : t.refreshFailures),
    ])])
  }

  function billingAlerts(b) {
    var out = []
    var c = b.customers
    if (c.status === 'unavailable') out.push(banner('warn', 'Os dados do Stripe não puderam ser carregados agora. Mostrando só o que está no portal.'))
    if (c.status === 'no_customer') out.push(banner('warn', 'Nenhuma assinatura desta instalação passou pelo Stripe (ex.: trial ou assinatura manual).'))
    var texts = {
      cycle: 'A cadeia de duplicidade volta para si mesma (ciclo). Revise o metadado duplicate_of no Stripe.',
      original_not_found: 'duplicate_of aponta para um cliente que não existe mais no Stripe.',
      truncated: 'Há mais clientes ligados do que o limite mostrado; a lista pode estar incompleta.',
      customer_not_found: 'O cliente da instalação não foi encontrado no Stripe.',
    }
    c.warnings.forEach(function (w) { out.push(banner('warn', texts[w] || w)) })
    if (c.status === 'ok' && c.items.length > 1) {
      out.push(banner('warn', 'Cliente duplicado no Stripe: ' + c.items.length + ' registros unificados. Original: ' + c.originalId + '. Leitura de ' + when(c.readAt) + '.'))
    }
    return out
  }

  function subscriptionsPanel(b) {
    var out = []
    var c = b.customers
    out.push(card('Assinaturas do portal', [table(['Plano', 'Situação', 'Forma', 'Período', 'Cancelamento'], b.portalSubscriptions.map(function (s) {
      return [two(planName(s), 'Assinatura #' + s.id), named(SUB_STATUS, s.status), cell(MODALITY[s.modality] || s.modality), cell(day(s.periodStart) + ' a ' + day(s.periodEnd)), s.cancelAtPeriodEnd ? tag('Cancela no fim do período', 'warn') : cell('-')]
    }))]))
    if (c.items.length) {
      out.push(card('Clientes no Stripe', [table(['Cliente', 'E-mail', 'Nome', 'Situação'], c.items.map(function (i) {
        return [link(i.dashboardUrl, i.id), cell(i.email), cell(i.name), el('span', { class: i.duplicateOf ? 'tag dup' : 'tag', text: i.duplicateOf ? 'duplicata de ' + i.duplicateOf : (i.id === c.originalId ? 'original' : 'cliente') })]
      }))]))
    }
    if (c.status === 'ok') {
      out.push(card('Assinaturas no Stripe', [table(['Assinatura', 'Cliente', 'Situação', 'Fim do período', 'Cancelamento'], b.stripeSubscriptions.map(function (s) {
        return [cell(s.id), cell(s.customerId), named(SUB_STATUS, s.status), cell(day(s.periodEnd)), s.cancelAtPeriodEnd ? tag('Cancela no fim do período', 'warn') : cell('-')]
      }))]))
    }
    return out
  }

  function purchasesPanel(b) {
    var out = []
    var c = b.customers
    if (c.status !== 'ok') out.push(banner('warn', 'As compras e faturas vêm do Stripe, que não está disponível para esta instalação agora.'))
    if (c.status === 'ok') {
      out.push(card('Compras e cobranças', [table(['Data', 'Descrição', 'Valor', 'Reembolsado', 'Cliente'], b.charges.map(function (x) {
        return [cell(when(x.createdAt)), two(x.description || 'Cobrança', x.id), el('span', {}, [money(x.amount, x.currency) + ' ', x.paid ? null : tag('Não paga', 'bad')]), cell(x.amountRefunded ? money(x.amountRefunded, x.currency) : '-'), cell(x.customerId)]
      }))]))
      out.push(card('Faturas', [table(['Data', 'Número', 'Situação', 'Valor pago', 'Cliente', ''], b.invoices.map(function (x) {
        return [cell(when(x.createdAt)), cell(x.number || x.id), named(INVOICE_STATUS, x.status), cell(money(x.amountPaid, x.currency)), cell(x.customerId), link(x.hostedUrl, 'abrir fatura')]
      }))]))
    }
    return out
  }

  function describeItem(i) {
    var d = i.data || {}
    if (i.kind === 'event') {
      var last = (d.deliveries || [])[0]
      var parts = [d.attempts ? d.attempts + ' tentativa(s) de envio' : 'ainda não enviado']
      if (last && last.statusCode) parts.push('última resposta do app: HTTP ' + last.statusCode)
      if (last && last.error) parts.push('erro: ' + last.error)
      if (d.subscriptionId) parts.push('assinatura #' + d.subscriptionId)
      return { title: EVENT_NAMES[d.type] || d.type, detail: parts.join(' · ') + ' · ' + d.type, status: named(EVENT_STATUS, d.status) }
    }
    if (i.kind === 'purchase') {
      var refund = d.amountRefunded ? ' · reembolsado ' + money(d.amountRefunded, 'brl') : ''
      return { title: 'Compra avulsa de ' + money(d.amount || 0, 'brl'), detail: 'Quantidade: ' + (d.quantity || 1) + refund, status: named(PURCHASE_STATUS, d.status) }
    }
    if (i.kind === 'admin_action') {
      var failed = d.statusCode && d.statusCode >= 400
      return { title: adminActionName(d.action), detail: 'Por ' + actorName(d.actor) + (d.errorCode ? ' · erro ' + d.errorCode : ''), status: failed ? tag('Recusada', 'bad') : tag('Concluída', 'ok') }
    }
    var ok = d.status === 'ok' || d.status === 'success' || d.status === 'done'
    return { title: 'Etapa da instalação: ' + d.step, detail: d.error || '', status: tag(d.status || '-', ok ? 'ok' : (d.error ? 'bad' : 'muted')) }
  }

  function renderTimeline(t) {
    return card('Eventos recentes', [table(['Quando', 'Tipo', 'O que aconteceu', 'Situação', ''], t.items.map(function (i) {
      var info = describeItem(i)
      var action = cell('')
      if (i.kind === 'event') {
        var btn = el('button', { text: 'Reenviar', onclick: function () {
          run(btn, function () { return api('POST', '/events/' + encodeURIComponent(i.ref.id) + '/resend', {}, reasonInput.value.trim()) },
            function () { say('ok', 'Evento reenfileirado para envio ao app.') })
        } })
        action = btn
      }
      return [el('span', { class: 'nowrap', text: when(i.occurredAt) }), tag(KIND_NAMES[i.kind] || i.kind, 'muted'), two(info.title, info.detail), info.status, action]
    }))])
  }

  var current = 'resumo'

  function tabs(defs) {
    var bar = el('div', { class: 'tabs' }, [])
    var panels = []
    function show(key) {
      current = key
      defs.forEach(function (d, n) {
        d.button.className = d.key === key ? 'tab active' : 'tab'
        panels[n].className = d.key === key ? '' : 'hidden'
      })
    }
    defs.forEach(function (d) {
      d.button = el('button', { class: 'tab', onclick: function () { show(d.key) } }, [d.label, d.count === undefined ? null : el('span', { class: 'count', text: String(d.count) })])
      bar.appendChild(d.button)
      panels.push(el('div', { class: 'hidden' }, d.nodes))
    })
    show(defs.some(function (d) { return d.key === current }) ? current : defs[0].key)
    return [bar].concat(panels)
  }

  function load() {
    Promise.allSettled([api('GET', ''), api('GET', '/billing'), api('GET', '/timeline?limit=20')]).then(function (r) {
      var nodes = [flash]
      var summary = r[0].status === 'fulfilled' ? r[0].value : null
      var billing = r[1].status === 'fulfilled' ? r[1].value : null
      var timeline = r[2].status === 'fulfilled' ? r[2].value : null
      if (summary) nodes.push(renderHeader(summary)); else nodes.push(banner('bad', explain(r[0].reason)))
      if (billing) billingAlerts(billing).forEach(function (n) { nodes.push(n) }); else nodes.push(banner('bad', explain(r[1].reason)))
      var failed = function (reason) { return [banner('bad', explain(reason))] }
      nodes = nodes.concat(tabs([
        { key: 'resumo', label: 'Resumo', nodes: summary ? [renderSummary(summary, billing)] : [] },
        { key: 'assinaturas', label: 'Assinaturas', count: billing ? billing.portalSubscriptions.length : undefined, nodes: billing ? subscriptionsPanel(billing) : failed(r[1].reason) },
        { key: 'compras', label: 'Compras e faturas', count: billing ? billing.charges.length + billing.invoices.length : undefined, nodes: billing ? purchasesPanel(billing) : failed(r[1].reason) },
        { key: 'eventos', label: 'Eventos', count: timeline ? timeline.items.length : undefined, nodes: timeline ? [renderTimeline(timeline)] : failed(r[2].reason) },
        { key: 'acoes', label: 'Ações', nodes: [actionsCard(billing ? billing.availablePlans : [], summary ? summary.trialUsed : false)] },
      ]))
      root.replaceChildren.apply(root, nodes)
    })
  }
  load()
})()
`
