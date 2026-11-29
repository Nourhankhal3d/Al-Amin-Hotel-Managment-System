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

  const activePhysicalStatus: string = (
    room.physicalStatus
      ? room.physicalStatus.toUpperCase()
      : room.status === 'maintenance'
      ? 'MAINTENANCE'
      : room.status === 'out_of_service'
      ? 'OUT_OF_SERVICE'
      : room.status === 'cleaning'
      ? 'DIRTY'
      : room.isInspected
      ? 'INSPECTED'
      : 'CLEAN'
  );

  const statusOptions = [
    {
      key: 'INSPECTED',
      label: language === 'ar' ? 'اعتماد التفتيش (جاهزة)' : 'Pass Inspection (Ready)',
      icon: <CheckCircle2 size={15} />,
      isActive: activePhysicalStatus === 'INSPECTED',
      colorClass: 'room-drawer__status-btn--inspected',
    },
    {
      key: 'CLEAN',
      label: language === 'ar' ? 'نظيفة (بانتظار التفتيش)' : 'Clean (Pending Inspection)',
      icon: <Sparkles size={15} />,
      isActive: activePhysicalStatus === 'CLEAN',
      colorClass: 'room-drawer__status-btn--clean',
    },
    {
      key: 'DIRTY',
      label: language === 'ar' ? 'تحويل للتنظيف (Dirty)' : 'Needs Cleaning (Dirty)',
      icon: <Sparkles size={15} />,
      isActive: activePhysicalStatus === 'DIRTY' || room.status === 'cleaning',
      colorClass: 'room-drawer__status-btn--dirty',
    },
    {
      key: 'MAINTENANCE',
      label: language === 'ar' ? 'قفل صيانة شامل (OOO)' : 'Out of Order (OOO)',
      icon: <Wrench size={15} />,
      isActive: activePhysicalStatus === 'MAINTENANCE' || room.status === 'maintenance',
      colorClass: 'room-drawer__status-btn--maintenance',
    },
    {
      key: 'OUT_OF_SERVICE',
      label: language === 'ar' ? 'إيقاف مؤقت للخدمة (OOS)' : 'Out of Service (OOS)',
      icon: <Ban size={15} />,
      isActive: activePhysicalStatus === 'OUT_OF_SERVICE' || room.status === 'out_of_service',
      colorClass: 'room-drawer__status-btn--oos',
    },
  ];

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
              {room.status === 'available' && room.isInspected && (
                <span className="room-tile__inspected-badge">
                  ✓ {language === 'ar' ? 'معتمدة' : 'Inspected'}
                </span>
              )}
            </div>
            <span className="room-drawer__summary-price">{priceText}</span>
          </div>
          <div className="room-drawer__summary-icon" aria-hidden="true">
            <Bed size={24} />
          </div>
        </div>

        {/* 4 Info Tiles - Genuine Operational Metadata */}
        <div className="room-drawer__info-grid">
          <RoomInfoTile
            label={t('manager.rooms.drawer.info.guest')}
            value={guestText}
          />
          <RoomInfoTile
            label={language === 'ar' ? 'الطابق' : 'Floor'}
            value={language === 'ar' ? `الطابق ${formatNumber(room.floor || 1, language)}` : `Floor ${room.floor || 1}`}
          />
          <RoomInfoTile
            label={language === 'ar' ? 'حالة الإشغال' : 'Occupancy Status'}
            value={
              room.status === 'occupied'
                ? (language === 'ar' ? 'مشغولة بنزيل' : 'Occupied')
                : room.status === 'reserved'
                ? (language === 'ar' ? 'محجوزة (تسكين معلق)' : 'Reserved')
                : (language === 'ar' ? 'شاغرة (غير مشغولة)' : 'Vacant')
            }
          />
          <RoomInfoTile
            label={language === 'ar' ? 'الحالة التشغيلية' : 'Operational Status'}
            value={
              activePhysicalStatus === 'INSPECTED'
                ? (language === 'ar' ? 'معتمدة جاهزة' : 'Inspected (Ready)')
                : activePhysicalStatus === 'CLEAN'
                ? (language === 'ar' ? 'نظيفة (بانتظار التفتيش)' : 'Clean')
                : activePhysicalStatus === 'DIRTY'
                ? (language === 'ar' ? 'متسخة (تحت التنظيف)' : 'Needs Cleaning')
                : activePhysicalStatus === 'MAINTENANCE'
                ? (language === 'ar' ? 'صيانة (OOO)' : 'Out of Order')
                : (language === 'ar' ? 'إيقاف خدمة (OOS)' : 'Out of Service')
            }
          />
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
              <button
                type="button"
                className="room-drawer__save-price-btn"
                onClick={handleSavePrice}
                disabled={saving || Number(priceInput) === room.price}
              >
                {saving
                  ? language === 'ar' ? 'جاري الحفظ...' : 'Saving...'
                  : language === 'ar' ? 'حفظ السعر' : 'Save Price'}
              </button>
            </div>
          </div>

          {/* Status update buttons */}
          <div className="room-drawer__action-box">
            <label className="room-drawer__field-label">
              {language === 'ar' ? 'تغيير حالة الغرفة' : 'Change Room Status'}
            </label>
            {room.status === 'occupied' ? (
              <div className="room-drawer__occupied-note">
                <ShieldAlert size={18} />
                <span>
                  {language === 'ar'
                    ? 'الغرفة مشغولة حالياً بنزيل، لا يمكن تغيير حالتها يدوياً'
                    : 'Room is occupied by an active guest. Status cannot be manually overwritten.'}
                </span>
              </div>
            ) : (
              <>
                {room.status === 'reserved' && (
                  <div className="room-drawer__reserved-note">
                    <ShieldAlert size={18} />
                    <span>
                      {language === 'ar'
                        ? 'الغرفة محجوزة لقادم (تسكين معلق) - يمكنك اعتماد التفتيش أو تحديث النظافة والصيانة قبل تسجيل الوصول'
                        : 'Room is reserved for an incoming guest. You can verify inspection or schedule maintenance before check-in.'}
                    </span>
                  </div>
                )}
                <div className="room-drawer__status-btn-grid">
                  {statusOptions.map((opt) => (
                    <button
                      key={opt.key}
                      type="button"
                      className={`room-drawer__status-btn ${
                        opt.isActive ? `room-drawer__status-btn--active ${opt.colorClass}` : ''
                      }`}
                      onClick={() => handleUpdateStatus(opt.key)}
                      disabled={saving || opt.isActive}
                      title={opt.label}
                    >
                      {opt.icon}
                      <span>{opt.label}</span>
                      {opt.isActive && (
                        <span className="room-drawer__status-check" aria-hidden="true">✓</span>
                      )}
                    </button>
                  ))}
                </div>
              </>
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
