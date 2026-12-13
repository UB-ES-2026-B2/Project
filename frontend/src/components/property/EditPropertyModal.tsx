import { useEffect, useRef, useState, type FormEvent } from 'react';
import { apiFetch } from '../../api/client';
import type {
  GarageLevel,
  PropertyFloor,
  PropertyType,
} from '../../../components/catalog/PropertyCard';
import PropertyImageManager from './PropertyImageManager';

/** Anuncio tal y como lo devuelve `GET /api/v1/properties/mine`. */
export type OwnProperty = {
  id: number;
  title: string;
  location: string;
  price: number;
  previous_price: number | null;
  property_type: PropertyType | null;
  bedrooms: number | null;
  bathrooms: number | null;
  floor: string | null;
  parking_spaces: number | null;
  garage_level: string | null;
  area: number;
  image_url: string | null;
  is_active: boolean;
};

type EditPropertyModalProps = {
  property: OwnProperty;
  onClose: () => void;
  onSaved: (property: OwnProperty) => void;
};

type FormValues = {
  title: string;
  price: string;
  area: string;
  bedrooms: string;
  bathrooms: string;
  floor: string;
  parkingSpaces: string;
  garageLevel: string;
};

const FLOORS: { value: PropertyFloor; label: string }[] = [
  { value: 'ground', label: 'Bajo' },
  { value: '1', label: 'Planta 1' },
  { value: '2', label: 'Planta 2' },
  { value: 'attic', label: 'Ático' },
];

const GARAGE_LEVELS: { value: GarageLevel; label: string }[] = [
  { value: 'basement_1', label: 'Sótano -1' },
  { value: 'street', label: 'A pie de calle' },
];

export function validateEdit(
  values: FormValues,
  propertyType: PropertyType | null = 'house',
): Partial<Record<keyof FormValues, string>> {
  const errors: Partial<Record<keyof FormValues, string>> = {};
  const title = values.title.trim();
  if (title.length < 5 || title.length > 120) errors.title = 'El título debe tener entre 5 y 120 caracteres.';
  const price = Number(values.price);
  if (!values.price.trim() || !Number.isFinite(price) || price <= 0) errors.price = 'Introduce un precio mayor que cero.';
  const area = Number(values.area);
  if (!Number.isInteger(area) || area <= 0) errors.area = 'Introduce una superficie entera mayor que cero.';
  const isResidential = !propertyType || propertyType === 'flat' || propertyType === 'house';
  const fieldsToValidate = isResidential
    ? ['bedrooms', 'bathrooms'] as const
    : propertyType === 'office'
      ? ['bathrooms'] as const
      : [];
  for (const field of fieldsToValidate) {
    if (field === 'bathrooms' && propertyType === 'office' && !values.bathrooms.trim()) continue;
    const value = Number(values[field]);
    if (!Number.isInteger(value) || value < 0 || value > 50) errors[field] = 'Introduce un número entre 0 y 50.';
  }
  if (propertyType === 'flat' && !FLOORS.some(({ value }) => value === values.floor)) {
    errors.floor = 'Selecciona la planta del piso.';
  }
  if (propertyType === 'garage') {
    const parkingSpaces = Number(values.parkingSpaces);
    if (
      !values.parkingSpaces.trim()
      || !Number.isInteger(parkingSpaces)
      || parkingSpaces < 1
      || parkingSpaces > 50
    ) {
      errors.parkingSpaces = 'Introduce entre 1 y 50 plazas.';
    }
    if (!GARAGE_LEVELS.some(({ value }) => value === values.garageLevel)) {
      errors.garageLevel = 'Selecciona el nivel del garaje.';
    }
  }
  return errors;
}

/** Diálogo para editar un anuncio propio (US 6.3.2), con sus fotos (US 6.2.2). */
function EditPropertyModal({ property, onClose, onSaved }: EditPropertyModalProps) {
  const dialogRef = useRef<HTMLDivElement>(null);
  const [values, setValues] = useState<FormValues>({
    title: property.title,
    price: String(property.price),
    area: String(property.area),
    bedrooms: property.bedrooms === null ? '' : String(property.bedrooms),
    bathrooms: property.bathrooms === null ? '' : String(property.bathrooms),
    floor: property.floor ?? '',
    parkingSpaces: property.parking_spaces === null ? '' : String(property.parking_spaces),
    garageLevel: property.garage_level ?? '',
  });
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState('');
  const errors = validateEdit(values, property.property_type);
  const isValid = Object.keys(errors).length === 0;

  useEffect(() => {
    dialogRef.current?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const field = (name: keyof FormValues, label: string, type = 'number') => (
    <div className="property-form__field">
      <label htmlFor={`edit-${name}`}>{label}</label>
      <input
        id={`edit-${name}`}
        type={type}
        value={values[name]}
        aria-invalid={Boolean(errors[name])}
        aria-describedby={errors[name] ? `edit-${name}-error` : undefined}
        onChange={(event) => setValues((current) => ({ ...current, [name]: event.target.value }))}
      />
      {errors[name] && <p id={`edit-${name}-error`} className="property-form__error">{errors[name]}</p>}
    </div>
  );

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!isValid || isSaving) return;
    setIsSaving(true);
    setError('');
    try {
      const response = await apiFetch(`/api/v1/properties/${property.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: values.title.trim(),
          price: Number(values.price),
          area: Number(values.area),
          ...(!property.property_type || property.property_type === 'flat' || property.property_type === 'house'
            ? {
              bedrooms: Number(values.bedrooms),
              bathrooms: Number(values.bathrooms),
              ...(property.property_type === 'flat' ? { floor: values.floor } : {}),
            }
            : property.property_type === 'garage'
              ? {
                parking_spaces: Number(values.parkingSpaces),
                garage_level: values.garageLevel,
              }
              : property.property_type === 'office'
                ? { bathrooms: values.bathrooms.trim() ? Number(values.bathrooms) : null }
                : {}),
        }),
      });
      if (!response.ok) throw new Error();
      onSaved((await response.json()) as OwnProperty);
    } catch {
      setError('No se pudieron guardar los cambios. Inténtalo de nuevo.');
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="modal-backdrop" role="presentation" onClick={onClose}>
      <div
        ref={dialogRef}
        className="modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="edit-property-title"
        tabIndex={-1}
        onClick={(event) => event.stopPropagation()}
      >
        <h2 id="edit-property-title">Editar anuncio</h2>
        <form className="property-form" onSubmit={handleSubmit} noValidate>
          {field('title', 'Título', 'text')}
          {field('price', 'Precio (€)')}
          {field('area', 'Superficie (m²)')}
          {(!property.property_type || property.property_type === 'flat' || property.property_type === 'house') && (
            <>
              {field('bedrooms', 'Habitaciones')}
              {field('bathrooms', 'Baños')}
            </>
          )}
          {property.property_type === 'flat' && (
            <div className="property-form__field">
              <label htmlFor="edit-floor">Planta</label>
              <select
                id="edit-floor"
                value={values.floor}
                aria-invalid={Boolean(errors.floor)}
                aria-describedby={errors.floor ? 'edit-floor-error' : undefined}
                onChange={(event) => setValues((current) => ({ ...current, floor: event.target.value }))}
              >
                <option value="">Selecciona la planta</option>
                {FLOORS.map(({ value, label }) => (
                  <option key={value} value={value}>{label}</option>
                ))}
              </select>
              {errors.floor && <p id="edit-floor-error" className="property-form__error">{errors.floor}</p>}
            </div>
          )}
          {property.property_type === 'office' && field('bathrooms', 'Baños (opcional)')}
          {property.property_type === 'garage' && (
            <>
              {field('parkingSpaces', 'Plazas')}
              <div className="property-form__field">
                <label htmlFor="edit-garage-level">Nivel</label>
                <select
                  id="edit-garage-level"
                  value={values.garageLevel}
                  aria-invalid={Boolean(errors.garageLevel)}
                  aria-describedby={errors.garageLevel ? 'edit-garage-level-error' : undefined}
                  onChange={(event) => setValues((current) => ({ ...current, garageLevel: event.target.value }))}
                >
                  <option value="">Selecciona el nivel</option>
                  {GARAGE_LEVELS.map(({ value, label }) => (
                    <option key={value} value={value}>{label}</option>
                  ))}
                </select>
                {errors.garageLevel && (
                  <p id="edit-garage-level-error" className="property-form__error">{errors.garageLevel}</p>
                )}
              </div>
            </>
          )}
          {error && <p className="property-form__server-error" role="alert">{error}</p>}
          <div className="modal__actions">
            <button type="button" className="modal__secondary" onClick={onClose}>Cancelar</button>
            <button type="submit" className="create-property__submit" disabled={!isValid || isSaving}>
              {isSaving ? 'Guardando…' : 'Guardar cambios'}
            </button>
          </div>
        </form>
        <PropertyImageManager propertyId={property.id} />
      </div>
    </div>
  );
}

export default EditPropertyModal;
