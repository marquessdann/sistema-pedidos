/**
 * Pix "copia e cola" (BR Code / EMV). Usado para cobrar o pedido na hora com o QR Code da Della.
 * O código base (sem valor) é o que o banco gerou; aqui só inserimos o valor do pedido e recalculamos o CRC.
 */

interface Tlv {
  id: string;
  value: string;
}

function parseTlv(s: string): Tlv[] | null {
  const out: Tlv[] = [];
  let i = 0;
  while (i < s.length) {
    if (i + 4 > s.length) return null;
    const id = s.slice(i, i + 2);
    const len = Number(s.slice(i + 2, i + 4));
    if (!/^\d{2}$/.test(id) || !Number.isInteger(len)) return null;
    const value = s.slice(i + 4, i + 4 + len);
    if (value.length !== len) return null;
    out.push({ id, value });
    i += 4 + len;
  }
  return out;
}

const tlv = (id: string, value: string) => `${id}${String(value.length).padStart(2, '0')}${value}`;

/** CRC16-CCITT (polinômio 0x1021, inicial 0xFFFF), como exige o padrão do Pix. */
export function pixCrc16(payload: string): string {
  let crc = 0xffff;
  for (let i = 0; i < payload.length; i++) {
    crc ^= payload.charCodeAt(i) << 8;
    for (let b = 0; b < 8; b++) crc = crc & 0x8000 ? ((crc << 1) ^ 0x1021) & 0xffff : (crc << 1) & 0xffff;
  }
  return crc.toString(16).toUpperCase().padStart(4, '0');
}

/** Confere se o texto é um Pix copia e cola válido (estrutura e CRC). */
export function isValidPixPayload(payload: string | null | undefined): boolean {
  const p = (payload ?? '').trim();
  if (!p.startsWith('000201') || !p.includes('BR.GOV.BCB.PIX')) return false;
  const items = parseTlv(p);
  if (!items || items.at(-1)?.id !== '63') return false;
  return pixCrc16(p.slice(0, -4)) === p.slice(-4).toUpperCase();
}

/** Mesmo Pix, agora com o valor (centavos). Sem valor (0 ou inválido), devolve o código original. */
export function pixWithAmount(payload: string, cents: number): string {
  const p = payload.trim();
  const items = parseTlv(p);
  if (!items || !Number.isFinite(cents) || cents <= 0) return p;
  const kept = items.filter((x) => x.id !== '54' && x.id !== '63');
  kept.push({ id: '54', value: (Math.round(cents) / 100).toFixed(2) });
  kept.sort((a, b) => Number(a.id) - Number(b.id));
  const body = kept.map((x) => tlv(x.id, x.value)).join('') + '6304';
  return body + pixCrc16(body);
}
