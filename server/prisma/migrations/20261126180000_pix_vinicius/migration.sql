-- "Pague agora via Pix" ao confirmar o pedido — só para o Vinicius (pedido do Daniel, 26/11/2026).
-- Código do QR Code da Della (chave contato@dellastore.com.br); o valor do pedido é inserido na hora pelo sistema.
ALTER TABLE "sales_representatives" ADD COLUMN IF NOT EXISTS "pixPayload" TEXT;

UPDATE "sales_representatives" r
   SET "pixPayload" = '00020126470014BR.GOV.BCB.PIX0125contato@dellastore.com.br5204000053039865802BR5925DELLA COMERCIO E DISTRIBU6008CURITIBA62260522669kNEwaJje85WH8Srro37630414C5',
       "updatedAt" = now()
  FROM "users" u
 WHERE u."id" = r."userId" AND u."role" = 'MANAGER' AND (u."username" ILIKE 'vinicius%' OR u."name" ILIKE 'vinicius%');
