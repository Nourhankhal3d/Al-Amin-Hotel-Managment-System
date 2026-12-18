import { useCallback, useState } from 'react';
import type { FormEvent } from 'react';
import { CalendarX, Cloud, Cpu, RotateCcw, Server, ShieldCheck } from 'lucide-react';
import { PageHero } from '../../../components/common/PageHero';
import { Badge } from '../../../components/ui/Badge';
import { Button } from '../../../components/ui/Button';
import { Card } from '../../../components/ui/Card';
import { ProgressBar } from '../../../components/ui/ProgressBar';
import { Select } from '../../../components/ui/Select';
import { Switch } from '../../../components/ui/Switch';
import { useLanguage } from '../../../core/i18n/useLanguage';
import { formatNumber, formatPercent } from '../../../utils/format';
import {
  CANCELLATION_RISK_I18N,
  DEPOSIT_OPTIONS,
  MODEL_FACTS,
  RISK_BAR_TONE,
  RISK_TONE,
  SOURCE_OPTIONS,
} from '../constants/cancellationRisk.constants';
import { usePredictCancellation } from '../hooks/useCancellationRisk';
import { PredictionError } from '../services/cancellationRisk.api';
import type { CancellationRiskResult, RiskFormErrors, RiskFormField, RiskFormValues } from '../types/cancellationRisk.types';
import { daysBetween, initialValues, SERVER_FIELD, toRequest, validate } from '../utils/riskForm';
import './ManagerCancellationRiskPage.css';

type TextField = Exclude<RiskFormField, 'depositType' | 'bookingSource' | 'isRepeatedGuest'>;

export function ManagerCancellationRiskPage() {
  const { language, t: translate } = useLanguage();
  const t = useCallback((key: string) => translate(`${CANCELLATION_RISK_I18N}.${key}`), [translate]);
  const predict = usePredictCancellation();
  const [values, setValues] = useState<RiskFormValues>(initialValues);
  const [errors, setErrors] = useState<RiskFormErrors>({});
  const [result, setResult] = useState<CancellationRiskResult | null>(null);
  const [requestError, setRequestError] = useState<string | null>(null);

  const num = (value: number) => formatNumber(value, language);
  const nights = daysBetween(values.checkIn, values.checkOut);

  function change<K extends RiskFormField>(field: K, value: RiskFormValues[K]) {
    setValues((current) => ({ ...current, [field]: value }));
    setErrors((current) => ({ ...current, [field]: undefined }));
    setRequestError(null);
  }

  function reset() {
    setValues(initialValues());
    setErrors({});
    setResult(null);
    setRequestError(null);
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

  const field = (name: TextField, type: 'date' | 'number', hint?: string) => {
    const id = `risk-${name}`;
    const error = errorText(name);
    return (
      <label className="risk-form__field" htmlFor={id}>
        <span>{t(`fields.${name}`)}</span>
        <input
          id={id}
          type={type}
          inputMode={type === 'number' ? 'numeric' : undefined}
          min={type === 'number' ? 0 : undefined}
          step={type === 'number' ? 1 : undefined}
          dir="ltr"
          value={values[name]}
          disabled={predict.isPending}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? `${id}-error` : hint ? `${id}-hint` : undefined}
          className={error ? 'risk-form__control--error' : undefined}
          onChange={(event) => change(name, event.target.value)}
        />
        {error
          ? <span id={`${id}-error`} className="risk-form__error">{error}</span>
          : hint && <span id={`${id}-hint`} className="risk-form__hint">{hint}</span>}
      </label>
    );
  };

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
            <fieldset className="risk-form__group">
              <legend>{t('groups.dates')}</legend>
              <div className="risk-form__row risk-form__row--3">
                {field('bookingDate', 'date')}
                {field('checkIn', 'date')}
                {field('checkOut', 'date', nights > 0 ? t('nightsHint').replace('{n}', num(nights)) : undefined)}
              </div>
            </fieldset>

            <fieldset className="risk-form__group">
              <legend>{t('groups.guests')}</legend>
              <div className="risk-form__row risk-form__row--3">
                {field('adults', 'number')}
                {field('children', 'number')}
                {field('specialRequests', 'number')}
              </div>
            </fieldset>

            <fieldset className="risk-form__group">
              <legend>{t('groups.booking')}</legend>
              <div className="risk-form__row">
                <Select
                  id="risk-depositType"
                  label={t('fields.depositType')}
                  value={values.depositType}
                  options={DEPOSIT_OPTIONS.map((value) => ({ value, label: t(`deposit.${value}`) }))}
                  onChange={(next) => change('depositType', next as RiskFormValues['depositType'])}
                  disabled={predict.isPending}
                  error={errorText('depositType')}
                />
                <Select
                  id="risk-bookingSource"
                  label={t('fields.bookingSource')}
                  value={values.bookingSource}
                  options={SOURCE_OPTIONS.map((value) => ({ value, label: t(`source.${value}`) }))}
                  onChange={(next) => change('bookingSource', next as RiskFormValues['bookingSource'])}
                  disabled={predict.isPending}
                  error={errorText('bookingSource')}
                />
              </div>
            </fieldset>

            <fieldset className="risk-form__group">
              <legend>{t('groups.history')}</legend>
              <Switch
                checked={values.isRepeatedGuest}
                onChange={(checked) => change('isRepeatedGuest', checked)}
                label={t('fields.isRepeatedGuest')}
                description={t('repeatedHint')}
                disabled={predict.isPending}
              />
              <div className="risk-form__row">
                {field('previousStays', 'number')}
                {field('previousCancellations', 'number')}
              </div>
            </fieldset>

            {requestError && <p className="risk-form__request-error" role="alert">{requestError}</p>}

            <div className="risk-form__actions">
              <Button type="button" variant="secondary" onClick={reset} disabled={predict.isPending}>
                <RotateCcw aria-hidden="true" />
                {t('reset')}
              </Button>
              <Button type="submit" variant="gold" disabled={predict.isPending}>
                <CalendarX aria-hidden="true" />
                {predict.isPending ? t('predicting') : t('predict')}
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
