-- Vinicius (dono) vende para toda a carteira de clientes, inclusive os do Victor (pedido do Daniel, 26/11/2026).
ALTER TABLE "sales_representatives" ADD COLUMN IF NOT EXISTS "canSellToAllClients" BOOLEAN NOT NULL DEFAULT false;

UPDATE "sales_representatives" r SET "canSellToAllClients" = true, "canQuickRegisterClients" = true, "updatedAt" = now()
  FROM "users" u
 WHERE u."id" = r."userId" AND u."role" = 'MANAGER' AND (u."username" ILIKE 'vinicius%' OR u."name" ILIKE 'vinicius%');
