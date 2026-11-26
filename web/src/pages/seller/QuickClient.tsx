import { lazy, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { FileText, Save } from 'lucide-react';
import { formatCnpj, formatPhone, isValidCnpj, normalizeCnpj } from '@della/shared';
import { ApiError, api, errorMessage, fieldErrors } from '../../lib/api';
import { queueQuickClient, workingOffline } from '../../lib/offline';
import { useAuth } from '../../lib/auth';
import { Button, Card, Field, Input, MaskedInput, PageHeader, Textarea } from '../../components/ui';

const ClientForm = lazy(() => import('../admin/ClientForm'));

/**
 * Novo cliente na área do vendedor. Quem tem o "cadastro rápido" (ex.: Vinicius, porta a porta)
 * preenche só nome, telefone e endereço e já pode vender; os demais usam o cadastro completo com CNPJ.
 */
export default function SellerNewClient() {
  const { me } = useAuth();
  const [full, setFull] = useState(false);
  if (!me?.rep?.canQuickRegisterClients || full) return <ClientForm seller />;
  return <QuickClientForm onFull={() => setFull(true)} />;
}

function QuickClientForm({ onFull }: { onFull: () => void }) {
  const nav = useNavigate();
  const qc = useQueryClient();
  const [f, setF] = useState({ name: '', cnpj: '', phone: '', address: '' });
  const [errors, setErrors] = useState<Record<string, string>>({});

  const save = useMutation({
    mutationFn: async () => {
      const e: Record<string, string> = {};
      if (!f.name.trim()) e.name = 'Informe o nome.';
      if (f.cnpj.trim() && !isValidCnpj(f.cnpj)) e.cnpj = 'CNPJ inválido. Confira os dígitos (ou deixe em branco).';
      const digits = f.phone.replace(/\D/g, '');
      if (digits.length < 10 || digits.length > 11) e.phone = 'Telefone com DDD.';
      if (!f.address.trim()) e.address = 'Informe o endereço.';
      if (Object.keys(e).length) {
        setErrors(e);
        throw new Error('Confira os campos destacados.');
      }
      const body = { name: f.name.trim(), cnpj: f.cnpj.trim() ? normalizeCnpj(f.cnpj) : null, phone: digits, address: f.address.trim() };
      if (workingOffline()) return queueQuickClient(body);
      return api<{ id: string }>('/seller/clients/quick', { body }).catch((err) =>
        err instanceof ApiError && err.status === 0 ? queueQuickClient(body) : Promise.reject(err),
      );
    },
    onSuccess: (c: { id: string; offline?: boolean }) => {
      void qc.invalidateQueries();
      toast.success(c.offline ? 'Cliente guardado no celular. Já pode fazer o pedido.' : 'Cliente cadastrado. Já pode fazer o pedido.');
      try {
        sessionStorage.setItem('della:selected-client', JSON.stringify(c.id));
      } catch {
        /* ignore */
      }
      nav('/vendedor', { replace: true });
    },
    onError: (e) => {
      if (e instanceof ApiError) setErrors(fieldErrors(e));
      toast.error(errorMessage(e));
    },
  });

  return (
    <>
      <PageHeader back="/vendedor" title="Cadastrar cliente" subtitle="Só o básico para vender agora. O cliente já fica liberado para pedido." />
      <Card className="mx-auto max-w-xl">
        <div className="space-y-4">
          <Field label="Nome" required error={errors.name}>
            <Input value={f.name} autoFocus autoComplete="off" onChange={(e) => setF({ ...f, name: e.target.value })} invalid={!!errors.name} placeholder="Nome da pessoa ou da loja" />
          </Field>
          <Field label="CNPJ" error={errors.cnpj} hint="Opcional. Deixe em branco se não tiver.">
            <MaskedInput value={f.cnpj} mask={formatCnpj} inputMode="text" onChange={(v) => setF({ ...f, cnpj: v })} invalid={!!errors.cnpj} placeholder="00.000.000/0000-00" />
          </Field>
          <Field label="Endereço" required error={errors.address}>
            <Textarea value={f.address} rows={3} onChange={(e) => setF({ ...f, address: e.target.value })} placeholder="Rua, número, bairro, cidade" />
          </Field>
          <Field label="Contato (telefone)" required error={errors.phone}>
            <MaskedInput value={f.phone} mask={formatPhone} inputMode="tel" onChange={(v) => setF({ ...f, phone: v })} invalid={!!errors.phone} placeholder="(41) 99999-9999" />
          </Field>
          <Button className="w-full" icon={<Save className="size-4" />} loading={save.isPending} onClick={() => save.mutate()}>
            Salvar e vender
          </Button>
          <button type="button" onClick={onFull} className="flex w-full items-center justify-center gap-2 text-sm text-muted underline-offset-2 hover:text-navy-900 hover:underline">
            <FileText className="size-4" /> Prefiro o cadastro completo
          </button>
        </div>
      </Card>
    </>
  );
}
