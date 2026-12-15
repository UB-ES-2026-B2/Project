import { useEffect, useId, useRef, useState } from 'react';
import useSearchParams from '../../hooks/useSearchParams';

export type PropertyFilters = {
  operationType: 'sale' | 'rent' | null;
  propertyTypes: string[];
};

type FilterVariant = 'default' | 'hero';

type FilterProps = {
  variant?: FilterVariant;
  onChange?: (filters: PropertyFilters) => void;
};

const OPERATIONS = [
  { value: 'sale' as const, label: 'Compra' },
  { value: 'rent' as const, label: 'Alquiler' },
];

const PROPERTY_TYPES = [
  { value: 'flat', label: 'Piso' },
  { value: 'house', label: 'Casa' },
  { value: 'local', label: 'Local' },
  { value: 'office', label: 'Oficina' },
  { value: 'garage', label: 'Garaje' },
  { value: 'storage', label: 'Trastero' },
];

export const OPERATION_PARAM = 'operation_type';
export const PROPERTY_TYPES_PARAM = 'property_types';

function readOperationType(searchParams: URLSearchParams): 'sale' | 'rent' | null {
  const value = searchParams.get(OPERATION_PARAM);
  return value === 'sale' || value === 'rent' ? value : null;
}

function readPropertyTypes(searchParams: URLSearchParams): string[] {
  const selected = searchParams.getAll(PROPERTY_TYPES_PARAM);
  return PROPERTY_TYPES.map(({ value }) => value).filter((value) => selected.includes(value));
}

export function readCatalogFilters(searchParams: URLSearchParams): PropertyFilters {
  return {
    operationType: readOperationType(searchParams),
    propertyTypes: readPropertyTypes(searchParams),
  };
}

function summarizePropertyTypes(propertyTypes: string[]): string {
  if (propertyTypes.length === 0) return 'Todos los espacios';
  const labels = PROPERTY_TYPES
    .filter(({ value }) => propertyTypes.includes(value))
    .map(({ label }) => label);
  if (labels.length <= 2) return labels.join(', ');
  return `${labels.slice(0, 2).join(', ')} +${labels.length - 2}`;
}

/** Selector de operación (Compra / Alquiler). En modo hero permite desmarcar al volver a pulsar. */
export function OperationFilter({ variant = 'default', onChange }: FilterProps) {
  const [searchParams, setSearchParams] = useSearchParams();
  const operationType = readOperationType(searchParams);
  const propertyTypes = readPropertyTypes(searchParams);

  const selectOperation = (operation: 'sale' | 'rent') => {
    const nextOperation = variant === 'hero' && operationType === operation ? null : operation;
    const next = new URLSearchParams(searchParams);
    if (nextOperation) next.set(OPERATION_PARAM, nextOperation);
    else next.delete(OPERATION_PARAM);
    setSearchParams(next);
    onChange?.({ operationType: nextOperation, propertyTypes });
  };

  const tabs = (
    <div
      className={variant === 'hero' ? 'hero-search__tabs' : 'operation-type-filter__tabs'}
      role="tablist"
      aria-label="Tipo de operación"
    >
      {OPERATIONS.map(({ value, label }) => (
        <button
          key={value}
          type="button"
          role="tab"
          aria-selected={operationType === value}
          className={operationType === value ? 'is-active' : ''}
          onClick={() => selectOperation(value)}
        >
          {label}
        </button>
      ))}
    </div>
  );

  if (variant === 'hero') {
    return (
      <div className="hero-search__segment hero-search__segment--operation">
        <span className="hero-search__eyebrow" aria-hidden="true">Compra o alquiler</span>
        {tabs}
      </div>
    );
  }

  return tabs;
}

/** Selector múltiple de tipologías de inmueble con menú desplegable. */
export function PropertyTypeFilter({ variant = 'default', onChange }: FilterProps) {
  const [searchParams, setSearchParams] = useSearchParams();
  const [isOpen, setIsOpen] = useState(false);
  const popoverRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const popoverId = useId();

  const operationType = readOperationType(searchParams);
  const propertyTypes = readPropertyTypes(searchParams);

  useEffect(() => {
    if (!isOpen) return undefined;
    const handlePointerDown = (event: PointerEvent) => {
      if (!popoverRef.current?.contains(event.target as Node)
        && !triggerRef.current?.contains(event.target as Node)) {
        setIsOpen(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setIsOpen(false);
        triggerRef.current?.focus();
      }
    };
    document.addEventListener('pointerdown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen]);

  const togglePropertyType = (propertyType: string) => {
    const nextTypes = propertyTypes.includes(propertyType)
      ? propertyTypes.filter((value) => value !== propertyType)
      : [...propertyTypes, propertyType];
    const next = new URLSearchParams(searchParams);
    next.delete(PROPERTY_TYPES_PARAM);
    nextTypes.forEach((value) => next.append(PROPERTY_TYPES_PARAM, value));
    setSearchParams(next);
    onChange?.({ operationType, propertyTypes: nextTypes });
  };

  const resetFilters = () => {
    const next = new URLSearchParams(searchParams);
    next.delete(OPERATION_PARAM);
    next.delete(PROPERTY_TYPES_PARAM);
    setSearchParams(next);
    onChange?.({ operationType: null, propertyTypes: [] });
  };

  const countSuffix = propertyTypes.length > 0 ? ` (${propertyTypes.length})` : '';
  const summary = summarizePropertyTypes(propertyTypes);

  return (
    <div
      className={variant === 'hero'
        ? 'hero-search__segment hero-search__segment--type'
        : 'operation-type-filter__popover-wrap'}
      ref={popoverRef}
    >
      <button
        ref={triggerRef}
        className={variant === 'hero' ? 'hero-search__trigger' : 'operation-type-filter__trigger'}
        type="button"
        aria-label={variant === 'hero' ? `Tipo de inmueble${countSuffix}` : undefined}
        aria-expanded={isOpen}
        aria-controls={popoverId}
        onClick={() => setIsOpen((open) => !open)}
      >
        {variant === 'hero' ? (
          <>
            <span className="hero-search__eyebrow" aria-hidden="true">Tipo de inmueble</span>
            <span
              className={`hero-search__value${propertyTypes.length > 0 ? ' is-filled' : ''}`}
              aria-hidden="true"
            >
              {summary}
            </span>
          </>
        ) : (
          `Tipo de inmueble${countSuffix}`
        )}
      </button>
      {isOpen && (
        <div
          id={popoverId}
          className={`operation-type-filter__popover${variant === 'hero' ? ' hero-search__popover' : ''}`}
          role="dialog"
          aria-label="Seleccionar tipos de inmueble"
        >
          <fieldset>
            <legend>Tipo de inmueble</legend>
            {PROPERTY_TYPES.map(({ value, label }) => (
              <label key={value}>
                <input
                  type="checkbox"
                  checked={propertyTypes.includes(value)}
                  onChange={() => togglePropertyType(value)}
                />
                {label}
              </label>
            ))}
          </fieldset>
          <button
            className="operation-type-filter__reset"
            type="button"
            onClick={resetFilters}
          >
            Limpiar filtros
          </button>
        </div>
      )}
    </div>
  );
}

function OperationAndTypeFilter({ onChange }: { onChange?: (filters: PropertyFilters) => void }) {
  return (
    <div className="operation-type-filter">
      <OperationFilter onChange={onChange} />
      <PropertyTypeFilter onChange={onChange} />
    </div>
  );
}

export default OperationAndTypeFilter;
