/** HTML da aba da SPA 1060. Sem script nem estilo inline: o CSP só aceita `'self'`. */

const escapeHtml = (value: string): string =>
  value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')

const head = (title: string) => `<!doctype html>
<html lang="pt-BR">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="referrer" content="no-referrer">
<title>${escapeHtml(title)}</title>
<link rel="stylesheet" href="/placement/assets/app.css">
</head>`

export function renderPlacementPage(input: {
  installationId: number
  token: string
  expiresAt: Date
  userName: string
}): string {
  return `${head('Instalação')}
<body data-installation="${input.installationId}" data-session="${escapeHtml(input.token)}" data-expires="${input.expiresAt.toISOString()}" data-user="${escapeHtml(input.userName)}">
<div id="app"><p class="muted">Carregando…</p></div>
<script src="/placement/assets/app.js"></script>
</body>
</html>
`
}

/** Mensagem simples (acesso negado, instalação não encontrada, erro). */
export function renderPlacementMessage(
  title: string,
  text: string,
  tone: 'warn' | 'bad' | 'ok' = 'warn',
): string {
  return `${head(title)}
<body>
<h1>${escapeHtml(title)}</h1>
<div class="banner ${tone}">${escapeHtml(text)}</div>
</body>
</html>
`
}
