import { useState, useEffect } from 'react';
import { Bed, ShieldAlert, Sparkles, Wrench, Ban, CheckCircle2 } from 'lucide-react';
import { Drawer } from '../../../components/ui/Drawer';
import { Button } from '../../../components/ui/Button';
import { Timeline, type TimelineItem } from '../../../components/common/Timeline';
import { RoomInfoTile } from './RoomInfoTile';
import { useLanguage } from '../../../core/i18n/useLanguage';
import { formatNumber } from '../../../utils/format';
import { useToast } from '../../../components/ui/ToastContext';
import { exportRoomLogCsv } from '../utils/roomsExport';
import { updateRoom } from '../services/manager-rooms.api';
import type { ManagerRoom } from '../types/manager-rooms.types';
import './RoomReviewDrawer.css';

export interface RoomReviewDrawerProps {
  room: ManagerRoom | null;
  open: boolean;
  onClose: () => void;
  onUpdated?: () => void;
}

export function RoomReviewDrawer({ room, open, onClose, onUpdated }: RoomReviewDrawerProps) {
  const { language, t } = useLanguage();
  const { showToast } = useToast();

  const [priceInput, setPriceInput] = useState<string>(room ? String(room.price) : '');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (room) {
      setPriceInput(String(room.price));
    }
  }, [room?.id, room?.price]);

  if (!room) return null;

  const isVip = room.type === 'vip';
  const typeLabel = isVip
    ? t('manager.rooms.tile.vip')
    : t('manager.rooms.tile.standard');

  const statusKey = `manager.rooms.tile.status.${room.status}`;
  const statusLabel = t(statusKey);

  const guestText =
    room.guestName ||
    (room.status === 'occupied'
      ? t('manager.rooms.tile.currentGuest')
      : t('manager.rooms.tile.noGuest'));

  const priceText = `${formatNumber(room.price, language)} ${t('manager.rooms.tile.egp')}`;

  const drawerTitle = t('manager.rooms.drawer.title').replace(
    '{number}',
    formatNumber(Number(room.number), language)
  );

  const handleDownloadLog = () => {
    const success = exportRoomLogCsv(room, language);
    if (success) {
      const toastMsg = t('manager.rooms.drawer.logReportDownloaded').replace(
        '{number}',
        formatNumber(Number(room.number), language)
      );
      showToast(toastMsg, 'success');
    } else {
      showToast(t('manager.rooms.exportError'), 'error');
    }
  };

  const handleSavePrice = async () => {
    const num = Number(priceInput);
    if (isNaN(num) || num < 0) {
      showToast(language === 'ar' ? 'يرجى إدخال سعر صحيح' : 'Please enter a valid price', 'error');
      return;
    }
    setSaving(true);
    try {
      await updateRoom(room.id, { price_per_night: num });
      showToast(
        language === 'ar' ? 'تم تحديث سعر الغرفة بنجاح' : 'Room price updated successfully',
        'success'
      );
      onUpdated?.();
    } catch (err: unknown) {
      const msg = err && typeof err === 'object' && 'message' in err ? String(err.message) : '';
      showToast(msg || (language === 'ar' ? 'فشل تحديث السعر' : 'Failed to update price'), 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleUpdateStatus = async (status: string) => {
    setSaving(true);
    try {
      await updateRoom(room.id, { physical_status: status });
      showToast(
        language === 'ar' ? 'تم تحديث حالة الغرفة بنجاح' : 'Room status updated successfully',
        'success'
      );
      onUpdated?.();
    } catch (err: unknown) {
      const msg = err && typeof err === 'object' && 'message' in err ? String(err.message) : '';
      showToast(msg || (language === 'ar' ? 'فشل تحديث حالة الغرفة' : 'Failed to update room status'), 'error');
    } finally {
      setSaving(false);
    }
  };

  const timelineItems: TimelineItem[] = (room.log ?? []).map((item) => ({
    id: item.id,
    title: item.action,
    description: item.details,
    time: item.time,
  }));

  const drawerFooter = (
    <div className="room-drawer__footer">
      <Button
        variant="primary"
        className="room-drawer__btn-report"
        type="button"
        onClick={handleDownloadLog}
      >
        {t('manager.rooms.drawer.viewReport')}
      </Button>
      <Button
        variant="secondary"
        className="room-drawer__btn-close"
        type="button"
        onClick={onClose}
      >
        {t('manager.rooms.drawer.close')}
      </Button>
    </div>
  );

  return (
    <Drawer
      open={open}
      onClose={onClose}
      eyebrow={t('manager.rooms.drawer.eyebrow')}
      title={drawerTitle}
      closeLabel={t('manager.rooms.drawer.closeLabel')}
      footer={drawerFooter}
    >
      <div className="room-drawer__content">
        {/* Summary Card */}
        <div className="room-drawer__summary-card">
          <div className="room-drawer__summary-info">
            <div className="room-drawer__summary-top">
              <span className="room-drawer__summary-type">{typeLabel}</span>
              <span
                className={`room-tile__status-badge room-tile__status-badge--${room.status}`}
              >
                {statusLabel}
              </span>
            </div>
            <span className="room-drawer__summary-price">{priceText}</span>
          </div>
          <div className="room-drawer__summary-icon" aria-hidden="true">
            <Bed size={24} />
          </div>
        </div>

        {/* 4 Info Tiles */}
        <div className="room-drawer__info-grid">
          <RoomInfoTile label={t('manager.rooms.drawer.info.guest')} value={guestText} />
          <RoomInfoTile label={t('manager.rooms.drawer.info.type')} value={typeLabel} />
          <RoomInfoTile label={t('manager.rooms.drawer.info.status')} value={statusLabel} />
          <RoomInfoTile label={t('manager.rooms.drawer.info.price')} value={priceText} />
        </div>

        {/* Room Management Actions Section */}
        <div className="room-drawer__actions-section">
          <h3 className="room-drawer__log-title">
            {language === 'ar' ? 'إجراءات إدارة الغرفة' : 'Room Management Actions'}
          </h3>

          {/* Price update */}
          <div className="room-drawer__action-box">
            <label className="room-drawer__field-label">
              {language === 'ar' ? 'تعديل سعر الليلة (ج.م)' : 'Price per night override (EGP)'}
            </label>
            <div className="room-drawer__price-input-row">
              <input
                type="number"
                className="room-drawer__input"
                value={priceInput}
                onChange={(e) => setPriceInput(e.target.value)}
                disabled={saving}
                min={0}
              />
              <Button
                variant="primary"
                onClick={handleSavePrice}
                disabled={saving || Number(priceInput) === room.price}
              >
                {saving
                  ? language === 'ar' ? 'جاري الحفظ...' : 'Saving...'
                  : language === 'ar' ? 'حفظ السعر' : 'Save Price'}
              </Button>
            </div>
          </div>

          {/* Status update buttons */}
          <div className="room-drawer__action-box">
            <label className="room-drawer__field-label">
              {language === 'ar' ? 'تغيير حالة الغرفة' : 'Change Room Status'}
            </label>
            {room.status === 'occupied' ? (
              <div className="room-drawer__occupied-note">
                <ShieldAlert size={16} />
                <span>
                  {language === 'ar'
                    ? 'الغرفة مشغولة حالياً بنزيل، لا يمكن تغيير حالتها يدوياً'
                    : 'Room is occupied by an active guest. Status cannot be manually overwritten.'}
                </span>
              </div>
            ) : (
              <div className="room-drawer__status-btn-grid">
                <Button
                  variant={room.status === 'available' ? 'primary' : 'glass'}
                  className="room-drawer__status-btn"
                  onClick={() => handleUpdateStatus('AVAILABLE')}
                  disabled={saving || room.status === 'available'}
                >
                  <CheckCircle2 size={14} />
                  <span>{language === 'ar' ? 'جاهزة ومتاحة' : 'Available'}</span>
                </Button>
                <Button
                  variant={room.status === 'cleaning' ? 'primary' : 'glass'}
                  className="room-drawer__status-btn"
                  onClick={() => handleUpdateStatus('CLEANING')}
                  disabled={saving || room.status === 'cleaning'}
                >
                  <Sparkles size={14} />
                  <span>{language === 'ar' ? 'تحويل للتنظيف' : 'Set to Clean'}</span>
                </Button>
                <Button
                  variant={room.status === 'maintenance' ? 'primary' : 'glass'}
                  className="room-drawer__status-btn"
                  onClick={() => handleUpdateStatus('MAINTENANCE')}
                  disabled={saving || room.status === 'maintenance'}
                >
                  <Wrench size={14} />
                  <span>{language === 'ar' ? 'قفل للصيانة' : 'Maintenance Lock'}</span>
                </Button>
                <Button
                  variant={room.status === 'out_of_service' ? 'primary' : 'glass'}
                  className="room-drawer__status-btn"
                  onClick={() => handleUpdateStatus('OUT_OF_SERVICE')}
                  disabled={saving || room.status === 'out_of_service'}
                >
                  <Ban size={14} />
                  <span>{language === 'ar' ? 'خارج الخدمة' : 'Out of Service'}</span>
                </Button>
              </div>
            )}
          </div>
        </div>

        {/* Operations Log */}
        <div className="room-drawer__log-section">
          <h3 className="room-drawer__log-title">
            {t('manager.rooms.drawer.operationsLog')}
          </h3>
          {timelineItems.length > 0 ? (
            <Timeline items={timelineItems} markerTone="gold" />
          ) : (
            <p className="room-drawer__empty-log">
              {t('manager.rooms.drawer.emptyLog')}
            </p>
          )}
        </div>
      </div>
    </Drawer>
  );
}
