import { describe, expect, it } from 'vitest';
import { isValidPixPayload, pixWithAmount } from '../src/pix';

const DELLA = '00020126470014BR.GOV.BCB.PIX0125contato@dellastore.com.br5204000053039865802BR5925DELLA COMERCIO E DISTRIBU6008CURITIBA62260522669kNEwaJje85WH8Srro37630414C5';

describe('Pix copia e cola', () => {
  it('reconhece o QR da Della como válido', () => {
    expect(isValidPixPayload(DELLA)).toBe(true);
    expect(isValidPixPayload(DELLA.slice(0, -1) + '0')).toBe(false);
    expect(isValidPixPayload('qualquer coisa')).toBe(false);
  });
  it('insere o valor do pedido mantendo chave, nome, cidade e identificador', () => {
    const p = pixWithAmount(DELLA, 123456);
    expect(isValidPixPayload(p)).toBe(true);
    expect(p).toContain('5407' + '1234.56');
    expect(p).toContain('contato@dellastore.com.br');
    expect(p).toContain('669kNEwaJje85WH8Srro37');
    expect(p.indexOf('5303986')).toBeLessThan(p.indexOf('54071234.56'));
    expect(p.indexOf('54071234.56')).toBeLessThan(p.indexOf('5802BR'));
    expect(pixWithAmount(p, 1990)).toContain('540519.90');
    expect(pixWithAmount(DELLA, 0)).toBe(DELLA);
  });
});
