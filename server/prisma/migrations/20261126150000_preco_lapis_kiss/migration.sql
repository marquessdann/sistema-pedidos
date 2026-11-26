-- Lápis Contorno Labial Kiss/Ruby Kisses: mesmo cálculo das pinças/Mirras/Carmesim (custo da NF 41.212 R$ 6,49 × 2,40 = R$ 15,58).
-- Pedido do Daniel (26/11/2026). Não altera status (ativo/inativo) nem estoque.
INSERT INTO "product_price_history" ("id", "productId", "oldPriceCents", "newPriceCents", "oldCostCents", "newCostCents", "createdAt")
SELECT gen_random_uuid(), p."id", p."priceCents", 1558, p."costCents", CASE WHEN p."costCents" > 0 THEN p."costCents" ELSE 649 END, now()
  FROM "products" p
 WHERE p."sku" IN ('ULE-010-RMLP01BB', 'ULE-011-RMLP02BB', 'ULE-012-RMLP03BB', 'ULE-013-RMLP04BB', 'ULE-014-RMLP05BB', 'ULE-015-RMLP06BB', 'ULE-016-RMLP14BB')
   AND p."priceCents" <> 1558;

UPDATE "products"
   SET "priceCents" = 1558, "costCents" = CASE WHEN "costCents" > 0 THEN "costCents" ELSE 649 END, "updatedAt" = now()
 WHERE "sku" IN ('ULE-010-RMLP01BB', 'ULE-011-RMLP02BB', 'ULE-012-RMLP03BB', 'ULE-013-RMLP04BB', 'ULE-014-RMLP05BB', 'ULE-015-RMLP06BB', 'ULE-016-RMLP14BB')
   AND "priceCents" <> 1558;
