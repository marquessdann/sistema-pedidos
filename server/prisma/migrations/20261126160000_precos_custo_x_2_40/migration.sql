-- Preço dos produtos que estavam sem preço (R$ 1,00 de teste): custo × 2,40, mesmo cálculo das pinças/Mirras/Carmesim.
-- Custo: Kiss = NF 41.212 (sem ST); Hidramais = tabela do "Pedido 30k" (TAB + IPI, sem ST). Pedido do Daniel (26/11/2026).
-- Não altera ativo/inativo nem estoque. Só mexe em quem ainda está com preço de teste (até R$ 1,00).
CREATE TEMP TABLE novo_preco (sku text, price int, cost int) ON COMMIT DROP;
INSERT INTO novo_preco VALUES
  ('CRE-016-10975', 2460, 1025),
  ('CRE-026-10277', 12197, 5082),
  ('CRE-027-10275', 12197, 5082),
  ('ILM-017-11070', 5986, 2494),
  ('ILM-018-11105', 5986, 2494),
  ('LOC-001-10829', 3415, 1423),
  ('LOC-002-11073', 3415, 1423),
  ('LOC-003-10723', 3415, 1423),
  ('LOC-004-10000', 3415, 1423),
  ('LOC-005-10001', 3415, 1423),
  ('LOC-006-11011', 3415, 1423),
  ('LOC-007-10003', 3415, 1423),
  ('LOC-008-10230', 3415, 1423),
  ('LOC-009-10911', 3415, 1423),
  ('LOC-010-10004', 3415, 1423),
  ('LOC-011-10603', 3415, 1423),
  ('LOC-012-11078', 3415, 1423),
  ('LOC-013-11077', 3415, 1423),
  ('LOC-014-10007', 3415, 1423),
  ('LOC-015-10936', 3415, 1423),
  ('MASC-025-10924', 665, 277),
  ('MASC-024-10925', 665, 277),
  ('SAB-021-10725', 3374, 1406),
  ('SAB-022-10026', 3374, 1406),
  ('SAB-023-10910', 2018, 841),
  ('OLE-019-10724', 3478, 1449),
  ('OLE-020-10624', 3478, 1449),
  ('BDS-005-BS07B', 4949, 2062),
  ('BDS-004-BS01B', 4949, 2062),
  ('BDS-006-BS09B', 4949, 2062),
  ('BDS-008-BSS02BB', 3398, 1416),
  ('BDS-009-BSS03BB', 3398, 1416),
  ('BDS-007-BSS01BB', 3398, 1416),
  ('SHM-001-CCS02BB', 4272, 1780),
  ('SHM-002-CCS04BB', 4272, 1780),
  ('SHM-003-CCS07BB', 4272, 1780);

INSERT INTO "product_price_history" ("id", "productId", "oldPriceCents", "newPriceCents", "oldCostCents", "newCostCents", "createdAt")
SELECT gen_random_uuid(), p."id", p."priceCents", n.price, p."costCents", CASE WHEN p."costCents" > 0 THEN p."costCents" ELSE n.cost END, now()
  FROM "products" p JOIN novo_preco n ON n.sku = p."sku"
 WHERE p."priceCents" <= 100;

UPDATE "products" p
   SET "priceCents" = n.price,
       "costCents" = CASE WHEN p."costCents" > 0 THEN p."costCents" ELSE n.cost END,
       "updatedAt" = now()
  FROM novo_preco n
 WHERE n.sku = p."sku" AND p."priceCents" <= 100;
