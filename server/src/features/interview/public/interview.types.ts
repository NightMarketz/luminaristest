/**
 * API pública de `interview` — o idioma da entrevista, para outra feature localizar texto de preset
 * (ADR-MODULE-BOUNDARIES §10 e §11.5). Arquivo `*.types.ts`: só reexporta, por nome, tipo e constante de
 * `models/interviewText`; a definição mora lá.
 */
export { DEFAULT_INTERVIEW_LOCALE, INTERVIEW_LOCALES, type InterviewLocale } from '../models/interviewText';
