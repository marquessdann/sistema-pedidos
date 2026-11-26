import { useEffect, useMemo, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import QRCode from 'qrcode';
import { toast } from 'sonner';
import { ArrowRight, Copy, FileText, Loader2, QrCode, Share2 } from 'lucide-react';
import { formatBRL, isValidPixPayload } from '@della/shared';
import { Button, Modal } from './ui';
import { PdfActions } from './common';
import { api, errorMessage } from '../lib/api';

/** QR Code do Pix (gerado no próprio aparelho: funciona sem internet). */
function PixQr({ code }: { code: string }) {
  const [src, setSrc] = useState('');
  useEffect(() => {
    let alive = true;
    QRCode.toDataURL(code, { errorCorrectionLevel: 'M', margin: 1, width: 560, color: { dark: '#0F2341', light: '#FFFFFF' } })
      .then((url) => alive && setSrc(url))
      .catch(() => alive && setSrc(''));
    return () => {
      alive = false;
    };
  }, [code]);
  return src ? <img src={src} alt="QR Code Pix" className="mx-auto aspect-square w-full max-w-64 rounded-lg" /> : <div className="mx-auto aspect-square w-full max-w-64 animate-pulse rounded-lg bg-slate-100" />;
}

/** "Pague agora via Pix": o QR Code da Della (sem valor — o cliente digita o valor do pedido) + Pix copia e cola. */
export function PixPaymentPanel({ payload, cents, label }: { payload: string; cents: number; label?: string }) {
  const code = useMemo(() => payload.trim(), [payload]);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(code);
      toast.success('Código Pix copiado. Cole no app do banco ou envie ao cliente.');
    } catch {
      toast.error('Não foi possível copiar. Segure o código abaixo para copiar.');
    }
  };
  const share = async () => {
    const text = `Pix para pagamento${label ? ` do ${label}` : ''} – ${formatBRL(cents)}\nDella Comércio e Distribuidora\n\nPix copia e cola:\n${code}`;
    try {
      if (navigator.share) await navigator.share({ text });
      else window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, '_blank', 'noopener');
    } catch {
      /* cancelado */
    }
  };
  return (
    <div className="space-y-4 text-center">
      <div>
        <p className="text-xs font-semibold uppercase tracking-[0.18em] text-gold-600">Pague agora via Pix</p>
        <p className="mt-1 text-xs text-muted">Valor a pagar</p>
        <p className="text-3xl font-semibold tabular text-navy-900">{formatBRL(cents)}</p>
        {label && <p className="text-sm text-muted">{label}</p>}
      </div>
      <div className="rounded-xl border border-line bg-white p-3 shadow-sm">
        <PixQr code={code} />
        <p className="mt-2 text-sm font-semibold text-navy-900">DELLA COMÉRCIO E DISTRIBUIDORA</p>
        <p className="text-xs text-muted">O cliente lê o QR Code no app do banco e digita o valor de <strong className="text-navy-900">{formatBRL(cents)}</strong>.</p>
      </div>
      <div className="grid gap-2 sm:grid-cols-2">
        <Button icon={<Copy className="size-4" />} onClick={() => void copy()}>
          Copiar Pix copia e cola
        </Button>
        <Button variant="secondary" icon={<Share2 className="size-4" />} onClick={() => void share()}>
          Enviar ao cliente
        </Button>
      </div>
      <p className="break-all rounded-lg bg-slate-50 p-2 text-left font-mono text-[10px] leading-snug text-slate-500 select-all">{code}</p>
    </div>
  );
}

/** Depois do Pix: gera o PDF do pedido (se ainda não existe) e mostra as opções de envio pelo WhatsApp. */
function OrderStatement({ id, number, clientPhone }: { id: string; number?: string | null; clientPhone?: string | null }) {
  const qc = useQueryClient();
  const [state, setState] = useState<'loading' | 'ready' | 'error'>('loading');
  const run = async () => {
    setState('loading');
    try {
      const docs = await api<{ documents: unknown[] }>(`/documents/orders/${id}`);
      if (!docs.documents.length) await api(`/documents/orders/${id}`, { method: 'POST', body: {} });
      await qc.invalidateQueries({ queryKey: ['docs', 'orders', id] });
      setState('ready');
    } catch (e) {
      toast.error(errorMessage(e));
      setState('error');
    }
  };
  useEffect(() => {
    void run();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);
  if (state === 'loading')
    return (
      <div className="flex flex-col items-center gap-3 py-10 text-sm text-muted">
        <Loader2 className="size-6 animate-spin text-navy-700" /> Gerando o extrato do pedido em PDF…
      </div>
    );
  if (state === 'error')
    return (
      <div className="space-y-3 py-6 text-center text-sm text-muted">
        <p>Não foi possível gerar o PDF agora.</p>
        <Button onClick={() => void run()}>Tentar novamente</Button>
      </div>
    );
  return (
    <div className="space-y-3">
      <p className="text-center text-sm text-muted">Extrato do pedido {number} pronto. Envie ao cliente pelo WhatsApp:</p>
      <PdfActions kind="orders" id={id} number={number} clientPhone={clientPhone} />
    </div>
  );
}

export interface PixNextOrder {
  id: string;
  number?: string | null;
  clientPhone?: string | null;
}

/**
 * Janela do "Pague agora via Pix". Com `order`, tem o botão "Próximo": depois que o cliente leu o QR,
 * gera o extrato do pedido em PDF para enviar pelo WhatsApp.
 */
export function PixPaymentModal({ open, onClose, payload, cents, label, order }: { open: boolean; onClose: () => void; payload: string | null | undefined; cents: number; label?: string; order?: PixNextOrder }) {
  const [step, setStep] = useState<'pix' | 'pdf'>('pix');
  useEffect(() => {
    if (open) setStep('pix');
  }, [open]);
  if (!payload || !isValidPixPayload(payload)) return null;
  return (
    <Modal
      open={open}
      onClose={onClose}
      size="sm"
      title={
        step === 'pix' ? (
          <span className="inline-flex items-center gap-2">
            <QrCode className="size-5 text-gold-600" /> Pagamento via Pix
          </span>
        ) : (
          <span className="inline-flex items-center gap-2">
            <FileText className="size-5 text-gold-600" /> Extrato do pedido
          </span>
        )
      }
      footer={
        step === 'pix' && order ? (
          <div className="grid w-full grid-cols-2 gap-2">
            <Button variant="secondary" onClick={onClose}>
              Fechar
            </Button>
            <Button icon={<ArrowRight className="size-4" />} onClick={() => setStep('pdf')}>
              Próximo
            </Button>
          </div>
        ) : (
          <Button variant="secondary" className="w-full" onClick={onClose}>
            {step === 'pdf' ? 'Concluir' : 'Fechar'}
          </Button>
        )
      }
    >
      {step === 'pix' || !order ? <PixPaymentPanel payload={payload} cents={cents} label={label} /> : <OrderStatement id={order.id} number={order.number} clientPhone={order.clientPhone} />}
    </Modal>
  );
}
