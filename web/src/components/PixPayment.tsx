import { useEffect, useMemo, useState } from 'react';
import QRCode from 'qrcode';
import { toast } from 'sonner';
import { Copy, QrCode, Share2 } from 'lucide-react';
import { formatBRL, isValidPixPayload } from '@della/shared';
import { Button, Modal } from './ui';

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

export function PixPaymentModal({ open, onClose, payload, cents, label }: { open: boolean; onClose: () => void; payload: string | null | undefined; cents: number; label?: string }) {
  if (!payload || !isValidPixPayload(payload)) return null;
  return (
    <Modal
      open={open}
      onClose={onClose}
      size="sm"
      title={
        <span className="inline-flex items-center gap-2">
          <QrCode className="size-5 text-gold-600" /> Pagamento via Pix
        </span>
      }
      footer={
        <Button variant="secondary" className="w-full" onClick={onClose}>
          Fechar
        </Button>
      }
    >
      <PixPaymentPanel payload={payload} cents={cents} label={label} />
    </Modal>
  );
}
