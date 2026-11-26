-- Pedido do Daniel (25/11/2026): remover tudo da marca Enaldinho do site.
-- Produtos sem vendas/orçamentos são apagados de vez (com fotos, histórico de preço e estoque);
-- os que já aparecem em algum pedido/orçamento ficam só ocultos (excluídos + inativos) para não quebrar o histórico.
-- Idempotente: se não houver nada da Enaldinho, não faz nada.

CREATE TEMP TABLE enal_prod ON COMMIT DROP AS
SELECT p."id"
  FROM "products" p
  LEFT JOIN "brands" b ON b."id" = p."brandId"
 WHERE b."name" ILIKE '%enaldinho%'
    OR p."sku" IN ('BLP-001-7899661779133', 'BLP-002-7899661779126', 'BLP-003-7899661779157', 'BLP-004-7899661779140',
                   'GEL-001-7899661779171', 'HLB-001-7899661779065', 'HLB-002-7899661779058', 'HLB-003-7899661779072');

CREATE TEMP TABLE enal_keep ON COMMIT DROP AS
SELECT e."id" FROM enal_prod e
 WHERE EXISTS (SELECT 1 FROM "order_items" i WHERE i."productId" = e."id")
    OR EXISTS (SELECT 1 FROM "quote_items" i WHERE i."productId" = e."id");

-- 1) Fotos (arquivos e vínculos)
DELETE FROM "stored_files" f USING "product_images" pi
 WHERE f."fileName" = pi."fileName" AND pi."productId" IN (SELECT "id" FROM enal_prod);
DELETE FROM "product_images" WHERE "productId" IN (SELECT "id" FROM enal_prod);

-- 2) Regras de preço específicas desses produtos
DELETE FROM "pricing_rules" WHERE "productId" IN (SELECT "id" FROM enal_prod);

-- 3) Produtos que nunca foram vendidos/orçados: apaga de vez
DELETE FROM "stock_movements" WHERE "productId" IN (SELECT "id" FROM enal_prod EXCEPT SELECT "id" FROM enal_keep);
DELETE FROM "product_price_history" WHERE "productId" IN (SELECT "id" FROM enal_prod EXCEPT SELECT "id" FROM enal_keep);
DELETE FROM "products" WHERE "id" IN (SELECT "id" FROM enal_prod EXCEPT SELECT "id" FROM enal_keep);

-- 4) Produtos com histórico de venda: somem do site, mas o pedido antigo continua legível
UPDATE "products" SET "active" = false, "deletedAt" = COALESCE("deletedAt", now()), "updatedAt" = now()
 WHERE "id" IN (SELECT "id" FROM enal_keep);

-- 5) Marca: apaga se ficou vazia; senão, só inativa
DELETE FROM "brands" b WHERE b."name" ILIKE '%enaldinho%'
   AND NOT EXISTS (SELECT 1 FROM "products" p WHERE p."brandId" = b."id");
UPDATE "brands" SET "active" = false, "updatedAt" = now() WHERE "name" ILIKE '%enaldinho%';
