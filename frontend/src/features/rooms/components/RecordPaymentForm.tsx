import { useRef, useState } from 'react';
import { AlertTriangle } from 'lucide-react';
import { Button } from '../../../components/ui/Button';
import { Input } from '../../../components/ui/Input';
import { Select } from '../../../components/ui/Select';
import { useToast } from '../../../components/ui/ToastContext';
import type { Language } from '../../../core/i18n';
import { getTranslation } from '../../../core/i18n';
import { getErrorMessage } from '../../../core/errors/getErrorMessage';
import { formatCurrency } from '../../../utils/format';
import { useRecordPayment } from '../services/useRooms';
import type { PaymentMethod } from '../types/room.types';
import './CurrentStaySection.css';

interface RecordPaymentFormProps {
  reservationId: string;
  remainingAmount: number;
  language: Language;
  disabled?: boolean;
  title?: string;
  onSuccess?: () => void;
  onCancel?: () => void;
}

const PAYMENT_METHODS: PaymentMethod[] = ['cash', 'instapay', 'vodafone_cash'];
const ARABIC_DIGITS = '٠١٢٣٤٥٦٧٨٩';

function toLatinDigits(value: string): string {
  return value.replace(/[٠-٩]/g, (digit) => String(ARABIC_DIGITS.indexOf(digit)));
}

function parseAmount(raw: string): number {
  const cleaned = toLatinDigits(raw).replace(/[,\s]/g, '').replace('٫', '.');
  return cleaned === '' ? Number.NaN : Number(cleaned);
}

/** Shared inline payment form used by CurrentStaySection and the room quick actions. */
export function RecordPaymentForm({
  reservationId,
  remainingAmount,
  language,
  disabled = false,
  title,
  onSuccess,
  onCancel,
}: RecordPaymentFormProps) {
  const t = (key: string) => getTranslation(language, key);
  const toast = useToast();
  const recordPayment = useRecordPayment();

  const [method, setMethod] = useState<PaymentMethod | ''>('');
  const [amount, setAmount] = useState('');
  const [fieldError, setFieldError] = useState<string | null>(null);
  const [serverError, setServerError] = useState<string | null>(null);
  const paymentKey = useRef(crypto.randomUUID());

  const methodOptions = PAYMENT_METHODS.map((value) => ({
    value,
    label: t(`rooms.drawer.paymentMethod.${value}`),
  }));

  function touchPayment() {
    paymentKey.current = crypto.randomUUID();
    setFieldError(null);
    setServerError(null);
  }

  async function submitPayment(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const value = parseAmount(amount);
    if (!method) {
      setFieldError(t('rooms.walkIn.errors.method'));
      return;
    }
    if (!Number.isFinite(value) || value <= 0 || Math.round(value * 100) / 100 !== value) {
      setFieldError(t('rooms.walkIn.errors.amount'));
      return;
    }
    if (Math.round(value * 100) > Math.round(remainingAmount * 100)) {
      setFieldError(
        t('rooms.walkIn.errors.amountHigh').replace('{max}', formatCurrency(remainingAmount, language)),
      );
      return;
    }

    setFieldError(null);
    setServerError(null);
    try {
      await recordPayment.mutateAsync({
        reservationId,
        amount: value,
        method,
        idempotencyKey: paymentKey.current,
      });
      toast.notify(t('rooms.stay.paymentSaved'), 'success');
      setAmount('');
      setMethod('');
      paymentKey.current = crypto.randomUUID();
      onSuccess?.();
    } catch (error) {
      setServerError(getErrorMessage(error, language));
    }
  }

  const busy = disabled || recordPayment.isPending;

  return (
    <form className="current-stay__payment" onSubmit={(event) => { void submitPayment(event); }} noValidate>
      {title && <h4>{title}</h4>}
      {serverError && (
        <div className="current-stay__error" role="alert">
          <AlertTriangle aria-hidden="true" />
          <span>{serverError}</span>
        </div>
      )}
      <div className="current-stay__pair">
        <Select
          label={t('rooms.drawer.paymentMethod.label')}
          value={method}
          placeholder={t('rooms.walkIn.methodPlaceholder')}
          options={methodOptions}
          disabled={busy}
          onChange={(value) => { touchPayment(); setMethod(value as PaymentMethod); }}
        />
        <label className="current-stay__field">
          <span>{t('rooms.walkIn.amount')}</span>
          <Input
            dir="ltr"
            inputMode="decimal"
            value={amount}
            disabled={busy}
            onChange={(event) => { touchPayment(); setAmount(event.target.value); }}
            placeholder="0"
            autoComplete="off"
          />
        </label>
      </div>
      {fieldError && <small className="current-stay__field-error">{fieldError}</small>}
      <div className="current-stay__actions">
        <Button type="submit" variant={onCancel ? 'primary' : 'secondary'} disabled={busy}>
          {t('rooms.stay.savePayment')}
        </Button>
        {onCancel && (
          <Button type="button" variant="secondary" disabled={busy} onClick={onCancel}>
            {t('rooms.drawer.cancel')}
          </Button>
        )}
      </div>
    </form>
  );
}
