import { useContext, useEffect, useId, useRef, useState, type FormEvent } from 'react';
import { QueryClientContext } from '@tanstack/react-query';
import { apiFetch } from '../../api/client';
import {
  SAVED_SEARCHES_QUERY_KEY,
  extractSavedFilters,
  formatSavedSearchSummary,
} from '../../api/savedSearches';
import useSearchParams from '../../hooks/useSearchParams';
import type { LocationSuggestion } from './LocationSearchBar';

export const MAX_SAVED_SEARCH_NAME_LENGTH = 80;

type SaveSearchModalProps = {
  activeLocation?: LocationSuggestion | null;
  onClose: () => void;
};

export function validateSearchName(rawName: string): string | undefined {
  const trimmed = rawName.trim();
  if (trimmed.length === 0) {
    return 'Introduce un nombre para guardar la búsqueda.';
  }
  if (trimmed.length > MAX_SAVED_SEARCH_NAME_LENGTH) {
    return `El nombre no puede superar los ${MAX_SAVED_SEARCH_NAME_LENGTH} caracteres.`;
  }
  return undefined;
}

/** Modal para guardar la búsqueda actual del catálogo (US 1.8.2). */
function SaveSearchModal({ activeLocation = null, onClose }: SaveSearchModalProps) {
  const queryClient = useContext(QueryClientContext);
  const [searchParams] = useSearchParams();
  const [name, setName] = useState('');
  const [touched, setTouched] = useState(false);
  const [notificationsEnabled, setNotificationsEnabled] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [serverError, setServerError] = useState('');
  const [savedSuccess, setSavedSuccess] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const titleId = useId();
  const errorId = useId();

  const filters = extractSavedFilters(searchParams, activeLocation);
  const summary = formatSavedSearchSummary(filters);
  const nameError = validateSearchName(name);
  const showNameError = Boolean(nameError) && (touched || name.trim().length > MAX_SAVED_SEARCH_NAME_LENGTH);

  useEffect(() => {
    inputRef.current?.focus();
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onClose]);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setTouched(true);
    if (nameError || isSubmitting || savedSuccess) return;

    setIsSubmitting(true);
    setServerError('');
    try {
      const response = await apiFetch('/api/v1/saved-searches', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: name.trim(),
          filters,
          notifications_enabled: notificationsEnabled,
        }),
      });
      if (!response.ok) {
        const body = (await response.json().catch(() => null)) as { detail?: unknown } | null;
        const message = typeof body?.detail === 'string'
          ? body.detail
          : 'No se pudo guardar la búsqueda. Inténtalo de nuevo.';
        throw new Error(message);
      }
      setSavedSuccess(true);
      await queryClient?.invalidateQueries({ queryKey: SAVED_SEARCHES_QUERY_KEY });
    } catch (error) {
      setServerError(
        error instanceof Error ? error.message : 'No se pudo guardar la búsqueda. Inténtalo de nuevo.',
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="modal-backdrop" role="presentation" onClick={onClose}>
      <section
        className="modal save-search-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        onClick={(event) => event.stopPropagation()}
      >
        <div className="save-search-modal__header">
          <h2 id={titleId}>Guardar búsqueda</h2>
          <button
            type="button"
            className="auth-modal__close"
            aria-label="Cerrar"
            onClick={onClose}
          >
            ×
          </button>
        </div>

        <p className="save-search-modal__summary-label">Filtros que se guardarán:</p>
        <p className="save-search-modal__summary">{summary}</p>

        <form className="save-search-modal__form" onSubmit={handleSubmit} noValidate>
          <div className="property-form__field">
            <label htmlFor="save-search-name">Nombre de la búsqueda</label>
            <input
              ref={inputRef}
              id="save-search-name"
              name="name"
              type="text"
              placeholder="Ej. Pisos en Gràcia hasta 1.500 €"
              value={name}
              disabled={savedSuccess}
              aria-required="true"
              aria-invalid={showNameError}
              aria-describedby={showNameError ? errorId : undefined}
              onChange={(event) => {
                setName(event.target.value);
                setTouched(true);
                setServerError('');
              }}
              onBlur={() => setTouched(true)}
            />
            {showNameError && (
              <p id={errorId} className="property-form__error" role="alert">
                {nameError}
              </p>
            )}
          </div>

          <label className="save-search-modal__toggle">
            <input
              type="checkbox"
              checked={notificationsEnabled}
              disabled={savedSuccess}
              onChange={(event) => setNotificationsEnabled(event.target.checked)}
            />
            <span>Recibir avisos cuando se publiquen inmuebles nuevos</span>
          </label>

          {serverError && (
            <p className="property-form__server-error" role="alert">
              {serverError}
            </p>
          )}

          {savedSuccess && (
            <div className="property-form__success" role="status">
              <span>Búsqueda guardada correctamente.</span>
              <a className="save-search-modal__manage-link" href="/busquedas-guardadas">
                Ver búsquedas guardadas →
              </a>
            </div>
          )}

          <div className="modal__actions">
            <button type="button" className="modal__secondary" onClick={onClose}>
              {savedSuccess ? 'Cerrar' : 'Cancelar'}
            </button>
            {!savedSuccess && (
              <button
                type="submit"
                className="create-property__submit"
                disabled={Boolean(nameError) || isSubmitting}
              >
                {isSubmitting ? 'Guardando…' : 'Guardar'}
              </button>
            )}
          </div>
        </form>
      </section>
    </div>
  );
}

export default SaveSearchModal;
