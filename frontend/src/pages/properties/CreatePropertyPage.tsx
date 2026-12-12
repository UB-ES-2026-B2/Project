import { useCallback, useEffect, useRef, useState } from 'react';
import type { ChangeEvent, FormEvent } from 'react';
import SiteFooter from '../../../components/landing/SiteFooter';
import SiteHeader from '../../../components/landing/SiteHeader';
import LocationSearchBar, { type LocationSuggestion } from '../../components/search/LocationSearchBar';
import { apiFetch } from '../../api/client';
import PropertyImageManager, {
  ACCEPTED_TYPES,
  fileError,
  MAX_IMAGES,
} from '../../components/property/PropertyImageManager';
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
  address: string;
  locationId: string;
  description: string;
};

type PropertyFormErrors = Partial<Record<keyof PropertyFormValues, string>>;
type PropertyField = keyof PropertyFormValues;

const OPERATIONS = [
  { value: 'venta', apiValue: 'sale', label: 'Venta' },
  { value: 'alquiler', apiValue: 'rent', label: 'Alquiler' },
];

const SPACE_TYPES = [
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
  address: '',
  locationId: '',
  description: '',
};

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

  return errors;
}

function CreatePropertyPage({ onNavigate = navigateTo }: CreatePropertyPageProps) {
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
    && values.address.trim(),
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

  const handleLocationChange = (location: LocationSuggestion | null) => {
    setValues((current) => ({
      ...current,
      locationId: location?.id ?? '',
    }));
    setTouched((current) => ({ ...current, locationId: true }));
    setServerError('');
    setSuccessMessage('');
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
          price: Number(values.price),
          bedrooms: 0,
          bathrooms: 0,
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
                  onChange={handleChange('spaceType')}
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

              <div className="property-form__field property-form__field--full">
                <LocationSearchBar
                  onLocationChange={handleLocationChange}
                  ariaInvalid={Boolean(visibleError('locationId'))}
                  ariaDescribedBy={visibleError('locationId') ? 'property-location-error' : undefined}
                  onBlur={() => setTouched((current) => ({ ...current, locationId: true }))}
                />
                {visibleError('locationId') && (
                  <p id="property-location-error" className="property-form__error">
                    {visibleError('locationId')}
                  </p>
                )}
              </div>

              <div className="property-form__field property-form__field--full">
                <label htmlFor="property-address">Dirección</label>
                <input
                  id="property-address"
                  name="address"
                  type="text"
                  autoComplete="street-address"
                  maxLength={160}
                  value={values.address}
                  aria-required="true"
                  aria-invalid={Boolean(visibleError('address'))}
                  aria-describedby={visibleError('address') ? 'property-address-error' : undefined}
                  onChange={handleChange('address')}
                  onBlur={() => setTouched((current) => ({ ...current, address: true }))}
                />
                {visibleError('address') && (
                  <p id="property-address-error" className="property-form__error">
                    {visibleError('address')}
                  </p>
                )}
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
                price={Number(values.price)}
                surface={Number(values.surface)}
                address={values.address.trim()}
                description={values.description}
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
