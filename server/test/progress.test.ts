import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import { Agent, key, loginAdmin, loginVictor, makeApp, prisma, seedBase, type Fixtures } from './helpers';
import { hashPassword } from '../src/lib/password';

let app: FastifyInstance;
let fx: Fixtures;
beforeAll(async () => {
  app = await makeApp();
});
afterAll(async () => {
  await app.close();
});
beforeEach(async () => {
  fx = await seedBase();
});

async function confirmedOrder() {
  const v = await loginVictor(app);
  const r = await v.post('/api/seller/orders', { idempotencyKey: key(), action: 'CONFIRM', clientId: fx.clientVictor, items: [{ productId: fx.p1, quantity: 2 }], notes: 'Entregar pela manhã' });
  expect(r.status).toBe(201);
  return { v, order: r.body.order };
}

async function loginAntonio() {
  const a = await loginAdmin(app);
  const c = await a.post('/api/admin/users', { username: 'antonio', name: 'Antonio', password: 'Logistica2026', role: 'LOGISTICS' });
  expect(c.status).toBe(201);
  const l = new Agent(app);
  expect((await l.login('antonio', 'Logistica2026')).status).toBe(200);
  const pw = await l.post('/api/auth/change-password', { currentPassword: 'Logistica2026', newPassword: 'Separacao2027' });
  expect(pw.status).toBe(200);
  return l;
}

describe('Ciclo do pedido com chavinhas', () => {
  it('administrador: aprovado → faturado → enviado para a logística; o vendedor vê o status', async () => {
    const { v, order } = await confirmedOrder();
    const a = await loginAdmin(app);
    let r = await a.post(`/api/admin/orders/${order.id}/progress`, { step: 'APPROVED', on: true });
    expect(r.body.status).toBe('APPROVED');
    r = await a.post(`/api/admin/orders/${order.id}/progress`, { step: 'AWAITING_PICKING', on: true }); // pula o faturado: marca junto
    expect(r.body.status).toBe('AWAITING_PICKING');
    expect((await v.get(`/api/seller/orders/${order.id}`)).body.status).toBe('AWAITING_PICKING');
    const hist = await prisma.orderStatusHistory.findMany({ where: { orderId: order.id }, orderBy: { createdAt: 'asc' } });
    expect(hist.map((h) => h.toStatus)).toEqual(['CREATED', 'APPROVED', 'INVOICED', 'AWAITING_PICKING']);
    expect(hist.at(-1)!.note).toBe('Marcado: Enviado para a logística');
  });

  it('desligar volta para a etapa anterior', async () => {
    const { order } = await confirmedOrder();
    const a = await loginAdmin(app);
    await a.post(`/api/admin/orders/${order.id}/progress`, { step: 'INVOICED', on: true });
    let r = await a.post(`/api/admin/orders/${order.id}/progress`, { step: 'INVOICED', on: false });
    expect(r.body.status).toBe('APPROVED');
    r = await a.post(`/api/admin/orders/${order.id}/progress`, { step: 'APPROVED', on: false });
    expect(r.body.status).toBe('CREATED');
    const last = await prisma.orderStatusHistory.findFirst({ where: { orderId: order.id }, orderBy: { createdAt: 'desc' } });
    expect(last!.note).toBe('Desmarcado: Aprovado');
  });

  it('logística (Antonio): só vê pedidos enviados para a logística, sem valores, e marca só as etapas dela', async () => {
    const { v, order } = await confirmedOrder();
    const a = await loginAdmin(app);
    const l = await loginAntonio();

    // antes de ir para a logística: não aparece e não pode mexer
    expect((await l.get('/api/logistics/orders')).body.items).toHaveLength(0);
    expect((await l.post(`/api/logistics/orders/${order.id}/progress`, { step: 'LOGISTICS_RECEIVED', on: true })).status).toBe(404);

    await a.post(`/api/admin/orders/${order.id}/progress`, { step: 'AWAITING_PICKING', on: true });
    const list = await l.get('/api/logistics/orders');
    expect(list.body.items).toHaveLength(1);
    expect(list.body.counts).toMatchObject({ new: 1, received: 0, picking: 0, separated: 0, route: 0 });
    const raw = JSON.stringify(list.body);
    expect(raw).not.toMatch(/Cents|price|discount|margin|commission/i);
    expect(list.body.items[0].items[0]).toMatchObject({ sku: 'A-001', quantity: 2 });
    expect(list.body.items[0].notes).toBe('Entregar pela manhã');

    for (const step of ['LOGISTICS_RECEIVED', 'PICKING', 'AWAITING_SHIPMENT', 'OUT_FOR_DELIVERY']) {
      const r = await l.post(`/api/logistics/orders/${order.id}/progress`, { step, on: true });
      expect(r.status, step).toBe(200);
    }
    expect((await v.get(`/api/seller/orders/${order.id}`)).body.status).toBe('OUT_FOR_DELIVERY');
    expect((await l.get('/api/logistics/orders?tab=new')).body.items).toHaveLength(0);
    expect((await l.get('/api/logistics/orders?tab=separated')).body.items).toHaveLength(0);
    expect((await l.get('/api/logistics/orders?tab=route')).body.items).toHaveLength(1);
    expect((await l.post(`/api/logistics/orders/${order.id}/progress`, { step: 'DELIVERED', on: true })).body.status).toBe('DELIVERED');
    const done = await l.get('/api/logistics/orders?tab=done');
    expect(done.body.items).toHaveLength(1);
    expect(done.body.counts.done).toBe(1);

    // etapas do escritório e áreas restritas: bloqueadas
    expect((await l.post(`/api/logistics/orders/${order.id}/progress`, { step: 'INVOICED', on: false })).status).toBe(400);
    expect((await l.post(`/api/admin/orders/${order.id}/progress`, { step: 'INVOICED', on: false })).status).toBe(403);
    expect((await l.get('/api/admin/orders')).status).toBe(403);
    expect((await l.get('/api/seller/catalog')).status).toBe(403);
    expect((await l.get(`/api/documents/orders/${order.id}`)).status).toBe(403);

    const hist = await prisma.orderStatusHistory.findFirst({ where: { orderId: order.id, toStatus: 'DELIVERED' }, include: { user: true } });
    expect(hist!.user.name).toBe('Antonio');
  });

  it('logística baixa o PDF de separação (sem valores)', async () => {
    const { order } = await confirmedOrder();
    const a = await loginAdmin(app);
    const l = await loginAntonio();
    await a.post(`/api/admin/orders/${order.id}/progress`, { step: 'AWAITING_PICKING', on: true });
    const r = await l.get(`/api/logistics/orders/${order.id}/picking.pdf`);
    expect(r.status).toBe(200);
    expect(String(r.headers['content-type'])).toContain('application/pdf');
    expect(r.raw.subarray(0, 4).toString()).toBe('%PDF');
  });

  it('logística não desmarca abaixo de "Enviado para a logística"', async () => {
    const { order } = await confirmedOrder();
    const a = await loginAdmin(app);
    const l = await loginAntonio();
    await a.post(`/api/admin/orders/${order.id}/progress`, { step: 'AWAITING_PICKING', on: true });
    await l.post(`/api/logistics/orders/${order.id}/progress`, { step: 'LOGISTICS_RECEIVED', on: true });
    const r = await l.post(`/api/logistics/orders/${order.id}/progress`, { step: 'LOGISTICS_RECEIVED', on: false });
    expect(r.body.status).toBe('AWAITING_PICKING');
  });

  it('gestor com permissão usa as chavinhas; vendedor não', async () => {
    const { v, order } = await confirmedOrder();
    await prisma.user.create({
      data: {
        username: 'vinicius',
        name: 'Vinicius',
        role: 'MANAGER',
        passwordHash: await hashPassword('123456'),
        managerProfile: { create: { canUpdateOrderStatus: true, reps: { create: [{ salesRepId: fx.victorRepId }] } } },
      },
    });
    const m = new Agent(app);
    expect((await m.login('vinicius', '123456')).status).toBe(200);
    const r = await m.post(`/api/manager/orders/${order.id}/progress`, { step: 'INVOICED', on: true });
    expect(r.body.status).toBe('INVOICED');
    expect((await v.post(`/api/admin/orders/${order.id}/progress`, { step: 'DELIVERED', on: true })).status).toBe(403);
  });

  it('pedido cancelado não tem andamento', async () => {
    const { order } = await confirmedOrder();
    const a = await loginAdmin(app);
    await a.post(`/api/admin/orders/${order.id}/status`, { status: 'CANCELLED', note: 'teste de cancelamento' });
    expect((await a.post(`/api/admin/orders/${order.id}/progress`, { step: 'APPROVED', on: true })).status).toBe(422);
  });
});

describe('Gestor que também vende', () => {
  it('Vinicius com cadastro de vendedor faz pedido como o Victor; sem cadastro, não', async () => {
    const victorRep = await prisma.salesRep.findUniqueOrThrow({ where: { id: fx.victorRepId } });
    const u = await prisma.user.create({
      data: {
        username: 'vinicius',
        name: 'Vinicius',
        role: 'MANAGER',
        passwordHash: await hashPassword('123456'),
        managerProfile: { create: { canViewSales: true, reps: { create: [{ salesRepId: fx.victorRepId }] } } },
      },
    });
    const m = new Agent(app);
    expect((await m.login('vinicius', '123456')).status).toBe(200);
    expect((await m.get('/api/seller/catalog')).status).toBe(403);

    await prisma.salesRep.create({ data: { userId: u.id, fullName: 'Vinicius', maxDiscountBps: victorRep.maxDiscountBps } });
    // sem a permissão de carteira toda, não vê o cliente do Victor
    expect((await m.get(`/api/seller/clients/${fx.clientVictor}`)).status).toBe(404);
    await prisma.salesRep.update({ where: { userId: u.id }, data: { canSellToAllClients: true } });
    const mine = { id: fx.clientVictor };
    expect((await m.get('/api/seller/clients')).body.items.map((x: any) => x.id)).toContain(fx.clientVictor);
    const me = await m.get('/api/auth/me');
    expect(me.body.rep.fullName).toBe('Vinicius');
    expect((await m.get('/api/seller/catalog')).status).toBe(200);
    const r = await m.post('/api/seller/orders', { idempotencyKey: key(), action: 'CONFIRM', clientId: mine.id, items: [{ productId: fx.p1, quantity: 1 }] });
    expect(r.status).toBe(201);
    expect((await m.get(`/api/documents/orders/${r.body.order.id}`)).status).toBe(200);
    // Pix "pague agora": só aceita código válido e aparece no /me
    const a = await loginAdmin(app);
    const repRow = await prisma.salesRep.findUniqueOrThrow({ where: { userId: u.id } });
    const base = { fullName: 'Vinicius', maxDiscountBps: 500 };
    expect((await a.put(`/api/admin/reps/${repRow.id}`, { ...base, pixPayload: 'pix errado' })).status).toBe(400);
    const PIX = '00020126470014BR.GOV.BCB.PIX0125contato@dellastore.com.br5204000053039865802BR5925DELLA COMERCIO E DISTRIBU6008CURITIBA62260522669kNEwaJje85WH8Srro37630414C5';
    expect((await a.put(`/api/admin/reps/${repRow.id}`, { ...base, canSellToAllClients: true, pixPayload: PIX })).status).toBe(200);
    expect((await m.get('/api/auth/me')).body.rep.pixPayload).toBe(PIX);
    // dono sem aprovações: desconto acima do limite confirma direto; cliente completo já entra liberado
    await prisma.salesRep.update({ where: { userId: u.id }, data: { skipApprovals: true, maxDiscountBps: 500 } });
    const big = await m.post('/api/seller/orders', { idempotencyKey: key(), action: 'CONFIRM', clientId: mine.id, generalDiscountBps: 3000, items: [{ productId: fx.p1, quantity: 1 }] });
    expect(big.status).toBe(201);
    expect(big.body.order.status).toBe('CREATED');
    expect((await m.get('/api/auth/me')).body.rep.maxDiscountBps).toBe(10000);
    const cli = await m.post('/api/seller/clients', { legalName: 'Mercado do Dono Ltda', cnpj: '45678912000155', commercialPhone: '41999990000' });
    expect(cli.status).toBe(201);
    expect(cli.body.status).toBe('ACTIVE');
    // Victor continua com limite e aprovação
    const vic = await loginVictor(app);
    expect((await vic.post('/api/seller/orders', { idempotencyKey: key(), action: 'CONFIRM', clientId: mine.id, generalDiscountBps: 3000, items: [{ productId: fx.p1, quantity: 1 }] })).status).not.toBe(201);
    // continua com o painel de gestor
    expect((await m.get('/api/manager/orders')).status).toBe(200);
  });
});

describe('Cadastro rápido de cliente (porta a porta)', () => {
  it('só com permissão: nome, telefone e endereço, sem CNPJ, e já vende', async () => {
    const v = await loginVictor(app);
    const body = { name: 'Maria da Silva', phone: '(41) 99876-5432', address: 'Rua das Flores, 100 - Boqueirão, Curitiba' };
    expect((await v.post('/api/seller/clients/quick', body)).status).toBe(403);

    await prisma.salesRep.update({ where: { id: fx.victorRepId }, data: { canQuickRegisterClients: true } });
    expect((await v.post('/api/seller/clients/quick', { ...body, phone: '' })).status).toBe(400);
    const r = await v.post('/api/seller/clients/quick', body);
    expect(r.status).toBe(201);
    expect(r.body.status).toBe('ACTIVE');
    // reenvio (sincronização) não duplica
    const again = await v.post('/api/seller/clients/quick', body);
    expect(again.body.id).toBe(r.body.id);
    const c = await prisma.client.findUniqueOrThrow({ where: { id: r.body.id } });
    expect(c).toMatchObject({ cnpj: null, legalName: 'Maria da Silva', commercialPhone: '41998765432', street: body.address, salesRepId: fx.victorRepId });
    // com CNPJ (opcional): válido entra; repetido é recusado
    const comCnpj = await v.post('/api/seller/clients/quick', { ...body, name: 'Loja do Zé', cnpj: '45678912000155' });
    expect(comCnpj.status).toBe(201);
    expect((await prisma.client.findUniqueOrThrow({ where: { id: comCnpj.body.id } })).cnpj).toBe('45678912000155');
    expect((await v.post('/api/seller/clients/quick', { ...body, name: 'Outra', cnpj: '45678912000155' })).status).toBe(409);
    expect((await v.post('/api/seller/clients/quick', { ...body, name: 'Outra', cnpj: '11222333000100' })).status).toBe(400);
    // um segundo cliente sem CNPJ também pode
    expect((await v.post('/api/seller/clients/quick', { ...body, name: 'João', phone: '41988887777' })).status).toBe(201);

    const found = await v.get('/api/seller/clients?q=98765');
    expect(found.body.items.map((x: any) => x.id)).toContain(r.body.id);
    const o = await v.post('/api/seller/orders', { idempotencyKey: key(), action: 'CONFIRM', clientId: r.body.id, items: [{ productId: fx.p1, quantity: 1 }] });
    expect(o.status).toBe(201);
    const gen = await v.post(`/api/documents/orders/${o.body.order.id}`, {});
    expect(gen.status).toBe(201);
    const pdf = await v.get(`/api/documents/file/${gen.body.document.id}`);
    expect(pdf.status).toBe(200);
    expect(pdf.raw.subarray(0, 4).toString()).toBe('%PDF');

    // administrador edita o cliente sem precisar de CNPJ
    const a = await loginAdmin(app);
    const ed = await a.put(`/api/admin/clients/${r.body.id}`, { legalName: 'Maria da Silva', cnpj: '', commercialPhone: '41998765432', street: body.address, status: 'ACTIVE', salesRepId: fx.victorRepId });
    expect(ed.status).toBe(200);
    const rep = await a.get('/api/admin/reports/by-client?format=pdf');
    expect(rep.status).toBe(200);
  });
});
