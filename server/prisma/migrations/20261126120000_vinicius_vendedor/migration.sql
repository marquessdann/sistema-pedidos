-- Pedido do Daniel (26/11/2026): o gestor Vinicius também vende, com as mesmas condições do vendedor Victor.
-- Cria o cadastro de vendedor ligado ao usuário do Vinicius (copiando cargo, desconto máximo, comissão e permissões do Victor)
-- e coloca o próprio Vinicius na lista de vendedores que ele acompanha como gestor. Idempotente.

INSERT INTO "sales_representatives" (
  "id", "userId", "fullName", "title", "commissionBps", "maxDiscountBps",
  "canViewAllOrders", "canViewCost", "canViewClientTotals", "canViewFinanceContact", "createdAt", "updatedAt")
SELECT gen_random_uuid(), u."id", u."name", v."title", v."commissionBps", v."maxDiscountBps",
       v."canViewAllOrders", v."canViewCost", v."canViewClientTotals", v."canViewFinanceContact", now(), now()
  FROM "users" u
  CROSS JOIN LATERAL (
    SELECT r.* FROM "sales_representatives" r JOIN "users" vu ON vu."id" = r."userId"
     WHERE r."deletedAt" IS NULL AND (vu."username" ILIKE 'victor%' OR r."fullName" ILIKE 'victor%')
     ORDER BY r."createdAt" LIMIT 1
  ) v
 WHERE u."role" = 'MANAGER' AND (u."username" ILIKE 'vinicius%' OR u."name" ILIKE 'vinicius%')
ON CONFLICT ("userId") DO UPDATE SET "deletedAt" = NULL, "updatedAt" = now();

INSERT INTO "manager_reps" ("managerId", "salesRepId")
SELECT m."id", r."id"
  FROM "manager_profiles" m
  JOIN "users" u ON u."id" = m."userId"
  JOIN "sales_representatives" r ON r."userId" = u."id"
 WHERE u."role" = 'MANAGER' AND (u."username" ILIKE 'vinicius%' OR u."name" ILIKE 'vinicius%')
ON CONFLICT DO NOTHING;
