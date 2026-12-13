import { Sparkles, User, Wallet, Wrench } from 'lucide-react';
import type { Language } from '../../../core/i18n';
import { getTranslation } from '../../../core/i18n';
import { formatDate } from '../../../utils/date';
import { formatClock, formatCurrency } from '../../../utils/format';
import type { Room } from '../types/room.types';
import type { RoomCleaningInfo, RoomReservationInfo } from '../services/roomExtras.api';
import { useRoomExtras } from '../services/useRoomExtras';
import './RoomExtrasSections.css';

interface RoomExtrasSectionsProps {
  room: Room;
  language: Language;
}

function InfoTile({ label, value, ltr = false }: { label: string; value: string; ltr?: boolean }) {
  return (
    <div className="room-extras__tile">
      <span>{label}</span>
      <strong dir={ltr ? 'ltr' : undefined}>{value}</strong>
    </div>
  );
}

function CardHeader({ icon, title }: { icon: React.ReactNode; title: string }) {
  return (
    <div className="room-extras__card-header">
      <span className="room-extras__card-icon" aria-hidden="true">{icon}</span>
      <h3>{title}</h3>
    </div>
  );
}

function getPaymentStatusText(
  reservation: RoomReservationInfo | null,
  language: Language,
  t: (key: string) => string,
): string {
  if (!reservation || reservation.paid <= 0) {
    return t('rooms.drawer.noPaymentRecorded');
  }
  if (reservation.remaining <= 0) {
    return t('rooms.drawer.paymentPaidFull');
  }
  return t('rooms.drawer.paymentPartial').replace(
    '{remaining}',
    formatCurrency(reservation.remaining, language),
  );
}

function formatCleaningSummary(
  task: RoomCleaningInfo,
  language: Language,
  t: (key: string) => string,
): string {
  const title = task.notes?.trim() || t('rooms.drawer.cleaningFallback');
  if (task.status === 'done') {
    const finished = task.finishedDate ? new Date(task.finishedDate) : null;
    if (finished && Number.isFinite(finished.getTime())) {
      return t('rooms.drawer.cleaningLatestDone')
        .replace('{title}', title)
        .replace('{time}', formatClock(finished, language));
    }
    return t('rooms.drawer.cleaningLatestDoneNoTime').replace('{title}', title);
  }
  return t('rooms.drawer.cleaningLatestPending')
    .replace('{title}', title)
    .replace('{status}', t(`rooms.drawer.cleaningStatus.${task.status}`));
}

export function RoomExtrasSections({ room, language }: RoomExtrasSectionsProps) {
  const t = (key: string) => getTranslation(language, key);
  const { data, isLoading, isError } = useRoomExtras(room.id);

  if (isLoading) {
    return <p className="room-extras__muted">{t('rooms.drawer.extrasLoading')}</p>;
  }
  if (isError || !data) {
    return <p className="room-extras__muted">{t('rooms.drawer.extrasError')}</p>;
  }

  const { reservation, cleaning, maintenance } = data;
  const dash = '-';
  const roomTypeText = room.type ? t(`rooms.type.${room.type}`) : t('rooms.status.storage');
  const latestCleaning = cleaning[0];
  const olderCleaning = cleaning.slice(1);

  return (
    <>
      <section className="room-extras__card">
        <CardHeader icon={<User />} title={t('rooms.drawer.guestSection')} />
        <div className="room-extras__grid">
          <InfoTile
            label={t('rooms.drawer.guestNameLabel')}
            value={reservation?.guestName ?? t('rooms.drawer.noGuest')}
          />
          <InfoTile
            label={t('rooms.drawer.guestIdNumber')}
            value={reservation?.guestIdNumber ?? dash}
            ltr={Boolean(reservation?.guestIdNumber)}
          />
          <InfoTile
            label={t('rooms.drawer.guestPhone')}
            value={reservation?.guestPhone ?? dash}
            ltr={Boolean(reservation?.guestPhone)}
          />
          <InfoTile
            label={t('rooms.drawer.arrival')}
            value={reservation ? formatDate(reservation.checkIn, language) : dash}
          />
          <InfoTile
            label={t('rooms.drawer.departure')}
            value={reservation ? formatDate(reservation.checkOut, language) : dash}
          />
          <InfoTile label={t('rooms.table.roomType')} value={roomTypeText} />
          <InfoTile label={t('rooms.drawer.newStatus')} value={t(`rooms.status.${room.status}`)} />
          <InfoTile
            label={t('rooms.drawer.paymentStatus')}
            value={getPaymentStatusText(reservation, language, t)}
          />
        </div>
      </section>

      <section className="room-extras__card">
        <CardHeader icon={<Wallet />} title={t('rooms.drawer.paymentsSection')} />
        {reservation && reservation.payments.length > 0 ? (
          <>
            <div className="room-extras__grid room-extras__grid--three">
              <InfoTile label={t('rooms.drawer.totalAmount')} value={formatCurrency(reservation.total, language)} />
              <InfoTile label={t('rooms.drawer.paidAmount')} value={formatCurrency(reservation.paid, language)} />
              <InfoTile label={t('rooms.drawer.remainingAmount')} value={formatCurrency(reservation.remaining, language)} />
            </div>
            <ul className="room-extras__list">
              {reservation.payments.map((payment) => (
                <li key={payment.id}>
                  <div>
                    <strong>{t(`rooms.drawer.paymentMethod.${payment.method}`)}</strong>
                    <span>{formatDate(payment.paidAt, language)}</span>
                  </div>
                  <strong>{formatCurrency(payment.amount, language)}</strong>
                </li>
              ))}
            </ul>
          </>
        ) : (
          <p className="room-extras__muted">{t('rooms.drawer.noPayments')}</p>
        )}
      </section>

      <section className="room-extras__card">
        <CardHeader icon={<Sparkles />} title={t('rooms.drawer.cleaningSection')} />
        {latestCleaning ? (
          <>
            <p className="room-extras__muted">
              {formatCleaningSummary(latestCleaning, language, t)}
            </p>
            {olderCleaning.length > 0 && (
              <ul className="room-extras__list">
                {olderCleaning.map((task) => (
                  <li key={task.id}>
                    <div>
                      <strong>{task.notes?.trim() || t('rooms.drawer.cleaningFallback')}</strong>
                      <span>
                        {task.cleanerName ?? t('rooms.drawer.cleanerUnassigned')} · {formatDate(task.assignedDate, language)}
                      </span>
                    </div>
                    <span className="room-extras__chip">{t(`rooms.drawer.cleaningStatus.${task.status}`)}</span>
                  </li>
                ))}
              </ul>
            )}
          </>
        ) : (
          <p className="room-extras__muted">{t('rooms.drawer.noCleaning')}</p>
        )}
      </section>

      <section className="room-extras__card">
        <CardHeader icon={<Wrench />} title={t('rooms.drawer.maintenanceSection')} />
        {maintenance.length > 0 ? (
          <ul className="room-extras__list">
            {maintenance.map((issue) => (
              <li key={issue.id}>
                <div>
                  <strong>{issue.problem}</strong>
                  <span>
                    {t(`rooms.drawer.priority.${issue.priority}`)} · {formatDate(issue.createdDate, language)}
                  </span>
                </div>
                <span className="room-extras__chip">{t(`rooms.drawer.maintenanceStatus.${issue.status}`)}</span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="room-extras__muted">{t('rooms.drawer.noMaintenance')}</p>
        )}
      </section>
    </>
  );
}