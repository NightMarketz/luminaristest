// Validador determinístico (0 dependências externas) para `deploy/instances/<slug>/instance.json`
// e `release-lock.json`. Roda em qualquer VPS com Node sem precisar de `node_modules`.

const SLUG_RE = /^[a-z0-9][a-z0-9-]{1,31}$/;
const RELEASE_RE = /^release-\d{8}-\d{4}$/;
const MEM_RE = /^\d+[mg]$/i;

export function validateInstance(obj) {
  const errors = [];
  if (!obj || typeof obj !== 'object') return ['instance.json deve ser um objeto JSON'];
  if (obj.version !== 1) errors.push('version deve ser 1');
  if (typeof obj.slug !== 'string' || !SLUG_RE.test(obj.slug)) {
    errors.push('slug inválido (use 2-32 chars a-z, 0-9, hífen)');
  }
  if (typeof obj.domain !== 'string' || !obj.domain.includes('.')) {
    errors.push('domain inválido');
  }
  const srvPort = obj.ports?.server;
  const webPort = obj.ports?.web;
  if (!Number.isInteger(srvPort) || srvPort < 1024 || srvPort > 65535) errors.push('ports.server inválido');
  if (!Number.isInteger(webPort) || webPort < 1024 || webPort > 65535) errors.push('ports.web inválido');
  if (srvPort && webPort && srvPort === webPort) errors.push('ports.server e ports.web devem ser diferentes');

  if (typeof obj.release !== 'string' || !RELEASE_RE.test(obj.release)) {
    errors.push('release deve seguir release-AAAAMMDD-HHMM');
  }
  if (typeof obj.images?.server_ref !== 'string' || !obj.images.server_ref.includes(':')) {
    errors.push('images.server_ref inválido');
  }
  if (typeof obj.images?.web_ref !== 'string' || !obj.images.web_ref.includes(':')) {
    errors.push('images.web_ref inválido');
  }
  if (obj.limits?.server_mem && !MEM_RE.test(obj.limits.server_mem)) errors.push('limits.server_mem inválido');
  if (obj.limits?.web_mem && !MEM_RE.test(obj.limits.web_mem)) errors.push('limits.web_mem inválido');
  if (typeof obj.canary !== 'boolean') errors.push('canary deve ser boolean');
  return errors;
}

export function validateReleaseLock(obj) {
  const errors = [];
  if (!obj || typeof obj !== 'object') return ['release-lock.json deve ser um objeto JSON'];
  if (obj.version !== 1) errors.push('release-lock version deve ser 1');
  if (typeof obj.release !== 'string' || !RELEASE_RE.test(obj.release)) {
    errors.push('release-lock release deve seguir release-AAAAMMDD-HHMM');
  }
  if (typeof obj.images?.server?.ref !== 'string' || !obj.images.server.ref) {
    errors.push('release-lock images.server.ref ausente');
  }
  if (typeof obj.images?.web?.ref !== 'string' || !obj.images.web.ref) {
    errors.push('release-lock images.web.ref ausente');
  }
  return errors;
}
