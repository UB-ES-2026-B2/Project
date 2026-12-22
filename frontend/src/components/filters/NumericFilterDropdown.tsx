import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import useSearchParams from '../../hooks/useSearchParams';

export const NUMERIC_PARAMS = ['min_price', 'max_price', 'min_rooms', 'min_surface', 'max_surface'] as const;
export type NumericParam = (typeof NUMERIC_PARAMS)[number];
export type NumericValues = Record<NumericParam, string>;

const LABELS: Record<NumericParam, string> = {
  min_price: 'Precio mínimo (€)',
  max_price: 'Precio máximo (€)',
  min_rooms: 'Habitaciones mínimas',
  min_surface: 'Superficie mínima (m²)',
  max_surface: 'Superficie máxima (m²)',
};

/** Valores de la URL; los que no son números enteros no negativos se ignoran. */
export function readNumericFilters(searchParams: URLSearchParams): Partial<NumericValues> {
  const values: Partial<NumericValues> = {};
  NUMERIC_PARAMS.forEach((name) => {
    const value = searchParams.get(name);
    if (value !== null && /^\d+$/.test(value)) values[name] = value;
  });
  return values;
}

/** Errores de validación en cliente, antes de tocar la URL (US 1.5.2). */
export function validateNumeric(values: NumericValues): Partial<Record<NumericParam, string>> {
  const errors: Partial<Record<NumericParam, string>> = {};
  NUMERIC_PARAMS.forEach((name) => {
    const value = values[name].trim();
    if (value && !/^\d+$/.test(value)) errors[name] = 'Introduce un número entero sin signo.';
  });
  if (Number(values.min_rooms) > 50) errors.min_rooms = 'Como máximo 50 habitaciones.';
  const inverted = (min: NumericParam, max: NumericParam) => (
    !errors[min] && !errors[max] && values[min] && values[max] && Number(values[min]) > Number(values[max])
  );
  if (inverted('min_price', 'max_price')) errors.max_price = 'El máximo tiene que ser mayor o igual que el mínimo.';
  if (inverted('min_surface', 'max_surface')) errors.max_surface = 'El máximo tiene que ser mayor o igual que el mínimo.';
  return errors;
}

const EMPTY: NumericValues = { min_price: '', max_price: '', min_rooms: '', min_surface: '', max_surface: '' };

function summarizeNumericFilters(applied: Partial<NumericValues>, count: number): string {
  if (count === 0) return 'Cualquier rango';
  const parts: string[] = [];
  if (applied.min_price || applied.max_price) {
    parts.push(`${applied.min_price ?? '0'}–${applied.max_price ?? '∞'} €`);
  }
  if (applied.min_rooms) parts.push(`${applied.min_rooms}+ hab.`);
  if (applied.min_surface || applied.max_surface) {
    parts.push(`${applied.min_surface ?? '0'}–${applied.max_surface ?? '∞'} m²`);
  }
  return parts.join(' · ');
}

type NumericFilterDropdownProps = {
  variant?: 'default' | 'hero';
};

/** Panel de filtros de precio, habitaciones y superficie. Aplica los valores en la URL. */
function NumericFilterDropdown({ variant = 'default' }: NumericFilterDropdownProps) {
  const [searchParams, setSearchParams] = useSearchParams();
  const [isOpen, setIsOpen] = useState(false);
  const [values, setValues] = useState<NumericValues>(EMPTY);
  const containerRef = useRef<HTMLDivElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const panelId = useId();
  const applied = readNumericFilters(searchParams);
  const appliedCount = Object.keys(applied).length;
  const errors = validateNumeric(values);
  const isValid = Object.keys(errors).length === 0;

  useEffect(() => {
    if (!isOpen) return undefined;
    const handlePointerDown = (event: PointerEvent) => {
      if (!containerRef.current?.contains(event.target as Node)) setIsOpen(false);
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setIsOpen(false);
    };
    document.addEventListener('pointerdown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen]);

  const open = () => {
    setValues({ ...EMPTY, ...readNumericFilters(searchParams) });
    setIsOpen((current) => !current);
  };

  const write = (next: Partial<NumericValues>) => {
    const params = new URLSearchParams(searchParams);
    NUMERIC_PARAMS.forEach((name) => {
      const value = next[name]?.trim();
      if (value) params.set(name, value);
      else params.delete(name);
    });
    setSearchParams(params);
  };

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!isValid) return;
    write(values);
    setIsOpen(false);
  };

  const clear = () => {
    setValues(EMPTY);
    write({});
    setIsOpen(false);
  };

  const countSuffix = appliedCount > 0 ? ` (${appliedCount})` : '';
  const summary = summarizeNumericFilters(applied, appliedCount);

  return (
    <div
      ref={containerRef}
      className={variant === 'hero'
        ? 'numeric-filter hero-search__segment hero-search__segment--numeric'
        : 'numeric-filter'}
    >
      <button
        type="button"
        className={variant === 'hero'
          ? 'hero-search__trigger'
          : `numeric-filter__trigger${appliedCount > 0 ? ' numeric-filter__trigger--active' : ''}`}
        aria-label={variant === 'hero' ? `Precio y tamaño${countSuffix}` : undefined}
        aria-expanded={isOpen}
        aria-controls={panelId}
        onClick={open}
      >
        {variant === 'hero' ? (
          <>
            <span className="hero-search__eyebrow" aria-hidden="true">Precio y tamaño</span>
            <span
              className={`hero-search__value${appliedCount > 0 ? ' is-filled' : ''}`}
              aria-hidden="true"
            >
              {summary}
            </span>
          </>
        ) : (
          <>
            <svg
              className="numeric-filter__icon"
              viewBox="0 0 20 20"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.75"
              strokeLinecap="round"
              aria-hidden="true"
            >
              <path d="M3 6h14M3 14h14" />
              <circle cx="7" cy="6" r="2" fill="currentColor" />
              <circle cx="13" cy="14" r="2" fill="currentColor" />
            </svg>
            <span>Precio y tamaño{countSuffix}</span>
            <svg
              className="numeric-filter__chevron"
              viewBox="0 0 20 20"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.8"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="M6 8l4 4 4-4" />
            </svg>
          </>
        )}
      </button>
      {isOpen && (
        <div
          id={panelId}
          ref={panelRef}
          className={`numeric-filter__panel${variant === 'hero' ? ' hero-search__popover hero-search__popover--right' : ''}`}
          role="dialog"
          aria-label="Filtros de precio y tamaño"
        >
          <form onSubmit={handleSubmit} noValidate>
            {NUMERIC_PARAMS.map((name) => (
              <div className="numeric-filter__field" key={name}>
                <label htmlFor={`${panelId}-${name}`}>{LABELS[name]}</label>
                <input
                  id={`${panelId}-${name}`}
                  inputMode="numeric"
                  value={values[name]}
                  aria-invalid={Boolean(errors[name])}
                  aria-describedby={errors[name] ? `${panelId}-${name}-error` : undefined}
                  onChange={(event) => setValues((current) => ({ ...current, [name]: event.target.value }))}
                />
                {errors[name] && (
                  <p id={`${panelId}-${name}-error`} className="numeric-filter__error">{errors[name]}</p>
                )}
              </div>
            ))}
            <div className="numeric-filter__actions">
              <button type="button" onClick={clear}>Limpiar</button>
              <button type="submit" disabled={!isValid}>Aplicar</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}

export default NumericFilterDropdown;
