-- Cadastro rápido de cliente (venda porta a porta): CNPJ passa a ser opcional e o vendedor
-- com a permissão cadastra só nome, telefone e endereço. Liberado para o Vinicius (pedido do Daniel, 26/11/2026).
ALTER TABLE "clients" ALTER COLUMN "cnpj" DROP NOT NULL;
ALTER TABLE "sales_representatives" ADD COLUMN IF NOT EXISTS "canQuickRegisterClients" BOOLEAN NOT NULL DEFAULT false;

UPDATE "sales_representatives" r SET "canQuickRegisterClients" = true, "updatedAt" = now()
  FROM "users" u
 WHERE u."id" = r."userId" AND u."role" = 'MANAGER' AND (u."username" ILIKE 'vinicius%' OR u."name" ILIKE 'vinicius%');
