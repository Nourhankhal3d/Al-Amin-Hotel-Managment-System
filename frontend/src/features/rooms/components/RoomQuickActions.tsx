import { useState } from 'react';
import { AlertTriangle, Sparkles, Wallet, Wrench } from 'lucide-react';
import { Button } from '../../../components/ui/Button';
import { Input } from '../../../components/ui/Input';
import { Select } from '../../../components/ui/Select';
import { useToast } from '../../../components/ui/ToastContext';
import type { Language } from '../../../core/i18n';
import { getTranslation } from '../../../core/i18n';
import { getErrorMessage } from '../../../core/errors/getErrorMessage';
import type { ExtraPriority } from '../services/roomExtras.api';
import { useRoomExtras } from '../services/useRoomExtras';
import { useCreateRoomCleaningTask, useCreateRoomMaintenanceIssue } from '../services/useRooms';
import { OUT_OF_SERVICE_STATUSES, type Room } from '../types/room.types';
import { RecordPaymentForm } from './RecordPaymentForm';
import './RoomQuickActions.css';

interface RoomQuickActionsProps {
  room: Room;
  language: Language;
}

type ActionKind = 'cleaning' | 'maintenance' | 'payment';

const PRIORITIES: ExtraPriority[] = ['low', 'medium', 'high', 'urgent'];

export function RoomQuickActions({ room, language }: RoomQuickActionsProps) {
  const t = (key: string) => getTranslation(language, key);
  const toast = useToast();
  const extrasQuery = useRoomExtras(room.id);
  const createCleaning = useCreateRoomCleaningTask();
  const createMaintenance = useCreateRoomMaintenanceIssue();

  const [activeAction, setActiveAction] = useState<ActionKind | null>(null);
  const [cleaningPriority, setCleaningPriority] = useState<ExtraPriority>('medium');
  const [maintenancePriority, setMaintenancePriority] = useState<ExtraPriority>('medium');
  const [problem, setProblem] = useState('');
  const [problemError, setProblemError] = useState<string | null>(null);
  const [serverError, setServerError] = useState<string | null>(null);

  const outOfService = OUT_OF_SERVICE_STATUSES.includes(room.status);
  const cleaningDisabled = room.status === 'occupied' || outOfService;
  const maintenanceDisabled = outOfService;
  const activeReservation = extrasQuery.data?.reservation ?? null;
  const paymentDisabled = !activeReservation || activeReservation.remaining <= 0;

  const priorityOptions = PRIORITIES.map((value) => ({
    value,
    label: t(`rooms.drawer.priority.${value}`),
  }));

  function toggleAction(kind: ActionKind) {
    setServerError(null);
    setProblemError(null);
    setActiveAction((current) => (current === kind ? null : kind));
  }

  async function submitCleaning(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setServerError(null);
    try {
      await createCleaning.mutateAsync({ roomId: room.id, priority: cleaningPriority });
      toast.notify(t('rooms.drawer.quickActions.cleaningCreated'), 'success');
      setCleaningPriority('medium');
      setActiveAction(null);
    } catch (error) {
      setServerError(getErrorMessage(error, language));
    }
  }

  async function submitMaintenance(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const trimmed = problem.trim();
    if (!trimmed) {
      setProblemError(t('rooms.drawer.quickActions.problemRequired'));
      return;
    }
    setProblemError(null);
    setServerError(null);
    try {
      await createMaintenance.mutateAsync({
        roomId: room.id,
        problem: trimmed,
        priority: maintenancePriority,
      });
      toast.notify(t('rooms.drawer.quickActions.maintenanceCreated'), 'success');
      setProblem('');
      setMaintenancePriority('medium');
      setActiveAction(null);
    } catch (error) {
      setServerError(getErrorMessage(error, language));
    }
  }

  return (
    <section className="room-quick-actions" aria-label={t('rooms.table.actions')}>
      <div className="room-quick-actions__bar">
        <button
          type="button"
          className={`room-quick-actions__tile${activeAction === 'cleaning' ? ' room-quick-actions__tile--active' : ''}`}
          disabled={cleaningDisabled}
          aria-expanded={activeAction === 'cleaning'}
          onClick={() => toggleAction('cleaning')}
        >
          <Sparkles aria-hidden="true" />
          <span>{t('rooms.drawer.quickActions.cleaning')}</span>
        </button>

        <button
          type="button"
          className={`room-quick-actions__tile${activeAction === 'maintenance' ? ' room-quick-actions__tile--active' : ''}`}
          disabled={maintenanceDisabled}
          aria-expanded={activeAction === 'maintenance'}
          onClick={() => toggleAction('maintenance')}
        >
          <Wrench aria-hidden="true" />
          <span>{t('rooms.drawer.quickActions.maintenance')}</span>
        </button>

        <button
          type="button"
          className={`room-quick-actions__tile${activeAction === 'payment' ? ' room-quick-actions__tile--active' : ''}`}
          disabled={paymentDisabled}
          aria-expanded={activeAction === 'payment'}
          onClick={() => toggleAction('payment')}
        >
          <Wallet aria-hidden="true" />
          <span>{t('rooms.drawer.quickActions.payment')}</span>
        </button>
      </div>

      {activeAction === 'cleaning' && !cleaningDisabled && (
        <form className="room-quick-actions__form" onSubmit={(event) => { void submitCleaning(event); }} noValidate>
          <h4>{t('rooms.drawer.quickActions.cleaning')}</h4>
          {serverError && (
            <div className="room-quick-actions__error" role="alert">
              <AlertTriangle aria-hidden="true" />
              <span>{serverError}</span>
            </div>
          )}
          <Select
            label={t('rooms.drawer.quickActions.priority')}
            value={cleaningPriority}
            options={priorityOptions}
            disabled={createCleaning.isPending}
            onChange={(value) => setCleaningPriority(value as ExtraPriority)}
          />
          <div className="room-quick-actions__buttons">
            <Button type="submit" disabled={createCleaning.isPending}>
              {t('rooms.drawer.quickActions.submitCleaning')}
            </Button>
            <Button type="button" variant="secondary" disabled={createCleaning.isPending} onClick={() => setActiveAction(null)}>
              {t('rooms.drawer.cancel')}
            </Button>
          </div>
        </form>
      )}

      {activeAction === 'maintenance' && !maintenanceDisabled && (
        <form className="room-quick-actions__form" onSubmit={(event) => { void submitMaintenance(event); }} noValidate>
          <h4>{t('rooms.drawer.quickActions.maintenance')}</h4>
          {serverError && (
            <div className="room-quick-actions__error" role="alert">
              <AlertTriangle aria-hidden="true" />
              <span>{serverError}</span>
            </div>
          )}
          <label className="room-quick-actions__field">
            <span>{t('rooms.drawer.quickActions.problem')}</span>
            <Input
              value={problem}
              maxLength={300}
              disabled={createMaintenance.isPending}
              placeholder={t('rooms.drawer.quickActions.problemPlaceholder')}
              aria-invalid={Boolean(problemError)}
              onChange={(event) => {
                setProblem(event.target.value);
                setProblemError(null);
                setServerError(null);
              }}
            />
            {problemError && <small>{problemError}</small>}
          </label>
          <Select
            label={t('rooms.drawer.quickActions.priority')}
            value={maintenancePriority}
            options={priorityOptions}
            disabled={createMaintenance.isPending}
            onChange={(value) => setMaintenancePriority(value as ExtraPriority)}
          />
          <div className="room-quick-actions__buttons">
            <Button type="submit" disabled={createMaintenance.isPending}>
              {t('rooms.drawer.quickActions.submitMaintenance')}
            </Button>
            <Button type="button" variant="secondary" disabled={createMaintenance.isPending} onClick={() => setActiveAction(null)}>
              {t('rooms.drawer.cancel')}
            </Button>
          </div>
        </form>
      )}

      {activeAction === 'payment' && activeReservation && activeReservation.remaining > 0 && (
        <div className="room-quick-actions__form">
          <RecordPaymentForm
            reservationId={activeReservation.id}
            remainingAmount={activeReservation.remaining}
            language={language}
            title={t('rooms.drawer.quickActions.payment')}
            onSuccess={() => setActiveAction(null)}
            onCancel={() => setActiveAction(null)}
          />
        </div>
      )}
    </section>
  );
}
