import type { ComponentType, KeyboardEvent } from 'react';

export interface ChoiceOption<T extends string> {
  value: T;
  label: string;
  icon?: ComponentType<{ 'aria-hidden'?: boolean | 'true' | 'false' }>;
}

interface ChoiceChipsProps<T extends string> {
  id: string;
  label: string;
  value: T;
  options: ChoiceOption<T>[];
  onChange: (value: T) => void;
  disabled?: boolean;
}

/** One-click choice between a few options (radio group shown as chips). */
export function ChoiceChips<T extends string>({ id, label, value, options, onChange, disabled = false }: ChoiceChipsProps<T>) {
  // arrow keys move between the chips, like a normal radio group
  const onKeyDown = (event: KeyboardEvent<HTMLButtonElement>, index: number) => {
    const rtl = getComputedStyle(event.currentTarget).direction === 'rtl';
    const forward = event.key === 'ArrowDown' || event.key === (rtl ? 'ArrowLeft' : 'ArrowRight');
    const back = event.key === 'ArrowUp' || event.key === (rtl ? 'ArrowRight' : 'ArrowLeft');
    if (!forward && !back) return;
    event.preventDefault();
    const next = options[(index + (forward ? 1 : options.length - 1)) % options.length];
    onChange(next.value);
    document.getElementById(`${id}-${next.value}`)?.focus();
  };

  return (
    <div className="risk-form__field">
      <span id={`${id}-label`}>{label}</span>
      <div className="risk-chips" role="radiogroup" aria-labelledby={`${id}-label`}>
        {options.map((option, index) => {
          const selected = option.value === value;
          const Icon = option.icon;
          return (
            <button
              key={option.value}
              id={`${id}-${option.value}`}
              type="button"
              role="radio"
              aria-checked={selected}
              tabIndex={selected ? 0 : -1}
              disabled={disabled}
              className={`risk-chip${selected ? ' risk-chip--active' : ''}`}
              onClick={() => onChange(option.value)}
              onKeyDown={(event) => onKeyDown(event, index)}
            >
              {Icon && <Icon aria-hidden="true" />}
              <span>{option.label}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
