import { getCookie, type H3Event } from 'h3';
export function sessionHeader(event: H3Event) {
  const value = getCookie(event, 'HYPE_SESSION');
  return value ? 'HYPE_SESSION=' + encodeURIComponent(value) : null;
}
