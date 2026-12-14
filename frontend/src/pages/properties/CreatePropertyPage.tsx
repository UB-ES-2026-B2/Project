import { useCallback, useEffect, useRef, useState } from 'react';
import type { ChangeEvent, FormEvent } from 'react';
import SiteFooter from '../../../components/landing/SiteFooter';
import SiteHeader from '../../../components/landing/SiteHeader';
import type { GarageLevel, PropertyFloor, PropertyType } from '../../../components/catalog/PropertyCard';
import LocationSearchBar, {
  type LocationSearchSelectionCommand,
  type LocationSuggestion,
} from '../../components/search/LocationSearchBar';
import { apiFetch } from '../../api/client';
import PropertyImageManager, {
  ACCEPTED_TYPES,
  fileError,
  MAX_IMAGES,
} from '../../components/property/PropertyImageManager';
import PropertyAddressPinPicker, {
  type PropertyCoordinates,
} from '../../components/property/PropertyAddressPinPicker';
import { useAuth } from '../../context/AuthContext';
import { getPreviousPage } from '../../utils/previousPage';
import PropertyFormPreview from './PropertyFormPreview';

const REDIRECT_DELAY_MS = 1800;
const navigateTo = (path: string) => window.location.assign(path);

type CreatePropertyPageProps = {
  onNavigate?: (path: string) => void;
};

type PropertyFormValues = {
  operation: string;
  spaceType: string;
  price: string;
  surface: string;
  bedrooms: string;
  bathrooms: string;
  floor: string;
  parkingSpaces: string;
  garageLevel: string;
  address: string;
  locationId: string;
  description: string;
};

type PropertyFormErrors = Partial<Record<keyof PropertyFormValues, string>>;
type PropertyField = keyof PropertyFormValues;
type LocationLookupFeedback = {
  message: string;
  isError: boolean;
};

const OPERATIONS = [
  { value: 'venta', apiValue: 'sale', label: 'Venta' },
  { value: 'alquiler', apiValue: 'rent', label: 'Alquiler' },
];

const SPACE_TYPES: { value: string; apiValue: PropertyType; label: string }[] = [
  { value: 'piso', apiValue: 'flat', label: 'Piso' },
  { value: 'casa', apiValue: 'house', label: 'Casa' },
  { value: 'local', apiValue: 'local', label: 'Local' },
  { value: 'oficina', apiValue: 'office', label: 'Oficina' },
  { value: 'garaje', apiValue: 'garage', label: 'Garaje' },
  { value: 'trastero', apiValue: 'storage', label: 'Trastero' },
];

const INITIAL_VALUES: PropertyFormValues = {
  operation: '',
  spaceType: '',
  price: '',
  surface: '',
  bedrooms: '',
  bathrooms: '',
  floor: '',
  parkingSpaces: '',
  garageLevel: '',
  address: '',
  locationId: '',
  description: '',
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

function isValidCount(value: string, minimum: number, maximum = 50): boolean {
  const count = Number(value);
  return value.trim() !== '' && Number.isInteger(count) && count >= minimum && count <= maximum;
}

function validate(values: PropertyFormValues): PropertyFormErrors {
  const errors: PropertyFormErrors = {};
  const price = Number(values.price);
  const surface = Number(values.surface);
  const locationId = Number(values.locationId);
  const address = values.address.trim();

  if (!OPERATIONS.some(({ value }) => value === values.operation)) {
    errors.operation = 'Selecciona el tipo de operación.';
  }
  if (!SPACE_TYPES.some(({ value }) => value === values.spaceType)) {
    errors.spaceType = 'Selecciona el tipo de espacio.';
  }
  if (!values.price.trim() || !Number.isFinite(price) || price <= 0) {
    errors.price = 'Introduce un precio mayor que cero.';
  }
  if (!values.surface.trim() || !Number.isInteger(surface) || surface <= 0) {
    errors.surface = 'Introduce una superficie entera mayor que cero.';
  }
  if (!Number.isInteger(locationId) || locationId <= 0) {
    errors.locationId = 'Selecciona una ubicación de la lista.';
  }
  if (address.length < 5 || address.length > 160) {
    errors.address = 'Introduce una dirección de entre 5 y 160 caracteres.';
  }
  if (!values.description.trim()) errors.description = 'Introduce una descripción.';

  if (values.spaceType === 'piso' || values.spaceType === 'casa') {
    if (!isValidCount(values.bedrooms, 0)) {
      errors.bedrooms = 'Introduce entre 0 y 50 habitaciones.';
    }
    if (!isValidCount(values.bathrooms, 0)) {
      errors.bathrooms = 'Introduce entre 0 y 50 baños.';
    }
  } else if (values.spaceType === 'oficina' && values.bathrooms.trim()) {
    if (!isValidCount(values.bathrooms, 0)) {
      errors.bathrooms = 'Introduce entre 0 y 50 baños.';
    }
  }

  if (values.spaceType === 'piso' && !FLOORS.some(({ value }) => value === values.floor)) {
    errors.floor = 'Selecciona la planta del piso.';
  }
  if (values.spaceType === 'garaje') {
    if (!isValidCount(values.parkingSpaces, 1)) {
      errors.parkingSpaces = 'Introduce entre 1 y 50 plazas.';
    }
    if (!GARAGE_LEVELS.some(({ value }) => value === values.garageLevel)) {
      errors.garageLevel = 'Selecciona el nivel del garaje.';
    }
  }

  return errors;
}

function isLocationSuggestion(value: unknown): value is LocationSuggestion {
  if (typeof value !== 'object' || value === null) return false;
  const item = value as Record<string, unknown>;
  return typeof item.id === 'string'
    && typeof item.name === 'string'
    && (item.type === 'city' || item.type === 'neighborhood' || item.type === 'postal_code');
}

function normalizeLocationName(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function matchLocationCandidate(
  candidate: string,
  suggestions: LocationSuggestion[],
): LocationSuggestion | undefined {
  const normalizedCandidate = normalizeLocationName(candidate);
  return suggestions.find((suggestion) => (
    normalizeLocationName(suggestion.name) === normalizedCandidate
  )) ?? suggestions.find((suggestion) => {
    const normalizedName = normalizeLocationName(suggestion.name);
    return normalizedName.includes(normalizedCandidate)
      || normalizedCandidate.includes(normalizedName);
  });
}

function CreatePropertyPage({
  onNavigate = navigateTo,
}: CreatePropertyPageProps) {
  const { isAuthenticated } = useAuth();
  const [returnPath] = useState(getPreviousPage);
  const photoInputRef = useRef<HTMLInputElement>(null);
  const [values, setValues] = useState(INITIAL_VALUES);
  const [touched, setTouched] = useState<Partial<Record<PropertyField, boolean>>>({});
  const [activeTab, setActiveTab] = useState<'edit' | 'preview'>('edit');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [serverError, setServerError] = useState('');
  const [successMessage, setSuccessMessage] = useState('');
  const [createdId, setCreatedId] = useState<number | null>(null);
  const [coordinates, setCoordinates] = useState<PropertyCoordinates | null>(null);
  const [locationSelectionCommand, setLocationSelectionCommand] = useState<LocationSearchSelectionCommand | null>(null);
  const [locationLookupFeedback, setLocationLookupFeedback] = useState<LocationLookupFeedback | null>(null);
  const locationLookupController = useRef<AbortController | null>(null);
  const locationSelectionRevision = useRef(0);
  const [selectedFiles, setSelectedFiles] = useState<File[]>([]);
  const [photoErrors, setPhotoErrors] = useState<string[]>([]);
  const [initialPhotoUploadSuccess, setInitialPhotoUploadSuccess] = useState<boolean | null>(null);
  const errors = validate(values);
  const isValid = Object.keys(errors).length === 0;

  useEffect(() => {
    if (!successMessage || (selectedFiles.length > 0 && initialPhotoUploadSuccess !== true)) {
      return undefined;
    }
    const timeoutId = window.setTimeout(() => onNavigate(returnPath), REDIRECT_DELAY_MS);
    return () => window.clearTimeout(timeoutId);
  }, [initialPhotoUploadSuccess, onNavigate, returnPath, selectedFiles.length, successMessage]);

  useEffect(() => () => locationLookupController.current?.abort(), []);

  const isPreviewable = Boolean(
    values.operation
    && values.spaceType
    && values.price.trim()
    && Number.isFinite(Number(values.price))
    && Number(values.price) > 0
    && values.surface.trim()
    && Number.isInteger(Number(values.surface))
    && Number(values.surface) > 0
    && Number.isInteger(Number(values.locationId))
    && Number(values.locationId) > 0
    && values.address.trim()
    && (
      ['piso', 'casa'].includes(values.spaceType)
        ? !errors.bedrooms && !errors.bathrooms
          && (values.spaceType !== 'piso' || !errors.floor)
        : values.spaceType === 'garaje'
          ? !errors.parkingSpaces && !errors.garageLevel
          : values.spaceType === 'oficina'
            ? !errors.bathrooms
            : Boolean(values.spaceType)
    ),
  );

  const updateField = (field: PropertyField, value: string) => {
    setValues((current) => ({ ...current, [field]: value }));
    setTouched((current) => ({ ...current, [field]: true }));
    setServerError('');
    setSuccessMessage('');
  };

  const handleChange = (field: PropertyField) => (
    event: ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>,
  ) => updateField(field, event.target.value);

  const handlePhotoSelection = (event: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(event.target.files ?? []);
    event.target.value = '';
    const problems: string[] = [];
    const valid = files.filter((file) => {
      const problem = fileError(file);
      if (problem) problems.push(problem);
      return !problem;
    });
    const availableSlots = MAX_IMAGES - selectedFiles.length;
    if (valid.length > availableSlots) {
      problems.push(`Un anuncio admite como máximo ${MAX_IMAGES} fotos.`);
    }
    setPhotoErrors(problems);
    setSelectedFiles((current) => [...current, ...valid.slice(0, availableSlots)]);
  };

  const removeSelectedFile = (index: number) => {
    setSelectedFiles((current) => current.filter((_, fileIndex) => fileIndex !== index));
  };

  const handleInitialFilesUploaded = useCallback((success: boolean) => {
    setInitialPhotoUploadSuccess(success);
  }, []);

  const handleSpaceTypeChange = (event: ChangeEvent<HTMLSelectElement>) => {
    setValues((current) => ({
      ...current,
      spaceType: event.target.value,
      bedrooms: '',
      bathrooms: '',
      floor: '',
      parkingSpaces: '',
      garageLevel: '',
    }));
    setTouched((current) => ({
      ...current,
      bedrooms: false,
      bathrooms: false,
      floor: false,
      parkingSpaces: false,
      garageLevel: false,
      spaceType: true,
    }));
    setServerError('');
    setSuccessMessage('');
  };

  const handleAddressChange = (address: string) => {
    locationLookupController.current?.abort();
    locationLookupController.current = null;
    setLocationLookupFeedback(null);
    updateField('address', address);
    setCoordinates(null);
  };

  const applyLocationChange = (location: LocationSuggestion | null) => {
    setValues((current) => ({
      ...current,
      locationId: location?.id ?? '',
    }));
    setTouched((current) => ({ ...current, locationId: true }));
    setServerError('');
    setSuccessMessage('');
  };

  const handleLocationChange = (location: LocationSuggestion | null) => {
    locationLookupController.current?.abort();
    locationLookupController.current = null;
    setLocationLookupFeedback(null);
    applyLocationChange(location);
  };

  const handleLocationSearchInput = () => {
    if (!locationLookupController.current) return;
    locationLookupController.current.abort();
    locationLookupController.current = null;
    setLocationLookupFeedback(null);
  };

  const handlePinLocationCandidates = async (candidates: string[]) => {
    locationLookupController.current?.abort();
    const controller = new AbortController();
    locationLookupController.current = controller;
    setLocationSelectionCommand({
      revision: ++locationSelectionRevision.current,
      location: null,
    });
    applyLocationChange(null);
    setLocationLookupFeedback({ message: 'Buscando una ubicación conocida…', isError: false });

    try {
      for (const candidate of [...new Set(candidates.map((value) => value.trim()).filter((value) => value.length >= 3))]) {
        if (controller.signal.aborted) return;
        const response = await fetch(
          `/api/v1/locations/suggest?q=${encodeURIComponent(candidate)}`,
          { signal: controller.signal },
        );
        if (controller.signal.aborted) return;
        if (!response.ok) throw new Error('No se pudieron consultar las ubicaciones.');
        const payload: unknown = await response.json();
        if (controller.signal.aborted) return;
        if (!Array.isArray(payload)) throw new Error('La respuesta de ubicaciones no es válida.');
        const location = matchLocationCandidate(candidate, payload.filter(isLocationSuggestion));
        if (!location) continue;
        if (controller.signal.aborted) return;

        setLocationSelectionCommand({
          revision: ++locationSelectionRevision.current,
          location,
        });
        applyLocationChange(location);
        setLocationLookupFeedback({
          message: `Ubicación seleccionada automáticamente: ${location.name}.`,
          isError: false,
        });
        return;
      }

      if (!controller.signal.aborted) {
        setLocationLookupFeedback({
          message: 'No encontramos una ubicación conocida para este pin. Selecciónala manualmente.',
          isError: false,
        });
      }
    } catch (error) {
      if (!(error instanceof Error && error.name === 'AbortError')) {
        setLocationLookupFeedback({
          message: 'No se pudo asociar el pin a una ubicación. Selecciónala manualmente.',
          isError: true,
        });
      }
    } finally {
      if (locationLookupController.current === controller) locationLookupController.current = null;
    }
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (isSubmitting) return;

    const selectedOperation = OPERATIONS.find(({ value }) => value === values.operation);
    const selectedSpaceType = SPACE_TYPES.find(({ value }) => value === values.spaceType);
    if (!selectedOperation || !selectedSpaceType) {
      setTouched((current) => ({ ...current, operation: true, spaceType: true }));
      return;
    }
    if (!isValid) return;

    const typeAttributes: Record<string, number | string> = {};
    if (values.spaceType === 'piso' || values.spaceType === 'casa') {
      typeAttributes.bedrooms = Number(values.bedrooms);
      typeAttributes.bathrooms = Number(values.bathrooms);
    }
    if (values.spaceType === 'piso') typeAttributes.floor = values.floor;
    if (values.spaceType === 'garaje') {
      typeAttributes.parking_spaces = Number(values.parkingSpaces);
      typeAttributes.garage_level = values.garageLevel;
    }
    if (values.spaceType === 'oficina' && values.bathrooms.trim()) {
      typeAttributes.bathrooms = Number(values.bathrooms);
    }

    setIsSubmitting(true);
    setServerError('');
    setSuccessMessage('');
    try {
      const response = await apiFetch('/api/v1/properties', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: `${selectedSpaceType.label} en ${selectedOperation.label.toLowerCase()}`,
          location_id: Number(values.locationId),
          operation_type: selectedOperation.apiValue,
          property_type: selectedSpaceType.apiValue,
          description: values.description.trim(),
          address: values.address.trim(),
          latitude: coordinates?.latitude ?? null,
          longitude: coordinates?.longitude ?? null,
          price: Number(values.price),
          ...typeAttributes,
          area: Number(values.surface),
          image_url: null,
        }),
      });

      if (!response.ok) {
        throw new Error(
          response.status === 401
            ? 'Tu sesión ha caducado. Inicia sesión de nuevo para publicar el anuncio.'
            : 'No se pudo publicar el anuncio. Inténtalo de nuevo.',
        );
      }

      const created = typeof response.json === 'function'
        ? await response.json().catch(() => null)
        : null;
      if (created && typeof created.id === 'number') setCreatedId(created.id);
      setSuccessMessage('Tu anuncio se ha publicado correctamente.');
    } catch (error) {
      setServerError(
        error instanceof Error ? error.message : 'No se pudo publicar el anuncio. Inténtalo de nuevo.',
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const visibleError = (field: PropertyField) => (
    touched[field] ? errors[field] : undefined
  );

  if (!isAuthenticated) {
    return (
      <>
        <SiteHeader />
        <main className="create-property-page">
          <section className="page-hero" aria-labelledby="create-property-title">
            <div className="page-hero__inner">
              <p className="page-hero__eyebrow">PUBLICA TU INMUEBLE</p>
              <h1 id="create-property-title" className="page-hero__title">
                Inicia sesión para publicar
              </h1>
              <p className="page-hero__subtitle">
                Necesitas una cuenta para crear y publicar un anuncio.
              </p>
            </div>
          </section>
          <div className="create-property-page__body">
            <section className="create-property-card create-property-card--auth">
              <p>Accede a tu cuenta de Llar y publica tu espacio en Barcelona en unos minutos.</p>
              <a className="create-property__submit" href="/login">Iniciar sesión</a>
            </section>
          </div>
        </main>
        <SiteFooter />
      </>
    );
  }

  const selectedOperation = OPERATIONS.find(({ value }) => value === values.operation);
  const selectedSpaceType = SPACE_TYPES.find(({ value }) => value === values.spaceType);

  return (
    <>
      <SiteHeader />
      <main className="create-property-page">
        <section className="page-hero" aria-labelledby="create-property-title">
          <div className="page-hero__inner">
            <p className="page-hero__eyebrow">PUBLICA TU INMUEBLE</p>
            <h1 id="create-property-title" className="page-hero__title">Crea tu anuncio</h1>
            <p className="page-hero__subtitle">
              Cuéntanos qué espacio ofreces y cómo pueden encontrarlo.
            </p>
          </div>
        </section>

        <div className="create-property-page__body">
          <div className="create-property-card">
          <div className="property-form__tabs" role="tablist" aria-label="Formulario del anuncio">
            <button
              id="property-edit-tab"
              type="button"
              role="tab"
              aria-selected={activeTab === 'edit'}
              aria-controls="property-edit-panel"
              onClick={() => setActiveTab('edit')}
            >
              Modo Edición
            </button>
            <button
              id="property-preview-tab"
              type="button"
              role="tab"
              aria-selected={activeTab === 'preview'}
              aria-controls="property-preview-panel"
              onClick={() => setActiveTab('preview')}
            >
              Modo Vista Previa
            </button>
          </div>

          {activeTab === 'edit' ? (
            <form
              id="property-edit-panel"
              className="property-form"
              role="tabpanel"
              aria-labelledby="property-edit-tab"
              onSubmit={handleSubmit}
              noValidate
            >
              <div className="property-form__field">
                <label htmlFor="property-operation">Operación</label>
                <select
                  id="property-operation"
                  name="operation"
                  value={values.operation}
                  aria-required="true"
                  aria-invalid={Boolean(visibleError('operation'))}
                  aria-describedby={visibleError('operation') ? 'property-operation-error' : undefined}
                  onChange={handleChange('operation')}
                  onBlur={() => setTouched((current) => ({ ...current, operation: true }))}
                >
                  <option value="">Selecciona una operación</option>
                  {OPERATIONS.map(({ value, label }) => (
                    <option key={value} value={value}>{label}</option>
                  ))}
                </select>
                {visibleError('operation') && (
                  <p id="property-operation-error" className="property-form__error">
                    {visibleError('operation')}
                  </p>
                )}
              </div>

              <div className="property-form__field">
                <label htmlFor="property-space-type">Tipo de espacio</label>
                <select
                  id="property-space-type"
                  name="spaceType"
                  value={values.spaceType}
                  aria-required="true"
                  aria-invalid={Boolean(visibleError('spaceType'))}
                  aria-describedby={visibleError('spaceType') ? 'property-space-type-error' : undefined}
                  onChange={handleSpaceTypeChange}
                  onBlur={() => setTouched((current) => ({ ...current, spaceType: true }))}
                >
                  <option value="">Selecciona un tipo de espacio</option>
                  {SPACE_TYPES.map(({ value, label }) => (
                    <option key={value} value={value}>{label}</option>
                  ))}
                </select>
                {visibleError('spaceType') && (
                  <p id="property-space-type-error" className="property-form__error">
                    {visibleError('spaceType')}
                  </p>
                )}
              </div>

              <div className="property-form__field">
                <label htmlFor="property-price">Precio (€)</label>
                <input
                  id="property-price"
                  name="price"
                  type="number"
                  min="0.01"
                  step="0.01"
                  value={values.price}
                  aria-required="true"
                  aria-invalid={Boolean(visibleError('price'))}
                  aria-describedby={visibleError('price') ? 'property-price-error' : undefined}
                  onChange={handleChange('price')}
                  onBlur={() => setTouched((current) => ({ ...current, price: true }))}
                />
                {visibleError('price') && (
                  <p id="property-price-error" className="property-form__error">
                    {visibleError('price')}
                  </p>
                )}
              </div>

              <div className="property-form__field">
                <label htmlFor="property-surface">Superficie (m²)</label>
                <input
                  id="property-surface"
                  name="surface"
                  type="number"
                  min="1"
                  step="1"
                  value={values.surface}
                  aria-required="true"
                  aria-invalid={Boolean(visibleError('surface'))}
                  aria-describedby={visibleError('surface') ? 'property-surface-error' : undefined}
                  onChange={handleChange('surface')}
                  onBlur={() => setTouched((current) => ({ ...current, surface: true }))}
                />
                {visibleError('surface') && (
                  <p id="property-surface-error" className="property-form__error">
                    {visibleError('surface')}
                  </p>
                )}
              </div>

              {(values.spaceType === 'piso' || values.spaceType === 'casa') && (
                <>
                  <div className="property-form__field">
                    <label htmlFor="property-bedrooms">Habitaciones</label>
                    <input
                      id="property-bedrooms"
                      name="bedrooms"
                      type="number"
                      min="0"
                      max="50"
                      step="1"
                      value={values.bedrooms}
                      aria-required="true"
                      aria-invalid={Boolean(visibleError('bedrooms'))}
                      aria-describedby={visibleError('bedrooms') ? 'property-bedrooms-error' : undefined}
                      onChange={handleChange('bedrooms')}
                      onBlur={() => setTouched((current) => ({ ...current, bedrooms: true }))}
                    />
                    {visibleError('bedrooms') && (
                      <p id="property-bedrooms-error" className="property-form__error">
                        {visibleError('bedrooms')}
                      </p>
                    )}
                  </div>
                  <div className="property-form__field">
                    <label htmlFor="property-bathrooms">Baños</label>
                    <input
                      id="property-bathrooms"
                      name="bathrooms"
                      type="number"
                      min="0"
                      max="50"
                      step="1"
                      value={values.bathrooms}
                      aria-required="true"
                      aria-invalid={Boolean(visibleError('bathrooms'))}
                      aria-describedby={visibleError('bathrooms') ? 'property-bathrooms-error' : undefined}
                      onChange={handleChange('bathrooms')}
                      onBlur={() => setTouched((current) => ({ ...current, bathrooms: true }))}
                    />
                    {visibleError('bathrooms') && (
                      <p id="property-bathrooms-error" className="property-form__error">
                        {visibleError('bathrooms')}
                      </p>
                    )}
                  </div>
                </>
              )}

              {values.spaceType === 'piso' && (
                <div className="property-form__field">
                  <label htmlFor="property-floor">Planta</label>
                  <select
                    id="property-floor"
                    name="floor"
                    value={values.floor}
                    aria-required="true"
                    aria-invalid={Boolean(visibleError('floor'))}
                    aria-describedby={visibleError('floor') ? 'property-floor-error' : undefined}
                    onChange={handleChange('floor')}
                    onBlur={() => setTouched((current) => ({ ...current, floor: true }))}
                  >
                    <option value="">Selecciona la planta</option>
                    {FLOORS.map(({ value, label }) => (
                      <option key={value} value={value}>{label}</option>
                    ))}
                  </select>
                  {visibleError('floor') && (
                    <p id="property-floor-error" className="property-form__error">
                      {visibleError('floor')}
                    </p>
                  )}
                </div>
              )}

              {values.spaceType === 'garaje' && (
                <>
                  <div className="property-form__field">
                    <label htmlFor="property-parking-spaces">Plazas</label>
                    <input
                      id="property-parking-spaces"
                      name="parkingSpaces"
                      type="number"
                      min="1"
                      max="50"
                      step="1"
                      value={values.parkingSpaces}
                      aria-required="true"
                      aria-invalid={Boolean(visibleError('parkingSpaces'))}
                      aria-describedby={visibleError('parkingSpaces') ? 'property-parking-spaces-error' : undefined}
                      onChange={handleChange('parkingSpaces')}
                      onBlur={() => setTouched((current) => ({ ...current, parkingSpaces: true }))}
                    />
                    {visibleError('parkingSpaces') && (
                      <p id="property-parking-spaces-error" className="property-form__error">
                        {visibleError('parkingSpaces')}
                      </p>
                    )}
                  </div>
                  <div className="property-form__field">
                    <label htmlFor="property-garage-level">Nivel</label>
                    <select
                      id="property-garage-level"
                      name="garageLevel"
                      value={values.garageLevel}
                      aria-required="true"
                      aria-invalid={Boolean(visibleError('garageLevel'))}
                      aria-describedby={visibleError('garageLevel') ? 'property-garage-level-error' : undefined}
                      onChange={handleChange('garageLevel')}
                      onBlur={() => setTouched((current) => ({ ...current, garageLevel: true }))}
                    >
                      <option value="">Selecciona el nivel</option>
                      {GARAGE_LEVELS.map(({ value, label }) => (
                        <option key={value} value={value}>{label}</option>
                      ))}
                    </select>
                    {visibleError('garageLevel') && (
                      <p id="property-garage-level-error" className="property-form__error">
                        {visibleError('garageLevel')}
                      </p>
                    )}
                  </div>
                </>
              )}

              {values.spaceType === 'oficina' && (
                <div className="property-form__field">
                  <label htmlFor="property-bathrooms">Baños (opcional)</label>
                  <input
                    id="property-bathrooms"
                    name="bathrooms"
                    type="number"
                    min="0"
                    max="50"
                    step="1"
                    value={values.bathrooms}
                    aria-invalid={Boolean(visibleError('bathrooms'))}
                    aria-describedby={visibleError('bathrooms') ? 'property-bathrooms-error' : undefined}
                    onChange={handleChange('bathrooms')}
                    onBlur={() => setTouched((current) => ({ ...current, bathrooms: true }))}
                  />
                  {visibleError('bathrooms') && (
                    <p id="property-bathrooms-error" className="property-form__error">
                      {visibleError('bathrooms')}
                    </p>
                  )}
                </div>
              )}

              <div className="property-form__field property-form__field--full">
                <LocationSearchBar
                  onLocationChange={handleLocationChange}
                  onSearchInput={handleLocationSearchInput}
                  selectionCommand={locationSelectionCommand}
                  ariaInvalid={Boolean(visibleError('locationId'))}
                  ariaDescribedBy={visibleError('locationId') ? 'property-location-error' : undefined}
                  onBlur={() => setTouched((current) => ({ ...current, locationId: true }))}
                />
                {locationLookupFeedback && (
                  <p
                    className={`location-search__status${locationLookupFeedback.isError ? ' location-search__status--error' : ''}`}
                    role={locationLookupFeedback.isError ? 'alert' : 'status'}
                  >
                    {locationLookupFeedback.message}
                  </p>
                )}
                {visibleError('locationId') && (
                  <p id="property-location-error" className="property-form__error">
                    {visibleError('locationId')}
                  </p>
                )}
              </div>

              <div className="property-form__field property-form__field--full">
                <PropertyAddressPinPicker
                  inputId="property-address"
                  address={values.address}
                  coordinates={coordinates}
                  addressError={visibleError('address')}
                  addressDescribedBy={visibleError('address') ? 'property-address-error' : undefined}
                  onAddressChange={handleAddressChange}
                  onCoordinatesChange={setCoordinates}
                  onLocationCandidates={(candidates) => void handlePinLocationCandidates(candidates)}
                />
              </div>

              <div className="property-form__field property-form__field--full">
                <label htmlFor="property-description">Descripción</label>
                <textarea
                  id="property-description"
                  name="description"
                  rows={5}
                  maxLength={10_000}
                  value={values.description}
                  aria-required="true"
                  aria-invalid={Boolean(visibleError('description'))}
                  aria-describedby={visibleError('description') ? 'property-description-error' : undefined}
                  onChange={handleChange('description')}
                  onBlur={() => setTouched((current) => ({ ...current, description: true }))}
                />
                {visibleError('description') && (
                  <p id="property-description-error" className="property-form__error">
                    {visibleError('description')}
                  </p>
                )}
              </div>

              {createdId === null ? (
                <section className="image-manager" aria-labelledby="create-photo-title">
                  <h2 id="create-photo-title">Fotos del anuncio</h2>
                  <p className="image-manager__hint">
                    JPG, PNG o WebP de hasta 5 MB. Puedes añadir hasta {MAX_IMAGES} fotos.
                  </p>
                  <div className="image-manager__dropzone">
                    <p>Selecciona las fotos que quieres publicar con el anuncio</p>
                    <button
                      type="button"
                      className="image-manager__pick"
                      onClick={() => photoInputRef.current?.click()}
                    >
                      Elegir fotos
                    </button>
                    <input
                      ref={photoInputRef}
                      type="file"
                      accept={ACCEPTED_TYPES.join(',')}
                      multiple
                      hidden
                      aria-label="Seleccionar fotos del anuncio"
                      onChange={handlePhotoSelection}
                    />
                  </div>
                  {photoErrors.length > 0 && (
                    <ul className="image-manager__errors" role="alert">
                      {photoErrors.map((error, index) => <li key={`${error}-${index}`}>{error}</li>)}
                    </ul>
                  )}
                  {selectedFiles.length > 0 && (
                    <ul className="image-manager__selected" aria-label="Fotos seleccionadas">
                      {selectedFiles.map((file, index) => (
                        <li key={`${file.name}-${file.lastModified}-${index}`}>
                          <span>{file.name}</span>
                          <button
                            type="button"
                            aria-label={`Quitar ${file.name}`}
                            onClick={() => removeSelectedFile(index)}
                          >
                            Quitar
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                </section>
              ) : (
                <PropertyImageManager
                  propertyId={createdId}
                  initialFiles={selectedFiles}
                  onInitialFilesUploaded={handleInitialFilesUploaded}
                />
              )}

              {serverError && <p className="property-form__server-error" role="alert">{serverError}</p>}
              {successMessage && (
                <div className="property-form__success" role="status">
                  <div className="property-form__success-body">
                    <span className="property-form__success-icon" aria-hidden="true">✓</span>
                    <div>
                      <strong>{successMessage}</strong>
                      <p>
                        {initialPhotoUploadSuccess === false
                          ? 'El anuncio está publicado, pero revisa los errores al subir las fotos.'
                          : 'Volverás a la pantalla anterior en unos instantes.'}
                      </p>
                    </div>
                  </div>
                  <a className="property-form__success-link" href={returnPath}>Volver ahora →</a>
                </div>
              )}
              <button
                className="create-property__submit property-form__submit"
                type="submit"
                disabled={!isValid || isSubmitting || Boolean(successMessage)}
              >
                {isSubmitting ? 'Publicando…' : 'Publicar anuncio'}
              </button>
            </form>
          ) : (
            <div
              id="property-preview-panel"
              role="tabpanel"
              aria-labelledby="property-preview-tab"
            >
              <PropertyFormPreview
                isPreviewable={isPreviewable}
                operationLabel={selectedOperation?.label ?? ''}
                spaceTypeLabel={selectedSpaceType?.label ?? 'Inmueble'}
                propertyType={selectedSpaceType?.apiValue}
                price={Number(values.price)}
                surface={Number(values.surface)}
                address={values.address.trim()}
                description={values.description}
                bedrooms={values.bedrooms ? Number(values.bedrooms) : undefined}
                bathrooms={values.bathrooms ? Number(values.bathrooms) : undefined}
                floor={FLOORS.find(({ value }) => value === values.floor)?.value}
                parkingSpaces={values.parkingSpaces ? Number(values.parkingSpaces) : undefined}
                garageLevel={GARAGE_LEVELS.find(({ value }) => value === values.garageLevel)?.value}
              />
            </div>
          )}
          </div>
        </div>
      </main>
      <SiteFooter />
    </>
  );
}

export default CreatePropertyPage;
