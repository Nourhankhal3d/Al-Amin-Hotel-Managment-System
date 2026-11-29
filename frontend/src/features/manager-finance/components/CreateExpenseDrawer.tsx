import { useState } from 'react';
import { Drawer } from '../../../components/ui/Drawer';
import { Button } from '../../../components/ui/Button';
import { Input } from '../../../components/ui/Input';
import { Select, type SelectOption } from '../../../components/ui/Select';
import { useToast } from '../../../components/ui/ToastContext';
import { useLanguage } from '../../../core/i18n/useLanguage';
import { useCreateExpense } from '../hooks/useCreateExpense';
import type { ExpenseCategoryCode } from '../constants/finance.constants';
import './CreateExpenseDrawer.css';

export interface CreateExpenseDrawerProps {
  open: boolean;
  onClose: () => void;
  onExpenseCreated?: () => void;
}

export function CreateExpenseDrawer({
  open,
  onClose,
  onExpenseCreated,
}: CreateExpenseDrawerProps) {
  const { language } = useLanguage();
  const { showToast } = useToast();
  const createMutation = useCreateExpense();

  const [description, setDescription] = useState('');
  const [amount, setAmount] = useState('');
  const [category, setCategory] = useState<string>('CLEANING');
  const [notes, setNotes] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});

  const categoryOptions: SelectOption[] = [
    { value: 'ROOMS_OPERATING', label: language === 'ar' ? 'تشغيل الغرف وبياضات (USALI Rooms)' : 'Rooms Operating (Linens, Supplies)' },
    { value: 'FOOD_BEVERAGE', label: language === 'ar' ? 'أغذية ومشروبات (F&B)' : 'Food & Beverage' },
    { value: 'PROPERTY_MAINTENANCE', label: language === 'ar' ? 'صيانة المبنى والتشغيل (POM)' : 'Property Ops & Maintenance (POM)' },
    { value: 'UTILITIES_ENERGY', label: language === 'ar' ? 'مرافق وطاقة ومياه (EWW)' : 'Utilities & Energy (EWW)' },
    { value: 'ADMINISTRATIVE_GENERAL', label: language === 'ar' ? 'إدارية وعمومية (A&G)' : 'Admin & General (A&G)' },
    { value: 'SALARIES_PAYROLL', label: language === 'ar' ? 'رواتب وأجور تشغيلية' : 'Salaries & Payroll' },
    { value: 'MARKETING_OTA', label: language === 'ar' ? 'تسويق وعمولات حجز (OTA)' : 'Marketing & OTA Commissions' },
    { value: 'EMERGENCY', label: language === 'ar' ? 'طوارئ وتشغيل استثنائي' : 'Emergency & Contingency' },
    { value: 'OTHER', label: language === 'ar' ? 'مصروفات أخرى' : 'Other' },
  ];

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const newErrors: Record<string, string> = {};

    if (!description.trim()) {
      newErrors.description = language === 'ar' ? 'الوصف مطلوب' : 'Description is required';
    }
    const numAmount = Number(amount);
    if (!amount.trim() || Number.isNaN(numAmount) || numAmount <= 0) {
      newErrors.amount = language === 'ar' ? 'يرجى إدخال مبلغ صحيح أكبر من الصفر' : 'Valid amount greater than 0 is required';
    }

    if (Object.keys(newErrors).length > 0) {
      setErrors(newErrors);
      return;
    }

    try {
      await createMutation.mutateAsync({
        description: description.trim(),
        amount: numAmount,
        category: category as ExpenseCategoryCode,
        notes: notes.trim() || undefined,
      });

      showToast(
        language === 'ar' ? 'تم تسجيل المصروف بنجاح' : 'Expense recorded successfully',
        'success',
      );
      // Reset form
      setDescription('');
      setAmount('');
      setCategory('CLEANING');
      setNotes('');
      setErrors({});
      onClose();
      onExpenseCreated?.();
    } catch {
      showToast(
        language === 'ar' ? 'تعذر تسجيل المصروف' : 'Failed to record expense',
        'error',
      );
    }
  };

  return (
    <Drawer
      open={open}
      title={language === 'ar' ? 'تسجيل مصروف جديد' : 'Record New Expense'}
      eyebrow={language === 'ar' ? 'المصروفات التشغيلية' : 'Operational Expenses'}
      closeLabel={language === 'ar' ? 'إغلاق' : 'Close'}
      onClose={onClose}
      className="create-expense-drawer"
      footer={
        <div className="create-expense-drawer__footer">
          <Button variant="secondary" onClick={onClose} disabled={createMutation.isPending}>
            {language === 'ar' ? 'إلغاء' : 'Cancel'}
          </Button>
          <Button
            variant="gold"
            onClick={handleSubmit}
            disabled={createMutation.isPending}
          >
            {createMutation.isPending
              ? (language === 'ar' ? 'جاري التسجيل...' : 'Recording...')
              : (language === 'ar' ? 'حفظ المصروف' : 'Save Expense')}
          </Button>
        </div>
      }
    >
      <form className="create-expense-form" onSubmit={handleSubmit} noValidate>
        <div className="create-expense-form__group">
          <label className="create-expense-form__label">
            {language === 'ar' ? 'وصف المصروف' : 'Description'} *
          </label>
          <Input
            value={description}
            onChange={(e) => {
              setDescription(e.target.value);
              if (errors.description) setErrors((prev) => ({ ...prev, description: '' }));
            }}
            placeholder={
              language === 'ar'
                ? 'مثال: شراء منظفات ومناشف للمغسلة'
                : 'e.g., Laundry detergents & towels'
            }
            aria-invalid={errors.description ? true : undefined}
            disabled={createMutation.isPending}
          />
          {errors.description && (
            <span style={{ color: '#f87171', fontSize: '0.8125rem' }}>{errors.description}</span>
          )}
        </div>

        <div className="create-expense-form__group">
          <label className="create-expense-form__label">
            {language === 'ar' ? 'الفئة' : 'Category'} *
          </label>
          <Select
            options={categoryOptions}
            value={category}
            onChange={(val) => setCategory(val)}
            disabled={createMutation.isPending}
          />
        </div>

        <div className="create-expense-form__group">
          <label className="create-expense-form__label">
            {language === 'ar' ? 'المبلغ (جنيه مصري)' : 'Amount (EGP)'} *
          </label>
          <Input
            type="number"
            min="1"
            step="any"
            value={amount}
            onChange={(e) => {
              setAmount(e.target.value);
              if (errors.amount) setErrors((prev) => ({ ...prev, amount: '' }));
            }}
            placeholder="0.00"
            aria-invalid={errors.amount ? true : undefined}
            disabled={createMutation.isPending}
          />
          {errors.amount && (
            <span style={{ color: '#f87171', fontSize: '0.8125rem' }}>{errors.amount}</span>
          )}
        </div>

        <div className="create-expense-form__group">
          <label className="create-expense-form__label">
            {language === 'ar' ? 'ملاحظات إضافية' : 'Notes'}
          </label>
          <textarea
            className="create-expense-form__textarea"
            rows={3}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder={
              language === 'ar'
                ? 'أي تفاصيل عن الفاتورة أو الجهة المستفيدة...'
                : 'Any invoice notes or beneficiary details...'
            }
            disabled={createMutation.isPending}
          />
        </div>
      </form>
    </Drawer>
  );
}
