// Uint8Array → data: URL (the runtime has no Buffer).

const A = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';

export function base64(bytes) {
  const parts = [];
  let out = '';
  const n = bytes.length;
  let i = 0;
  for (; i + 2 < n; i += 3) {
    const v = (bytes[i] << 16) | (bytes[i + 1] << 8) | bytes[i + 2];
    out += A[(v >> 18) & 63] + A[(v >> 12) & 63] + A[(v >> 6) & 63] + A[v & 63];
    if (out.length >= 32768) { parts.push(out); out = ''; }
  }
  if (i < n) {
    const two = i + 1 < n;
    const v = (bytes[i] << 16) | ((two ? bytes[i + 1] : 0) << 8);
    out += A[(v >> 18) & 63] + A[(v >> 12) & 63] + (two ? A[(v >> 6) & 63] : '=') + '=';
  }
  parts.push(out);
  return parts.join('');
}

export function mimeOf(b) {
  if (b[0] === 0x89 && b[1] === 0x50) return 'image/png';
  if (b[0] === 0x52 && b[1] === 0x49 && b[8] === 0x57 && b[9] === 0x45) return 'image/webp';
  return 'image/jpeg';
}

export const dataUrl = (bytes) => `data:${mimeOf(bytes)};base64,${base64(bytes)}`;
