import { useState } from 'react';
import useRevealOnScroll from '../../src/hooks/useRevealOnScroll.ts';
import FavoriteButton from '../catalog/FavoriteButton';
import useProperties from '../catalog/useProperties.js';

const PLACEHOLDER_IMAGE = '/assets/property-placeholder.webp';

function formatCounterNumber(value) {
  return String(value).padStart(2, '0');
}

function NewestBarcelonaCarousel({ isAuthenticated = true }) {
  const { properties, isLoading } = useProperties(null, 4, [], { sort: 'newest' });
  const [stepIndex, setStepIndex] = useState(0);
  const [failedImages, setFailedImages] = useState({});
  const { ref, isVisible } = useRevealOnScroll();

  const safeIndex = properties.length > 0 ? Math.min(stepIndex, properties.length - 1) : 0;
  const current = properties[safeIndex] ?? null;
  const totalLabel = formatCounterNumber(properties.length);
  const currentLabel = formatCounterNumber(safeIndex + 1);

  return (
    <section
      ref={ref}
      id="novedades"
      className={`home-section how-carousel newest-carousel reveal-section${isVisible ? ' is-revealed' : ''}`}
      aria-labelledby="newest-title"
      aria-busy={isLoading}
    >
      <div className="newest-carousel__header reveal-item">
        <div>
          <p className="how-carousel__eyebrow">RECIÉN PUBLICADOS EN BARCELONA</p>
          <h2 id="newest-title" className="how-carousel__display newest-carousel__display">
            Novedades en Barcelona
          </h2>
        </div>
        <a className="newest-carousel__all-link" href="/anuncios?sort=newest">
          Ver todo el catálogo <span aria-hidden="true">→</span>
        </a>
      </div>

      {isLoading && (
        <div className="how-carousel__grid newest-carousel__skeleton" aria-label="Cargando novedades">
          <div className="how-carousel__media property-card__skeleton-image" />
          <div className="how-carousel__body">
            <span className="property-card__skeleton-line property-card__skeleton-line--location" />
            <span className="property-card__skeleton-line property-card__skeleton-line--price" />
            <span className="property-card__skeleton-line property-card__skeleton-line--title" />
            <span className="property-card__skeleton-line property-card__skeleton-line--features" />
          </div>
        </div>
      )}

      {!isLoading && !current && (
        <div className="home-empty-state reveal-item">
          <h3>Todavía no hay novedades publicadas</h3>
          <p>Explora el catálogo completo para descubrir todos los espacios disponibles en Barcelona.</p>
          <a className="button button--accent" href="/anuncios">Explorar anuncios</a>
        </div>
      )}

      {!isLoading && current && (
        <div className="how-carousel__grid">
          <div className="how-carousel__media newest-carousel__media reveal-media">
            {properties.map((item, index) => {
              const itemId = String(item.id);
              const src = failedImages[itemId] || !item.images?.[0]
                ? PLACEHOLDER_IMAGE
                : item.images[0];
              return (
                <img
                  key={itemId}
                  src={src}
                  alt={`${item.title} en ${item.location || 'Barcelona'}`}
                  className={`how-carousel__image${index === safeIndex ? ' is-visible' : ''}`}
                  aria-hidden={index !== safeIndex}
                  onError={() => {
                    setFailedImages((prev) => (prev[itemId] ? prev : { ...prev, [itemId]: true }));
                  }}
                />
              );
            })}
            <span className="newest-carousel__badge">
              {current.previousPrice !== undefined && current.previousPrice > current.price
                ? 'Bajada de precio'
                : 'Recién publicado'}
            </span>
            <FavoriteButton
              propertyId={current.id}
              isFavorite={Boolean(current.isFavorite)}
              isAuthenticated={isAuthenticated}
            />
          </div>

          <div className="how-carousel__body reveal-item">
            <div className="how-carousel__copy">
              <p className="how-carousel__eyebrow">{current.location || 'Barcelona'}</p>
              <p className="newest-carousel__price">
                {Number(current.price).toLocaleString('es-ES')} €
                {current.previousPrice !== undefined && current.previousPrice > current.price && (
                  <del className="newest-carousel__previous-price">
                    {Number(current.previousPrice).toLocaleString('es-ES')} €
                  </del>
                )}
              </p>
              <h3 className="how-carousel__step-title newest-carousel__title">{current.title}</h3>
              <ul className="newest-carousel__specs" aria-label="Características principales">
                {current.bedrooms !== undefined && <li>{current.bedrooms} hab.</li>}
                {current.bathrooms !== undefined && <li>{current.bathrooms} baños</li>}
                {current.area > 0 && <li>{current.area} m²</li>}
              </ul>
              <div className="newest-carousel__actions">
                <a className="newest-carousel__detail-link" href={`/inmueble/${current.id}`}>
                  Ver inmueble <span aria-hidden="true">→</span>
                </a>
              </div>
            </div>

            <div className="how-carousel__controls">
              <button
                type="button"
                className="how-carousel__arrow"
                aria-label="Novedad anterior"
                disabled={safeIndex === 0}
                onClick={() => setStepIndex((index) => Math.max(0, index - 1))}
              >
                <span aria-hidden="true">←</span>
              </button>
              <button
                type="button"
                className="how-carousel__arrow"
                aria-label="Novedad siguiente"
                disabled={safeIndex === properties.length - 1}
                onClick={() => setStepIndex((index) => Math.min(properties.length - 1, index + 1))}
              >
                <span aria-hidden="true">→</span>
              </button>
              <span className="how-carousel__counter" aria-live="polite">
                {currentLabel} / {totalLabel}
              </span>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}

export default NewestBarcelonaCarousel;
