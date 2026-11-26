-- Vinicius (dono) não passa por nenhuma aprovação: desconto sem limite e cliente novo já liberado (pedido do Daniel, 26/11/2026).
ALTER TABLE "sales_representatives" ADD COLUMN IF NOT EXISTS "skipApprovals" BOOLEAN NOT NULL DEFAULT false;

UPDATE "sales_representatives" r SET "skipApprovals" = true, "updatedAt" = now()
  FROM "users" u
 WHERE u."id" = r."userId" AND u."role" = 'MANAGER' AND (u."username" ILIKE 'vinicius%' OR u."name" ILIKE 'vinicius%');

-- clientes que ele já tenha cadastrado e ainda estejam aguardando aprovação ficam liberados
UPDATE "clients" c SET "status" = 'ACTIVE', "updatedAt" = now()
  FROM "sales_representatives" r
 WHERE c."salesRepId" = r."id" AND r."skipApprovals" = true AND c."status" IN ('UNDER_REVIEW', 'PENDING_REGISTRATION') AND c."deletedAt" IS NULL;
