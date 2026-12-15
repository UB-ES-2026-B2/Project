import { useEffect, useState, type MouseEvent } from 'react';
import FavoriteButton from '../../../components/catalog/FavoriteButton';

type MapPropertyPopupProps = {
  propertyId: string;
  title: string;
  price: number;
  thumbnailUrl: string | null;
  isAuthenticated: boolean;
  onRequireAuth?: () => void;
  onClose: () => void;
};

type PropertySummary = {
  id: number;
  title: string;
  price: number;
  surface_m2: number;
  rooms: number;
  bathrooms: number;
  thumbnail_url: string | null;
  is_active: boolean;
};

function isPropertySummary(value: unknown, propertyId: string): value is PropertySummary {
  if (!value || typeof value !== 'object') return false;
  const summary = value as Record<string, unknown>;
  return summary.id === Number(propertyId)
    && Number.isInteger(summary.id)
    && typeof summary.title === 'string'
    && Number.isFinite(summary.price)
    && Number.isFinite(summary.surface_m2)
    && Number.isFinite(summary.rooms)
    && Number.isFinite(summary.bathrooms)
    && (typeof summary.thumbnail_url === 'string' || summary.thumbnail_url === null)
    && typeof summary.is_active === 'boolean';
}

function formatPrice(price: number) {
  return `${price.toLocaleString('es-ES')} €`;
}

function MapPropertyPopup({
  propertyId,
  title,
  price,
  thumbnailUrl,
  isAuthenticated,
  onRequireAuth,
  onClose,
}: MapPropertyPopupProps) {
  const [summary, setSummary] = useState<PropertySummary | null>(null);
  const [hasError, setHasError] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    let active = true;

    async function loadSummary() {
      try {
        const response = await fetch(
          `/api/v1/properties/${encodeURIComponent(propertyId)}/summary`,
          { signal: controller.signal },
        );
        if (!response.ok) throw new Error('No se pudo cargar el resumen del inmueble.');

        const payload: unknown = await response.json();
        if (!isPropertySummary(payload, propertyId)) {
          throw new Error('La respuesta del resumen no es válida.');
        }
        if (active) setSummary(payload);
      } catch {
        if (active && !controller.signal.aborted) setHasError(true);
      }
    }

    void loadSummary();
    return () => {
      active = false;
      controller.abort();
    };
  }, [propertyId]);

  const stopMapClick = (event: MouseEvent<HTMLElement>) => event.stopPropagation();
  const displayedTitle = summary?.title ?? title;
  const displayedPrice = summary?.price ?? price;
  const displayedThumbnail = summary?.thumbnail_url ?? thumbnailUrl;

  return (
    <article
      className="map-property-popup"
      aria-label={`Resumen de ${displayedTitle}`}
      onClick={stopMapClick}
    >
      <header className="map-property-popup__header">
        <h2>Resumen del inmueble</h2>
        <button
          className="map-property-popup__close"
          type="button"
          aria-label="Cerrar resumen"
          onClick={(event) => {
            event.stopPropagation();
            onClose();
          }}
        >
          ×
        </button>
      </header>
      {summary ? (
        <>
          {displayedThumbnail && (
            <img className="map-property-popup__image" src={displayedThumbnail} alt="" />
          )}
          <div className="map-property-popup__content">
            {!summary.is_active && (
              <p className="map-property-popup__unavailable">Anuncio no disponible</p>
            )}
            <h3>{displayedTitle}</h3>
            <p className="map-property-popup__price">{formatPrice(displayedPrice)}</p>
            <ul aria-label="Características">
              <li>{summary.rooms} hab.</li>
              <li>{summary.bathrooms} baños</li>
              <li>{summary.surface_m2} m²</li>
            </ul>
          </div>
        </>
      ) : hasError ? (
        <div className="map-property-popup__content">
          <h3>{title}</h3>
          <p className="map-property-popup__price">{formatPrice(price)}</p>
          <p className="map-property-popup__error" role="alert">
            No se pudo cargar el resumen del inmueble.
          </p>
        </div>
      ) : (
        <div className="map-property-popup__content" aria-busy="true">
          <div className="map-property-popup__skeleton map-property-popup__skeleton--image" />
          <span className="map-property-popup__skeleton map-property-popup__skeleton--title" />
          <span className="map-property-popup__skeleton map-property-popup__skeleton--price" />
        </div>
      )}
      <div className="map-property-popup__actions">
        <FavoriteButton
          propertyId={propertyId}
          isFavorite={false}
          isAuthenticated={isAuthenticated}
          onRequireAuth={onRequireAuth}
        />
        <a className="map-property-popup__details" href={`/inmueble/${encodeURIComponent(propertyId)}`}>
          Ver inmueble
        </a>
      </div>
    </article>
  );
}

export default MapPropertyPopup;
