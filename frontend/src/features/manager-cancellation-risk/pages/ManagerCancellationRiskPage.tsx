import { useCallback, useState } from 'react';
import type { FormEvent, ReactNode } from 'react';
import {
  Briefcase, CalendarX, CircleSlash, Cloud, Cpu, Ellipsis, Globe, Lock, Phone, Plane, RotateCcw,
  Server, ShieldCheck, Sparkles, Undo2, Users,
} from 'lucide-react';
import { PageHero } from '../../../components/common/PageHero';
import { Badge } from '../../../components/ui/Badge';
import { Button } from '../../../components/ui/Button';
import { Card } from '../../../components/ui/Card';
import { ProgressBar } from '../../../components/ui/ProgressBar';
import { Switch } from '../../../components/ui/Switch';
import { useLanguage } from '../../../core/i18n/useLanguage';
import { formatNumber, formatPercent } from '../../../utils/format';
import { ChoiceChips } from '../components/ChoiceChips';
import type { ChoiceOption } from '../components/ChoiceChips';
import { NumberStepper } from '../components/NumberStepper';
import {
  CANCELLATION_RISK_I18N,
  LIMITS,
  MODEL_FACTS,
  QUICK_CHECK_IN_DAYS,
  RISK_BAR_TONE,
  RISK_PRESETS,
  RISK_TONE,
} from '../constants/cancellationRisk.constants';
import { usePredictCancellation } from '../hooks/useCancellationRisk';
import { PredictionError } from '../services/cancellationRisk.api';
import type {
  BookingSource,
  CancellationRiskResult,
  DepositType,
  RiskFormErrors,
  RiskFormField,
  RiskFormValues,
  RiskPreset,
} from '../types/cancellationRisk.types';
import {
  addDays,
  daysBetween,
  fromPreset,
  initialValues,
  ISO_DATE,
  SERVER_FIELD,
  toRequest,
  todayInCairo,
  validate,
  weekendNights,
  withCheckIn,
} from '../utils/riskForm';
import './ManagerCancellationRiskPage.css';

type DateField = 'bookingDate' | 'checkIn' | 'checkOut';
type CountField = 'adults' | 'children' | 'specialRequests' | 'previousStays' | 'previousCancellations';

const DEPOSIT_ICONS = { no_deposit: CircleSlash, non_refund: Lock, refundable: Undo2 } as const;
const SOURCE_ICONS = {
  direct: Phone, online_agency: Globe, travel_agent: Plane, corporate: Briefcase, group: Users, other: Ellipsis,
} as const;

export function ManagerCancellationRiskPage() {
  const { language, t: translate } = useLanguage();
  const t = useCallback((key: string) => translate(`${CANCELLATION_RISK_I18N}.${key}`), [translate]);
  const predict = usePredictCancellation();
  const [values, setValues] = useState<RiskFormValues>(initialValues);
  const [errors, setErrors] = useState<RiskFormErrors>({});
  const [result, setResult] = useState<CancellationRiskResult | null>(null);
  const [requestError, setRequestError] = useState<string | null>(null);
  const [nightsDraft, setNightsDraft] = useState<string | null>(null);
  const [presetId, setPresetId] = useState<string | null>(null);

  const num = (value: number) => formatNumber(value, language);
  const datesValid = ISO_DATE.test(values.checkIn) && ISO_DATE.test(values.checkOut);
  const nights = datesValid ? daysBetween(values.checkIn, values.checkOut) : 0;
  const lead = ISO_DATE.test(values.bookingDate) && ISO_DATE.test(values.checkIn)
    ? daysBetween(values.bookingDate, values.checkIn) : null;
  const busy = predict.isPending;

  function update(next: RiskFormValues, touched: RiskFormField[]) {
    setValues(next);
    setErrors((current) => {
      const copy = { ...current };
      for (const field of touched) delete copy[field];
      return copy;
    });
    setRequestError(null);
    setPresetId(null);
  }

  function change<K extends RiskFormField>(field: K, value: RiskFormValues[K]) {
    update({ ...values, [field]: value }, [field]);
  }

  function changeCheckIn(checkIn: string) {
    setNightsDraft(null);
    update(withCheckIn(values, checkIn), ['checkIn', 'checkOut']);
  }

  function changeNights(text: string) {
    const n = Number(text);
    if (text !== '' && Number.isInteger(n) && n >= LIMITS.nights.min && n <= LIMITS.nights.max && ISO_DATE.test(values.checkIn)) {
      setNightsDraft(null);
      update({ ...values, checkOut: addDays(values.checkIn, n) }, ['checkOut']);
    } else {
      setNightsDraft(text);
    }
  }

  function applyPreset(preset: RiskPreset) {
    setValues(fromPreset(preset));
    setErrors({});
    setRequestError(null);
    setResult(null);
    setNightsDraft(null);
    setPresetId(preset.id);
  }

  function reset() {
    setValues(initialValues());
    setErrors({});
    setResult(null);
    setRequestError(null);
    setNightsDraft(null);
    setPresetId(null);
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    const found = validate(values);
    setErrors(found);
    if (Object.keys(found).length > 0) return;
    setRequestError(null);
    try {
      setResult(await predict.mutateAsync(toRequest(values)));
    } catch (error) {
      const e = error instanceof PredictionError ? error : new PredictionError('MODEL_UNAVAILABLE');
      const field = e.field ? SERVER_FIELD[e.field] : undefined;
      if (e.code === 'VALIDATION_ERROR' && field) setErrors({ [field]: 'serverRejected' });
      else setRequestError(t(`requestErrors.${e.code}`));
      setResult(null);
    }
  }

  const errorText = (field: RiskFormField) => {
    const key = errors[field];
    return key ? t(`errors.${key}`) : undefined;
  };

  const dateField = (name: DateField, onChange: (value: string) => void, extra?: ReactNode) => {
    const id = `risk-${name}`;
    const error = errorText(name);
    return (
      <div className="risk-form__field">
        <label htmlFor={id}>{t(`fields.${name}`)}</label>
        <input
          id={id}
          type="date"
          dir="ltr"
          value={values[name]}
          disabled={busy}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? `${id}-error` : undefined}
          className={error ? 'risk-form__control--error' : undefined}
          onChange={(event) => onChange(event.target.value)}
        />
        {error && <span id={`${id}-error`} className="risk-form__error">{error}</span>}
        {extra}
      </div>
    );
  };

  const stepper = (name: CountField) => {
    const label = t(`fields.${name}`);
    return (
      <NumberStepper
        id={`risk-${name}`}
        label={label}
        value={values[name]}
        min={LIMITS[name].min}
        max={LIMITS[name].max}
        onChange={(value) => change(name, value)}
        decreaseLabel={t('stepper.decrease').replace('{label}', label)}
        increaseLabel={t('stepper.increase').replace('{label}', label)}
        disabled={busy}
        error={errorText(name)}
      />
    );
  };

  const quickCheckIn = (
    <div className="risk-quick" role="group" aria-label={t('quickDates.label')}>
      {QUICK_CHECK_IN_DAYS.map(({ key, days }) => {
        const target = ISO_DATE.test(values.bookingDate) ? addDays(values.bookingDate, days) : null;
        return (
          <button
            key={key}
            type="button"
            className={`risk-quick__chip${target && target === values.checkIn ? ' risk-quick__chip--active' : ''}`}
            disabled={busy || !target}
            onClick={() => target && changeCheckIn(target)}
          >
            {t(`quickDates.${key}`)}
          </button>
        );
      })}
    </div>
  );

  const todayChip = (
    <div className="risk-quick">
      <button
        type="button"
        className={`risk-quick__chip${values.bookingDate === todayInCairo() ? ' risk-quick__chip--active' : ''}`}
        disabled={busy}
        onClick={() => change('bookingDate', todayInCairo())}
      >
        {t('quickDates.today')}
      </button>
    </div>
  );

  const depositOptions: ChoiceOption<DepositType>[] = (Object.keys(DEPOSIT_ICONS) as DepositType[])
    .map((value) => ({ value, label: t(`deposit.${value}`), icon: DEPOSIT_ICONS[value] }));
  const sourceOptions: ChoiceOption<BookingSource>[] = (Object.keys(SOURCE_ICONS) as BookingSource[])
    .map((value) => ({ value, label: t(`source.${value}`), icon: SOURCE_ICONS[value] }));

  const summary = datesValid && nights > 0 && lead !== null && lead >= 0
    ? t('staySummary')
      .replace('{nights}', num(nights))
      .replace('{weekend}', num(weekendNights(values.checkIn, nights)))
      .replace('{lead}', num(lead))
    : null;

  const level = result?.risk_level;

  return (
    <div className="feature-page manager-risk">
      <PageHero eyebrow={t('eyebrow')} title={t('title')} description={t('description')} />

      <div className="manager-risk__layout">
        <Card className="manager-risk__form-card">
          <div className="manager-risk__card-head">
            <h2>{t('formTitle')}</h2>
            <p>{t('formSubtitle')}</p>
          </div>

          <form className="risk-form" onSubmit={(event) => { void submit(event); }} noValidate>
            <section className="risk-presets" aria-labelledby="risk-presets-title">
              <div className="risk-presets__head">
                <Sparkles aria-hidden="true" />
                <h3 id="risk-presets-title">{t('presets.title')}</h3>
              </div>
              <p className="risk-form__hint">{t('presets.hint')}</p>
              <div className="risk-presets__list">
                {RISK_PRESETS.map((preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    className={`risk-preset${presetId === preset.id ? ' risk-preset--active' : ''}`}
                    aria-pressed={presetId === preset.id}
                    disabled={busy}
                    onClick={() => applyPreset(preset)}
                  >
                    <strong>{t(`presets.items.${preset.id}.title`)}</strong>
                    <span>{t(`presets.items.${preset.id}.text`)}</span>
                  </button>
                ))}
              </div>
            </section>

            <fieldset className="risk-form__group">
              <legend>{t('groups.dates')}</legend>
              <div className="risk-form__row risk-form__row--dates">
                {dateField('bookingDate', (value) => change('bookingDate', value), todayChip)}
                {dateField('checkIn', changeCheckIn, quickCheckIn)}
              </div>
              <div className="risk-form__row risk-form__row--dates">
                <NumberStepper
                  id="risk-nights"
                  label={t('fields.nights')}
                  value={nightsDraft ?? (nights > 0 ? String(nights) : '')}
                  min={LIMITS.nights.min}
                  max={LIMITS.nights.max}
                  onChange={changeNights}
                  decreaseLabel={t('stepper.decrease').replace('{label}', t('fields.nights'))}
                  increaseLabel={t('stepper.increase').replace('{label}', t('fields.nights'))}
                  disabled={busy || !ISO_DATE.test(values.checkIn)}
                  hint={t('nightsOrDate')}
                />
                {dateField('checkOut', (value) => { setNightsDraft(null); change('checkOut', value); })}
              </div>
              {summary && <p className="risk-summary" aria-live="polite">{summary}</p>}
            </fieldset>

            <fieldset className="risk-form__group">
              <legend>{t('groups.guests')}</legend>
              <div className="risk-form__row risk-form__row--3">
                {stepper('adults')}
                {stepper('children')}
                {stepper('specialRequests')}
              </div>
            </fieldset>

            <fieldset className="risk-form__group">
              <legend>{t('groups.booking')}</legend>
              <ChoiceChips
                id="risk-depositType"
                label={t('fields.depositType')}
                value={values.depositType}
                options={depositOptions}
                onChange={(value) => change('depositType', value)}
                disabled={busy}
              />
              <ChoiceChips
                id="risk-bookingSource"
                label={t('fields.bookingSource')}
                value={values.bookingSource}
                options={sourceOptions}
                onChange={(value) => change('bookingSource', value)}
                disabled={busy}
              />
            </fieldset>

            <fieldset className="risk-form__group">
              <legend>{t('groups.history')}</legend>
              <Switch
                checked={values.isRepeatedGuest}
                onChange={(checked) => change('isRepeatedGuest', checked)}
                label={t('fields.isRepeatedGuest')}
                description={t('repeatedHint')}
                disabled={busy}
              />
              <div className="risk-form__row">
                {stepper('previousStays')}
                {stepper('previousCancellations')}
              </div>
            </fieldset>

            {requestError && <p className="risk-form__request-error" role="alert">{requestError}</p>}

            <div className="risk-form__actions">
              <Button type="button" variant="secondary" onClick={reset} disabled={busy}>
                <RotateCcw aria-hidden="true" />
                {t('reset')}
              </Button>
              <Button type="submit" variant="gold" disabled={busy}>
                <CalendarX aria-hidden="true" />
                {busy ? t('predicting') : t('predict')}
              </Button>
            </div>
          </form>
        </Card>

        <div className="manager-risk__side">
          <Card className={`manager-risk__result${level ? ` manager-risk__result--${level}` : ''}`} aria-live="polite">
            <div className="manager-risk__card-head">
              <h2>{t('resultTitle')}</h2>
              <p>{result ? t(`levelHelp.${result.risk_level}`) : t('resultEmpty')}</p>
            </div>
            {result && level ? (
              <>
                <div className="manager-risk__score">
                  <strong>{formatPercent(result.percent, language)}</strong>
                  <Badge tone={RISK_TONE[level]}>{t(`levels.${level}`)}</Badge>
                </div>
                <ProgressBar
                  value={result.percent}
                  tone={RISK_BAR_TONE[level]}
                  size="lg"
                  ariaLabel={t('resultTitle')}
                />
                <ul className="manager-risk__inputs">
                  <li><span>{t('modelInputs.leadTime')}</span><strong>{num(result.inputs.lead_time)}</strong></li>
                  <li><span>{t('modelInputs.weekendNights')}</span><strong>{num(result.inputs.stays_in_weekend_nights)}</strong></li>
                  <li><span>{t('modelInputs.weekNights')}</span><strong>{num(result.inputs.stays_in_week_nights)}</strong></li>
                  <li><span>{t('modelInputs.month')}</span><strong>{num(result.inputs.arrival_month)}</strong></li>
                </ul>
                <p className="manager-risk__note">{t('disclaimer')}</p>
              </>
            ) : (
              <div className="manager-risk__placeholder">
                <CalendarX aria-hidden="true" />
              </div>
            )}
          </Card>

          <Card className="manager-risk__about">
            <div className="manager-risk__card-head">
              <h2>{t('aboutTitle')}</h2>
              <p>
                {t('aboutText')
                  .replace('{rows}', num(MODEL_FACTS.trainingBookings))
                  .replace('{accuracy}', formatPercent(MODEL_FACTS.accuracyPercent, language))
                  .replace('{auc}', formatNumber(MODEL_FACTS.auc, language, 2))}
              </p>
            </div>
            <ol className="manager-risk__flow">
              <li><ShieldCheck aria-hidden="true" /><span>{t('flow.gateway')}</span></li>
              <li><Server aria-hidden="true" /><span>{t('flow.lambda')}</span></li>
              <li><Cpu aria-hidden="true" /><span>{t('flow.sagemaker')}</span></li>
              <li><Cloud aria-hidden="true" /><span>{t('flow.result')}</span></li>
            </ol>
          </Card>
        </div>
      </div>
    </div>
  );
}
