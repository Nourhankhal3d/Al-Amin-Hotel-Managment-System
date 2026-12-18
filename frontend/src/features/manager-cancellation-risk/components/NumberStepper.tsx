import { Minus, Plus } from 'lucide-react';

interface NumberStepperProps {
  id: string;
  label: string;
  value: string;
  min: number;
  max: number;
  onChange: (value: string) => void;
  decreaseLabel: string;
  increaseLabel: string;
  disabled?: boolean;
  error?: string;
  hint?: string;
}

/** A number field with − / + buttons. Typing still works; the buttons stay inside min..max. */
export function NumberStepper({
  id, label, value, min, max, onChange, decreaseLabel, increaseLabel, disabled = false, error, hint,
}: NumberStepperProps) {
  const parsed = Number(value);
  const current = value.trim() !== '' && Number.isInteger(parsed) ? parsed : null;
  const step = (delta: number) => {
    const base = current ?? min;
    onChange(String(Math.min(max, Math.max(min, base + delta))));
  };
  const describedBy = error ? `${id}-error` : hint ? `${id}-hint` : undefined;

  return (
    <div className="risk-form__field">
      <label htmlFor={id}>{label}</label>
      <div className={`risk-stepper${error ? ' risk-stepper--error' : ''}`}>
        <button
          type="button"
          className="risk-stepper__button"
          aria-label={decreaseLabel}
          onClick={() => step(-1)}
          disabled={disabled || (current !== null && current <= min)}
        >
          <Minus aria-hidden="true" />
        </button>
        <input
          id={id}
          type="text"
          inputMode="numeric"
          dir="ltr"
          value={value}
          disabled={disabled}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy}
          onChange={(event) => onChange(event.target.value.replace(/[^\d]/g, ''))}
          onKeyDown={(event) => {
            if (event.key === 'ArrowUp') { event.preventDefault(); step(1); }
            if (event.key === 'ArrowDown') { event.preventDefault(); step(-1); }
          }}
        />
        <button
          type="button"
          className="risk-stepper__button"
          aria-label={increaseLabel}
          onClick={() => step(1)}
          disabled={disabled || (current !== null && current >= max)}
        >
          <Plus aria-hidden="true" />
        </button>
      </div>
      {error
        ? <span id={`${id}-error`} className="risk-form__error">{error}</span>
        : hint && <span id={`${id}-hint`} className="risk-form__hint">{hint}</span>}
    </div>
  );
}
