import { describe, expect, it } from 'vitest';
import { isValidPixPayload } from '../src/pix';

const DELLA = '00020126470014BR.GOV.BCB.PIX0125contato@dellastore.com.br5204000053039865802BR5925DELLA COMERCIO E DISTRIBU6008CURITIBA62260522669kNEwaJje85WH8Srro37630414C5';

describe('Pix copia e cola', () => {
  it('reconhece o QR da Della como válido', () => {
    expect(isValidPixPayload(DELLA)).toBe(true);
    expect(isValidPixPayload(DELLA.slice(0, -1) + '0')).toBe(false);
    expect(isValidPixPayload('qualquer coisa')).toBe(false);
  });
});
