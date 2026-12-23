import { apiFetch } from '../api/session-fetch';

/**
 * Multipart helpers (FE-INCR-NFE, F-FENFE-7 → a): extracted BY MOVE from `accounting.service.ts`
 * (`reconParseError` and friends) so a third copy of the same technique does not appear in `nfe.service.ts`.
 * `apiClient` forces `application/json`, so every file upload goes through `apiFetch` + `FormData`; the browser
 * sets the multipart boundary — never set `Content-Type` here. The session goes in the cookie (`apiFetch`).
 *
 * `postMultipart` below is an ADDITIVE extension (FE-INCR-COMPLIANCE-2, Fork F-COMP2-7 → b):
 * the referential-catalog import (`referential.service.ts`) is a 4th multipart call site.
 */

/** Same shape `apiClient` throws (`{ ...serverBody, status }`) so `resolveError` reads it unchanged. */
export async function multipartParseError(response: Response): Promise<Record<string, unknown>> {
  let body: Record<string, unknown> = {};
  try {
    const text = await response.text();
    body = text ? (JSON.parse(text) as Record<string, unknown>) : {};
  } catch {
    body = {};
  }
  if (!body.error && !body.message) {
    body.error = `Erro ${response.status}: ${response.statusText}`;
  }
  body.status = response.status;
  return body;
}

interface Envelope<T> {
  success: boolean;
  data: T;
}

/** POST a `FormData` body to the API `path` and unwrap the backend's `{ success, data }` envelope. */
export async function postMultipart<T>(path: string, form: FormData): Promise<T> {
  const response = await apiFetch(path, { method: 'POST', body: form });
  if (!response.ok) throw await multipartParseError(response);
  const res = (await response.json()) as Envelope<T>;
  return res.data;
}

/**
 * PUT a `FormData` body (same contract as `postMultipart`, other verb). ADDITIVE (FE-INCR-NFCE PR-A1, BAL-8): the
 * fiscal-certificate upload route is `PUT /fiscal-certificates/:unitId`, and `apiClient` cannot send multipart.
 */
export async function putMultipart<T>(path: string, form: FormData): Promise<T> {
  const response = await apiFetch(path, { method: 'PUT', body: form });
  if (!response.ok) throw await multipartParseError(response);
  const res = (await response.json()) as Envelope<T>;
  return res.data;
}

/**
 * Stream a binary GET (e.g. a PDF receipt) to a browser download via a transient object URL. Extracted BY MOVE from
 * `accounting.service.ts` (`reconStreamDownload`) when the package-sale receipt became its 2nd consumer
 * (FE-INCR-PACOTE-VALIDADE). `dataExchange.service.ts` still carries its own copy (out-of-scope finding).
 */
export async function multipartStreamDownload(path: string, fileName: string): Promise<void> {
  const response = await apiFetch(path, { method: 'GET' });
  if (!response.ok) throw await multipartParseError(response);
  const blob = await response.blob();
  const objectUrl = URL.createObjectURL(blob);
  try {
    const anchor = document.createElement('a');
    anchor.href = objectUrl;
    anchor.download = fileName || 'download';
    document.body.appendChild(anchor);
    anchor.click();
    document.body.removeChild(anchor);
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}
