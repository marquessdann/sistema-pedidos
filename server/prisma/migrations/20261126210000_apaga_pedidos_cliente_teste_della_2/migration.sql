-- Pedido do Daniel (26/11/2026, de novo): apaga os pedidos e orçamentos de TESTE feitos para o cliente "Della" (CNPJ 57.534.374/0001-04).
-- Mesma limpeza da migração 20261126200000 (que já rodou). O cliente continua cadastrado; desfaz baixas/reservas de estoque.

CREATE TEMP TABLE t_orders ON COMMIT DROP AS
SELECT o."id" FROM "orders" o JOIN "clients" c ON c."id" = o."clientId" WHERE c."cnpj" = '57534374000104';
CREATE TEMP TABLE t_quotes ON COMMIT DROP AS
SELECT q."id" FROM "quotes" q JOIN "clients" c ON c."id" = q."clientId" WHERE c."cnpj" = '57534374000104';

-- 1) Estoque: desfaz o efeito desses pedidos (sem mexer em entradas/ajustes manuais)
UPDATE "products" p
   SET "stockQty" = GREATEST(0, p."stockQty" - COALESCE((
         SELECT SUM(m."quantity") FROM "stock_movements" m
          WHERE m."productId" = p."id" AND m."orderId" IN (SELECT "id" FROM t_orders) AND m."type" IN ('OUT', 'RETURN', 'IN', 'ADJUST')), 0)),
       "reservedQty" = GREATEST(0, p."reservedQty" - COALESCE((
         SELECT SUM(m."quantity") FROM "stock_movements" m
          WHERE m."productId" = p."id" AND m."orderId" IN (SELECT "id" FROM t_orders) AND m."type" IN ('RESERVE', 'RELEASE')), 0)),
       "updatedAt" = now()
 WHERE EXISTS (SELECT 1 FROM "stock_movements" m WHERE m."productId" = p."id" AND m."orderId" IN (SELECT "id" FROM t_orders));
DELETE FROM "stock_movements" WHERE "orderId" IN (SELECT "id" FROM t_orders);

-- 2) PDFs gerados
DELETE FROM "stored_files" f USING "generated_documents" g
 WHERE f."fileName" = g."fileName" AND (g."orderId" IN (SELECT "id" FROM t_orders) OR g."quoteId" IN (SELECT "id" FROM t_quotes));
DELETE FROM "generated_documents" WHERE "orderId" IN (SELECT "id" FROM t_orders) OR "quoteId" IN (SELECT "id" FROM t_quotes);

-- 3) Aprovações, vínculos e os próprios pedidos/orçamentos (itens e históricos saem em cascata)
DELETE FROM "discount_approvals" WHERE "orderId" IN (SELECT "id" FROM t_orders) OR "quoteId" IN (SELECT "id" FROM t_quotes);
UPDATE "orders" SET "quoteId" = NULL WHERE "quoteId" IN (SELECT "id" FROM t_quotes);
DELETE FROM "quotes" WHERE "id" IN (SELECT "id" FROM t_quotes);
DELETE FROM "orders" WHERE "id" IN (SELECT "id" FROM t_orders);

-- 4) Se não sobrou nenhum pedido/orçamento, a numeração recomeça do 1
DELETE FROM "number_sequences" WHERE NOT EXISTS (SELECT 1 FROM "orders") AND NOT EXISTS (SELECT 1 FROM "quotes");
