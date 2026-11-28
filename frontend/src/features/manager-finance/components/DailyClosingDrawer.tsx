import { useState } from 'react';
import { AlertCircle, CheckCircle2, Clock, DollarSign, Lock, Unlock } from 'lucide-react';
import { Drawer } from '../../../components/ui/Drawer';
import { Button } from '../../../components/ui/Button';
import { Badge } from '../../../components/ui/Badge';
import { InfoTile } from '../../../components/ui/InfoTile';
import { useToast } from '../../../components/ui/ToastContext';
import { useLanguage } from '../../../core/i18n/useLanguage';
import { formatNumber } from '../../../utils/format';
import { formatDate } from '../../../utils/date';
import { useDailyClosingActions } from '../hooks/useDailyClosingActions';
import type { DailyClosingCurrentDto } from '../types/manager-finance.dto';
import './DailyClosingDrawer.css';

export interface DailyClosingDrawerProps {
  dailyClosing: DailyClosingCurrentDto | null | undefined;
  open: boolean;
  onClose: () => void;
  onClosedSuccessfully?: () => void;
}

export function DailyClosingDrawer({
  dailyClosing,
  open,
  onClose,
  onClosedSuccessfully,
}: DailyClosingDrawerProps) {
  const { language } = useLanguage();
  const { showToast } = useToast();
  const { closeDay, openDay } = useDailyClosingActions();
  const [notes, setNotes] = useState('');

  const isOpen = dailyClosing?.status === 'OPEN';
  const blockers = dailyClosing?.blockers;
  const canClose = dailyClosing?.can_close !== false && !blockers?.pending_approvals && !blockers?.unreviewed_reports && !blockers?.active_shifts;

  const handleCloseDay = async () => {
    try {
      await closeDay.mutateAsync(notes.trim() || undefined);
      showToast(
        language === 'ar' ? 'تم إغلاق اليوم المالي بنجاح' : 'Business day closed successfully',
        'success',
      );
      setNotes('');
      onClose();
      onClosedSuccessfully?.();
    } catch {
      showToast(
        language === 'ar' ? 'تعذر إغلاق اليوم المالي' : 'Failed to close business day',
        'error',
      );
    }
  };

  const handleOpenDay = async () => {
    try {
      await openDay.mutateAsync(notes.trim() || undefined);
      showToast(
        language === 'ar' ? 'تم فتح يوم مالي جديد بنجاح' : 'New business day opened successfully',
        'success',
      );
      setNotes('');
      onClose();
      onClosedSuccessfully?.();
    } catch {
      showToast(
        language === 'ar' ? 'تعذر فتح يوم مالي جديد' : 'Failed to open new business day',
        'error',
      );
    }
  };

  return (
    <Drawer
      open={open}
      title={language === 'ar' ? 'إدارة اليوم المالي والإغلاق' : 'Daily Business Day Closing'}
      eyebrow={language === 'ar' ? 'الرقابة المالية' : 'Financial Control'}
      closeLabel={language === 'ar' ? 'إغلاق' : 'Close'}
      onClose={onClose}
      className="daily-closing-drawer"
      footer={
        <div className="daily-closing-drawer__footer">
          <Button variant="secondary" onClick={onClose} disabled={closeDay.isPending || openDay.isPending}>
            {language === 'ar' ? 'إلغاء' : 'Cancel'}
          </Button>
          {isOpen ? (
            <Button
              variant="gold"
              onClick={handleCloseDay}
              disabled={!canClose || closeDay.isPending}
            >
              <Lock size={16} aria-hidden="true" style={{ marginInlineEnd: 6 }} />
              {closeDay.isPending
                ? (language === 'ar' ? 'جاري الإغلاق...' : 'Closing...')
                : (language === 'ar' ? 'تأكيد إغلاق اليوم المالي' : 'Confirm Close Day')}
            </Button>
          ) : (
            <Button
              variant="gold"
              onClick={handleOpenDay}
              disabled={openDay.isPending}
            >
              <Unlock size={16} aria-hidden="true" style={{ marginInlineEnd: 6 }} />
              {openDay.isPending
                ? (language === 'ar' ? 'جاري الفتح...' : 'Opening...')
                : (language === 'ar' ? 'فتح يوم مالي جديد' : 'Open New Business Day')}
            </Button>
          )}
        </div>
      }
    >
      <div className="daily-closing-content">
        {/* Status Header Banner */}
        <div className={`daily-closing-banner ${isOpen ? 'daily-closing-banner--open' : 'daily-closing-banner--closed'}`}>
          <div className="daily-closing-banner__info">
            <span className="daily-closing-banner__label">
              {language === 'ar' ? 'تاريخ يوم العمل' : 'Business Date'}
            </span>
            <span className="daily-closing-banner__date">
              {dailyClosing?.business_date ? formatDate(dailyClosing.business_date, language) : '—'}
            </span>
          </div>
          <Badge tone={isOpen ? 'success' : 'neutral'}>
            {isOpen
              ? (language === 'ar' ? 'اليوم المالي مفتوح' : 'Day Open')
              : (language === 'ar' ? 'اليوم المالي مغلق' : 'Day Closed')}
          </Badge>
        </div>

        {/* Financial Numbers Grid */}
        <div className="daily-closing-grid">
          <InfoTile
            label={language === 'ar' ? 'إجمالي التحصيل النقدي' : 'Cash Collected'}
            value={`${formatNumber(dailyClosing?.cash_total ?? 0, language)} ج.م`}
            icon={DollarSign}
          />
          <InfoTile
            label={language === 'ar' ? 'تحصيل إنستاباي' : 'Instapay Collected'}
            value={`${formatNumber(dailyClosing?.instapay_total ?? 0, language)} ج.م`}
          />
          <InfoTile
            label={language === 'ar' ? 'فودافون كاش' : 'Vodafone Cash'}
            value={`${formatNumber(dailyClosing?.vodafone_cash_total ?? 0, language)} ج.م`}
          />
          <InfoTile
            label={language === 'ar' ? 'إجمالي الإيرادات' : 'Gross Revenue'}
            value={`${formatNumber(dailyClosing?.gross_revenue ?? 0, language)} ج.م`}
          />
          <InfoTile
            label={language === 'ar' ? 'المبالغ المستردة' : 'Refunds Total'}
            value={`${formatNumber(dailyClosing?.refunds_total ?? 0, language)} ج.م`}
          />
          <InfoTile
            label={language === 'ar' ? 'صافي الإيراد' : 'Net Revenue'}
            value={`${formatNumber(dailyClosing?.total_revenue ?? 0, language)} ج.م`}
          />
        </div>

        {/* Blockers Inspection */}
        {isOpen && blockers && (
          <div className="daily-closing-blockers">
            <h4 className="daily-closing-blockers__title">
              {language === 'ar' ? 'شروط إغلاق اليوم المالي' : 'Closing Requirements Checklist'}
            </h4>
            <ul className="daily-closing-blockers__list">
              <li className={`daily-closing-blockers__item ${blockers.pending_approvals === 0 ? 'is-valid' : 'is-blocking'}`}>
                {blockers.pending_approvals === 0 ? <CheckCircle2 size={16} /> : <AlertCircle size={16} />}
                <span>
                  {language === 'ar'
                    ? (blockers.pending_approvals === 0 ? 'لا توجد طلبات معلقة بانتظار الموافقة' : `يوجد ${blockers.pending_approvals} طلب معلق بانتظار الموافقة`)
                    : (blockers.pending_approvals === 0 ? 'No pending approvals' : `${blockers.pending_approvals} pending approval requests`)}
                </span>
              </li>
              <li className={`daily-closing-blockers__item ${blockers.unreviewed_reports === 0 ? 'is-valid' : 'is-blocking'}`}>
                {blockers.unreviewed_reports === 0 ? <CheckCircle2 size={16} /> : <AlertCircle size={16} />}
                <span>
                  {language === 'ar'
                    ? (blockers.unreviewed_reports === 0 ? 'تم اعتماد جميع تقارير تسليم الورديات' : `يوجد ${blockers.unreviewed_reports} تقرير وردية غير معتمد`)
                    : (blockers.unreviewed_reports === 0 ? 'All shift handover reports reviewed' : `${blockers.unreviewed_reports} unreviewed shift reports`)}
                </span>
              </li>
              <li className={`daily-closing-blockers__item ${blockers.active_shifts === 0 ? 'is-valid' : 'is-blocking'}`}>
                {blockers.active_shifts === 0 ? <CheckCircle2 size={16} /> : <Clock size={16} />}
                <span>
                  {language === 'ar'
                    ? (blockers.active_shifts === 0 ? 'لا توجد ورديات استقبال جارية حالياً' : `يوجد ${blockers.active_shifts} وردية استقبال نشطة حالياً يجب إغلاقها أولاً`)
                    : (blockers.active_shifts === 0 ? 'No active receptionist shifts' : `${blockers.active_shifts} active shifts must be closed first`)}
                </span>
              </li>
            </ul>
          </div>
        )}

        {/* Notes Input */}
        <div className="daily-closing-form-group">
          <label className="daily-closing-label">
            {language === 'ar' ? 'ملاحظات الإغلاق / التسوية' : 'Closing & Reconciliation Notes'}
          </label>
          <textarea
            className="daily-closing-textarea"
            rows={3}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder={
              language === 'ar'
                ? 'أي ملاحظات بخصوص مطابقة الخزينة أو الفروقات...'
                : 'Any cash drawer or variance remarks...'
            }
            disabled={closeDay.isPending || openDay.isPending}
          />
        </div>
      </div>
    </Drawer>
  );
}
