-- Hidramais fica de fora do cálculo custo × 2,40 (pedido do Daniel, 26/11/2026): volta ao preço de teste (R$ 1,00)
-- e ao custo anterior (vazio), só nos itens que ainda estão com o valor calculado pela migração anterior.
CREATE TEMP TABLE hid_desfaz (sku text, price int, cost int) ON COMMIT DROP;
INSERT INTO hid_desfaz VALUES
  ('CRE-016-10975', 2460, 1025), ('CRE-026-10277', 12197, 5082), ('CRE-027-10275', 12197, 5082),
  ('ILM-017-11070', 5986, 2494), ('ILM-018-11105', 5986, 2494),
  ('LOC-001-10829', 3415, 1423), ('LOC-002-11073', 3415, 1423), ('LOC-003-10723', 3415, 1423), ('LOC-004-10000', 3415, 1423),
  ('LOC-005-10001', 3415, 1423), ('LOC-006-11011', 3415, 1423), ('LOC-007-10003', 3415, 1423), ('LOC-008-10230', 3415, 1423),
  ('LOC-009-10911', 3415, 1423), ('LOC-010-10004', 3415, 1423), ('LOC-011-10603', 3415, 1423), ('LOC-012-11078', 3415, 1423),
  ('LOC-013-11077', 3415, 1423), ('LOC-014-10007', 3415, 1423), ('LOC-015-10936', 3415, 1423),
  ('MASC-024-10925', 665, 277), ('MASC-025-10924', 665, 277),
  ('SAB-021-10725', 3374, 1406), ('SAB-022-10026', 3374, 1406), ('SAB-023-10910', 2018, 841),
  ('OLE-019-10724', 3478, 1449), ('OLE-020-10624', 3478, 1449);

INSERT INTO "product_price_history" ("id", "productId", "oldPriceCents", "newPriceCents", "oldCostCents", "newCostCents", "createdAt")
SELECT gen_random_uuid(), p."id", p."priceCents", 100, p."costCents", CASE WHEN p."costCents" = h.cost THEN 0 ELSE p."costCents" END, now()
  FROM "products" p JOIN hid_desfaz h ON h.sku = p."sku"
 WHERE p."priceCents" = h.price;

UPDATE "products" p
   SET "priceCents" = 100,
       "costCents" = CASE WHEN p."costCents" = h.cost THEN 0 ELSE p."costCents" END,
       "updatedAt" = now()
  FROM hid_desfaz h
 WHERE h.sku = p."sku" AND p."priceCents" = h.price;
