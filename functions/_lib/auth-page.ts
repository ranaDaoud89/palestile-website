// The /auth popup page. Decap's handshake: the popup posts "authorizing:github" to its opener;
// the opener answers; the popup then posts "authorization:github:success:{json}". Every message
// goes only to this origin, and only an answer from the opener on this origin is accepted.

/** JSON for embedding inside an inline <script>: no "<", ">", "&" or line separators survive. */
function scriptJson(value: unknown): string {
  return JSON.stringify(value)
    .replace(/</g, '\\u003c')
    .replace(/>/g, '\\u003e')
    .replace(/&/g, '\\u0026')
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029');
}

export function renderAuthResult(token: string): string {
  const message = scriptJson('authorization:github:success:' + JSON.stringify({ token, provider: 'github' }));
  return `<!doctype html>
<html lang="ar" dir="rtl">
<head><meta charset="utf-8"><meta name="robots" content="noindex"><title>تسجيل الدخول</title></head>
<body>
<p>جارٍ تسجيل الدخول…</p>
<script>
(function () {
  var origin = window.location.origin;
  var opener = window.opener;
  var message = ${message};
  if (!opener) {
    document.body.textContent = 'افتحي لوحة التحرير من /admin/ ثم سجّلي الدخول من هناك.';
    return;
  }
  function onMessage(event) {
    if (event.origin !== origin || event.source !== opener) return;
    window.removeEventListener('message', onMessage, false);
    opener.postMessage(message, origin);
  }
  window.addEventListener('message', onMessage, false);
  opener.postMessage('authorizing:github', origin);
})();
</script>
</body>
</html>
`;
}
