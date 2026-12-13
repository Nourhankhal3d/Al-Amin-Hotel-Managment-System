import { useRef, useState } from 'react';
import { AlertTriangle, LogOut } from 'lucide-react';
import { Button } from '../../../components/ui/Button';
import { useToast } from '../../../components/ui/ToastContext';
import type { Language } from '../../../core/i18n';
import { getTranslation } from '../../../core/i18n';
import { getErrorMessage } from '../../../core/errors/getErrorMessage';
import { formatDate } from '../../../utils/date';
import { formatCurrency } from '../../../utils/format';
import { useCheckOut, useCurrentStay } from '../services/useRooms';
import type { Room } from '../types/room.types';
import { RecordPaymentForm } from './RecordPaymentForm';
import './CurrentStaySection.css';

interface CurrentStaySectionProps {
  room: Room;
  language: Language;
  onCheckedOut: () => void;
}

export function CurrentStaySection({ room, language, onCheckedOut }: CurrentStaySectionProps) {
  const t = (key: string) => getTranslation(language, key);
  const toast = useToast();
  const stayQuery = useCurrentStay(room.id, true);
  const checkOut = useCheckOut();

  const [serverError, setServerError] = useState<string | null>(null);
  const [confirming, setConfirming] = useState(false);
  const checkOutKey = useRef(crypto.randomUUID());

  const stay = stayQuery.data;
  if (stayQuery.isPending) return <p className="current-stay__note">{t('rooms.stay.loading')}</p>;
  if (stayQuery.isError) return <p className="current-stay__note">{getErrorMessage(stayQuery.error, language)}</p>;
  if (!stay) return <p className="current-stay__note">{t('rooms.stay.none')}</p>;

  const remaining = stay.remainingAmount;

  async function submitCheckOut() {
    setServerError(null);
    try {
      await checkOut.mutateAsync({ reservationId: stay!.reservationId, idempotencyKey: checkOutKey.current });
      toast.notify(t('rooms.stay.checkedOut'), 'success');
      onCheckedOut();
    } catch (error) {
      setConfirming(false);
      checkOutKey.current = crypto.randomUUID();
      setServerError(getErrorMessage(error, language));
    }
  }

  const busy = checkOut.isPending;

  return (
    <section className="current-stay">
      <h3>{t('rooms.stay.title')}</h3>

      {serverError && (
        <div className="current-stay__error" role="alert">
          <AlertTriangle aria-hidden="true" />
          <span>{serverError}</span>
        </div>
      )}

      <div className="current-stay__summary">
        {room.guestName && (
          <div><span>{t('rooms.stay.guest')}</span><strong>{room.guestName}</strong></div>
        )}
        <div><span>{t('rooms.walkIn.checkIn')}</span><strong>{formatDate(stay.checkIn, language)}</strong></div>
        <div><span>{t('rooms.walkIn.checkOut')}</span><strong>{formatDate(stay.checkOut, language)}</strong></div>
        <div><span>{t('rooms.stay.total')}</span><strong>{formatCurrency(stay.totalAmount, language)}</strong></div>
        <div><span>{t('rooms.stay.paid')}</span><strong>{formatCurrency(stay.paidAmount, language)}</strong></div>
        <div className="current-stay__remaining">
          <span>{t('rooms.stay.remaining')}</span><strong>{formatCurrency(remaining, language)}</strong>
        </div>
      </div>

      {remaining > 0 && (
        <RecordPaymentForm
          reservationId={stay.reservationId}
          remainingAmount={remaining}
          language={language}
          disabled={busy}
          title={t('rooms.stay.recordPayment')}
        />
      )}

      {remaining > 0 ? (
        <p className="current-stay__note">{t('rooms.stay.balanceBlocked')}</p>
      ) : confirming ? (
        <div className="current-stay__confirm" role="alertdialog" aria-label={t('rooms.stay.confirmTitle')}>
          <strong>{t('rooms.stay.confirmTitle')}</strong>
          <p>{t('rooms.stay.confirmMessage')}</p>
          <div>
            <Button type="button" disabled={busy} onClick={() => { void submitCheckOut(); }}>
              {t('rooms.stay.confirmYes')}
            </Button>
            <Button type="button" variant="secondary" disabled={busy} onClick={() => setConfirming(false)}>
              {t('rooms.drawer.cancel')}
            </Button>
          </div>
        </div>
      ) : (
        <Button type="button" variant="gold" disabled={busy} onClick={() => setConfirming(true)}>
          <LogOut aria-hidden="true" />
          {t('rooms.stay.checkOut')}
        </Button>
      )}
    </section>
  );
}