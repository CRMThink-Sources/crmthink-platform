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
  function money(cents, currency) {
    try { return new Intl.NumberFormat('pt-BR', { style: 'currency', currency: String(currency || 'brl').toUpperCase() }).format(cents / 100) }
    catch (e) { return String(cents / 100) }
  }
  function kv(label, value) { return el('div', { class: 'kv' }, [el('b', { text: label }), el('span', { text: value === null || value === undefined || value === '' ? '-' : String(value) })]) }
  function card(title, kids) { return el('section', { class: 'card' }, [el('h2', { text: title })].concat(kids)) }
  function banner(kind, text) { return el('div', { class: 'banner ' + kind, text: text }) }
  function table(head, rows) {
    if (!rows.length) return el('p', { class: 'muted', text: 'Nada para mostrar.' })
    return el('table', {}, [
      el('thead', {}, [el('tr', {}, head.map(function (h) { return el('th', { text: h }) }))]),
      el('tbody', {}, rows.map(function (r) { return el('tr', {}, r.map(function (c) { return el('td', {}, [c]) })) })),
    ])
  }
  function cell(text) { return document.createTextNode(text === null || text === undefined || text === '' ? '-' : String(text)) }
  function link(href, text) {
    if (!href || href.indexOf('https://') !== 0) return cell(text)
    return el('a', { href: href, target: '_blank', rel: 'noopener noreferrer', text: text })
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
    return (e.code ? e.code + ': ' : '') + e.message
  }

  var flash = el('div', {})
  function say(kind, text) { flash.replaceChildren(banner(kind, text)) }
  function run(button, fn, done) {
    button.disabled = true
    fn().then(function (r) { done(r); load() }, function (e) { say('bad', explain(e)) }).then(function () { button.disabled = expired })
  }

  var reasonInput = el('input', { type: 'text', maxlength: '500', placeholder: 'Motivo (obrigatório para nova assinatura)', size: '48' })

  function actionsCard() {
    var trialBtn = el('button', { text: 'Conceder trial', onclick: function () {
      run(trialBtn, function () { return api('POST', '/trial', {}, reasonInput.value.trim()) },
        function (r) { say('ok', 'Trial concedido até ' + when(r.trialEndsAt)) })
    } })
    var refreshBtn = el('button', { text: 'Renovar token do Bitrix', onclick: function () {
      run(refreshBtn, function () { return api('POST', '/token/refresh', {}, reasonInput.value.trim()) },
        function (r) { say('ok', 'Token renovado, vale até ' + when(r.expiresAt)) })
    } })
    var plan = el('input', { type: 'number', min: '1', step: '1', placeholder: 'ID do plano' })
    var kind = el('select', {}, [el('option', { value: 'manual', text: 'Manual (boleto, contrato)' }), el('option', { value: 'bonus', text: 'Bonificação' })])
    var end = el('input', { type: 'date' })
    var who = el('input', { type: 'text', maxlength: '200', placeholder: 'Quem autorizou (bonificação)' })
    var subBtn = el('button', { class: 'primary', text: 'Criar assinatura', onclick: function () {
      var payload = { planId: Number(plan.value), kind: kind.value, periodEnd: end.value }
      if (who.value.trim()) payload.approvedBy = who.value.trim()
      if (!reasonInput.value.trim()) { say('bad', 'Informe o motivo antes de criar a assinatura.'); return }
      run(subBtn, function () { return api('POST', '/subscriptions', payload, reasonInput.value.trim()) },
        function (r) { say('ok', 'Assinatura ' + r.subscriptionId + ' criada (' + r.status + ')') })
    } })
    return card('Ações', [
      el('label', { text: 'Motivo (fica na auditoria)' }), reasonInput,
      el('div', { class: 'actions mt' }, [trialBtn, refreshBtn]),
      el('h2', { class: 'mt2', text: 'Nova assinatura (manual ou bonificação)' }),
      el('div', { class: 'row' }, [
        el('div', {}, [el('label', { text: 'Plano' }), plan]),
        el('div', {}, [el('label', { text: 'Tipo' }), kind]),
        el('div', {}, [el('label', { text: 'Fim do período' }), end]),
        el('div', {}, [el('label', { text: 'Autorizado por' }), who]),
        subBtn,
      ]),
    ])
  }

  function renderSummary(s) {
    var t = s.token || {}
    var sub = s.subscription && s.subscription.available ? s.subscription.current : null
    return card('Instalação', [el('div', { class: 'grid' }, [
      kv('Instalação', s.id), kv('App', s.app ? s.app.name : s.appCode), kv('Domínio', s.domain), kv('Status', s.status),
      kv('Instalada em', when(s.installedAt)), kv('Ativada em', when(s.activatedAt)), kv('Desinstalada em', when(s.uninstalledAt)),
      kv('Trial usado', s.trialUsed ? 'sim' : 'não'),
      kv('Contato', s.contact ? [s.contact.name, s.contact.email, s.contact.phone].filter(Boolean).join(' · ') : '-'),
      kv('Token', t.health || '-'), kv('Token expira em', when(t.expiresAt)), kv('Falhas de renovação', t.refreshFailures),
      kv('Assinatura vigente', sub ? sub.status + ' · plano ' + sub.plan.id + ' · até ' + when(sub.periodEnd) : 'nenhuma'),
    ])])
  }

  function renderBilling(b) {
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
    if (c.items.length) {
      out.push(card('Clientes no Stripe', [table(['Cliente', 'E-mail', 'Nome', 'Situação'], c.items.map(function (i) {
        return [link(i.dashboardUrl, i.id), cell(i.email), cell(i.name), el('span', { class: i.duplicateOf ? 'tag dup' : 'tag', text: i.duplicateOf ? 'duplicata de ' + i.duplicateOf : (i.id === c.originalId ? 'original' : 'cliente') })]
      }))]))
    }
    out.push(card('Assinaturas do portal (SPA 1142)', [table(['ID', 'Status', 'Modalidade', 'Plano', 'Período', 'Cancela no fim'], b.portalSubscriptions.map(function (s) {
      return [cell(s.id), cell(s.status), cell(s.modality), cell(s.planId), cell(when(s.periodStart) + ' → ' + when(s.periodEnd)), cell(s.cancelAtPeriodEnd ? 'sim' : 'não')]
    }))]))
    if (c.status === 'ok') {
      out.push(card('Assinaturas no Stripe', [table(['Assinatura', 'Cliente', 'Status', 'Fim do período', 'Cancela no fim'], b.stripeSubscriptions.map(function (s) {
        return [cell(s.id), cell(s.customerId), cell(s.status), cell(when(s.periodEnd)), cell(s.cancelAtPeriodEnd ? 'sim' : 'não')]
      }))]))
      out.push(card('Compras e cobranças', [table(['Data', 'Cobrança', 'Cliente', 'Valor', 'Reembolsado', 'Descrição'], b.charges.map(function (x) {
        return [cell(when(x.createdAt)), cell(x.id), cell(x.customerId), cell(money(x.amount, x.currency) + (x.paid ? '' : ' (não pago)')), cell(x.amountRefunded ? money(x.amountRefunded, x.currency) : '-'), cell(x.description)]
      }))]))
      out.push(card('Faturas', [table(['Data', 'Número', 'Cliente', 'Status', 'Pago', 'Link'], b.invoices.map(function (x) {
        return [cell(when(x.createdAt)), cell(x.number || x.id), cell(x.customerId), cell(x.status), cell(money(x.amountPaid, x.currency)), link(x.hostedUrl, 'abrir')]
      }))]))
    }
    return out
  }

  function renderTimeline(t) {
    return card('Eventos recentes', [table(['Quando', 'Tipo', 'Resumo', ''], t.items.map(function (i) {
      var action = cell('')
      if (i.kind === 'event') {
        var btn = el('button', { text: 'Reenviar', onclick: function () {
          run(btn, function () { return api('POST', '/events/' + encodeURIComponent(i.ref.id) + '/resend', {}, reasonInput.value.trim()) },
            function () { say('ok', 'Evento reenfileirado.') })
        } })
        action = btn
      }
      return [cell(when(i.occurredAt)), cell(i.kind), cell(i.summary), action]
    }))])
  }

  function load() {
    var parts = {
      summary: api('GET', ''), billing: api('GET', '/billing'), timeline: api('GET', '/timeline?limit=20'),
    }
    Promise.allSettled([parts.summary, parts.billing, parts.timeline]).then(function (r) {
      var nodes = [flash]
      if (r[0].status === 'fulfilled') nodes.push(renderSummary(r[0].value)); else nodes.push(banner('bad', explain(r[0].reason)))
      if (r[1].status === 'fulfilled') renderBilling(r[1].value).forEach(function (n) { nodes.push(n) }); else nodes.push(banner('bad', explain(r[1].reason)))
      nodes.push(actionsCard())
      if (r[2].status === 'fulfilled') nodes.push(renderTimeline(r[2].value)); else nodes.push(banner('bad', explain(r[2].reason)))
      root.replaceChildren.apply(root, nodes)
    })
  }
  load()
})()
`
