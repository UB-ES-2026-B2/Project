import { useState } from 'react';
import useRevealOnScroll from '../../src/hooks/useRevealOnScroll.ts';
import {
  clearRecentProperties,
  clearRecentSearches,
  getRecentProperties,
  getRecentSearches,
} from '../../src/utils/recentActivity';

const PLACEHOLDER_IMAGE = '/assets/property-placeholder.webp';

function RecentActivitySection() {
  const [recentSearches, setRecentSearches] = useState(() => getRecentSearches());
  const [recentProperties, setRecentProperties] = useState(() => getRecentProperties());
  const [failedImages, setFailedImages] = useState({});
  const { ref, isVisible } = useRevealOnScroll();

  const handleClearSearches = () => {
    clearRecentSearches();
    setRecentSearches([]);
  };

  const handleClearProperties = () => {
    clearRecentProperties();
    setRecentProperties([]);
  };

  return (
    <section
      ref={ref}
      id="actividad"
      className={`recent-activity reveal-section${isVisible ? ' is-revealed' : ''}`}
      aria-labelledby="recent-activity-title"
    >
      <div className="recent-activity__inner">
        <div className="recent-activity__header reveal-item">
          <div>
            <p className="recent-activity__eyebrow">RETOMA TU ACTIVIDAD</p>
            <h2 id="recent-activity-title" className="recent-activity__title">
              Vuelve donde lo dejaste
            </h2>
          </div>
          <p className="recent-activity__subtitle">
            Tus búsquedas recientes y los últimos inmuebles que has consultado se guardan en este navegador para retomarlos en un clic.
          </p>
        </div>

        <div className="recent-activity__columns">
          <div className="recent-activity__panel reveal-item">
            <div className="recent-activity__panel-header">
              <h3>Tus últimas búsquedas</h3>
              {recentSearches.length > 0 && (
                <button
                  type="button"
                  className="recent-activity__clear"
                  aria-label="Limpiar búsquedas recientes"
                  onClick={handleClearSearches}
                >
                  Limpiar
                </button>
              )}
            </div>

            {recentSearches.length === 0 ? (
              <div className="recent-activity__empty">
                <p>Cuando busques por zona, tipo o presupuesto en el catálogo, guardaremos aquí tus accesos directos.</p>
                <a className="recent-activity__empty-link" href="/anuncios">
                  Explorar anuncios <span aria-hidden="true">→</span>
                </a>
              </div>
            ) : (
              <ul className="recent-searches__list" aria-label="Búsquedas recientes">
                {recentSearches.map((search) => (
                  <li key={search.id}>
                    <a className="recent-search-chip" href={`/anuncios${search.queryString}`}>
                      <span>{search.label}</span>
                      <span className="recent-search-chip__arrow" aria-hidden="true">↗</span>
                    </a>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="recent-activity__panel reveal-media">
            <div className="recent-activity__panel-header">
              <h3>Vistos recientemente</h3>
              {recentProperties.length > 0 && (
                <button
                  type="button"
                  className="recent-activity__clear"
                  aria-label="Limpiar inmuebles vistos recientemente"
                  onClick={handleClearProperties}
                >
                  Limpiar
                </button>
              )}
            </div>

            {recentProperties.length === 0 ? (
              <div className="recent-activity__empty">
                <p>Todavía no has visitado ninguna ficha en este dispositivo. Abre cualquier inmueble para tenerlo siempre a mano.</p>
                <a className="recent-activity__empty-link" href="#novedades">
                  Ver novedades en Barcelona <span aria-hidden="true">↓</span>
                </a>
              </div>
            ) : (
              <ul className="recent-views__grid" aria-label="Inmuebles vistos recientemente">
                {recentProperties.map((property) => {
                  const src = failedImages[property.id] || !property.imageUrl
                    ? PLACEHOLDER_IMAGE
                    : property.imageUrl;
                  return (
                    <li key={property.id}>
                      <a className="recent-view-card" href={`/inmueble/${property.id}`}>
                        <img
                          className="recent-view-card__image"
                          src={src}
                          alt={property.title}
                          onError={() => {
                            setFailedImages((prev) => (
                              prev[property.id] ? prev : { ...prev, [property.id]: true }
                            ));
                          }}
                        />
                        <div className="recent-view-card__body">
                          <span className="recent-view-card__location">
                            {property.location || 'Barcelona'}
                          </span>
                          <strong className="recent-view-card__title">{property.title}</strong>
                          <span className="recent-view-card__meta">
                            {Number(property.price).toLocaleString('es-ES')} €
                            {property.bedrooms !== undefined ? ` · ${property.bedrooms} hab.` : ''}
                            {property.area ? ` · ${property.area} m²` : ''}
                          </span>
                        </div>
                      </a>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}

export default RecentActivitySection;
