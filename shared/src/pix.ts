/**
 * Pix "copia e cola" (BR Code / EMV). Usado para cobrar o pedido na hora com o QR Code da Della.
 * O código é o que o banco gerou (sem valor): o cliente lê o QR e digita o valor do pedido.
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
