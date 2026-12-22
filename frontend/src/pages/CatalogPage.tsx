import { useEffect, useState } from 'react';
import PropertyCard, { PropertyCardSkeleton, type Property } from '../../components/catalog/PropertyCard';
import useProperties from '../../components/catalog/useProperties.js';
import PropertyMapView from '../components/map/PropertyMapView';
import SiteFooter from '../../components/landing/SiteFooter.jsx';
import SiteHeader from '../../components/landing/SiteHeader.jsx';
import AuthModal from '../AuthModal.jsx';
import NumericFilterDropdown, { readNumericFilters } from '../components/filters/NumericFilterDropdown';
import OperationAndTypeFilter, { readCatalogFilters } from '../components/filters/OperationAndTypeFilter';
import SortSelect, { readSort } from '../components/filters/SortSelect';
import LocationSearchBar, { type LocationSuggestion } from '../components/search/LocationSearchBar';
import SaveSearchModal from '../components/search/SaveSearchModal';
import { useAuth } from '../context/AuthContext';
import { bboxParam, type MapBounds } from '../hooks/useMapBoundsSync';
import useSearchParams from '../hooks/useSearchParams';
import { saveRecentSearch } from '../utils/recentActivity';

function CatalogPage() {
  const { isAuthenticated } = useAuth();
  const [location, setLocation] = useState<LocationSuggestion | null>(null);
  // US 3.2.2: zona del mapa que filtra el listado (null = sin filtro) y tarjeta resaltada.
  const [mapBbox, setMapBbox] = useState<string | null>(null);
  const [hoveredPropertyId, setHoveredPropertyId] = useState<string | null>(null);
  const [searchParams] = useSearchParams();
  const filters = readCatalogFilters(searchParams);
  const numericFilters = readNumericFilters(searchParams);
  const mapFilterParams = new URLSearchParams();
  if (filters.operationType) mapFilterParams.set('operation_type', filters.operationType);
  filters.propertyTypes.forEach((propertyType) => mapFilterParams.append('property_types', propertyType));
  Object.entries(numericFilters).forEach(([name, value]) => mapFilterParams.set(name, value));
  const { properties: rawProperties, isLoading } = useProperties(
    location?.id ?? null,
    filters.operationType,
    filters.propertyTypes,
    { sort: readSort(searchParams), ...numericFilters, ...(mapBbox ? { bbox: mapBbox } : {}) },
  );
  const properties = rawProperties as Property[];
  const [isAuthModalOpen, setIsAuthModalOpen] = useState(false);
  const [authModalCopy, setAuthModalCopy] = useState<{ title: string; description: string } | null>(null);
  const [isSaveModalOpen, setIsSaveModalOpen] = useState(false);

  useEffect(() => {
    saveRecentSearch(searchParams);
  }, [searchParams]);

  return (
    <>
      <SiteHeader />
      <main id="inicio" className="catalog-page catalog-page--split">
        <section className="catalog-filterbar" aria-label="Filtros de anuncios">
          <div className="catalog-filterbar__search">
            <LocationSearchBar onLocationChange={setLocation} />
          </div>
          <div className="catalog-filterbar__filters">
            <div className="catalog-toolbar">
              <OperationAndTypeFilter />
              <NumericFilterDropdown />
              <SortSelect />
              <button
                type="button"
                className="save-search-trigger"
                onClick={() => {
                  if (isAuthenticated) {
                    setIsSaveModalOpen(true);
                  } else {
                    setAuthModalCopy({
                      title: 'Inicia sesión para guardar búsquedas',
                      description: 'Puedes crear una cuenta o iniciar sesión para guardar esta búsqueda y recibir avisos de novedades.',
                    });
                    setIsAuthModalOpen(true);
                  }
                }}
              >
                Guardar búsqueda
              </button>
            </div>
          </div>
        </section>

        <section
          id="destacados"
          className="catalog-split-view"
          aria-busy={isLoading}
        >
          <section className="catalog-results" aria-labelledby="featured-title">
            <header className="catalog-results__header">
              <h1 id="featured-title">Anuncios destacados</h1>
              <p>Espacios seleccionados para ayudarte a encontrar tu lugar.</p>
            </header>

            {mapBbox && (
              <div className="catalog-map-filter" role="status">
                <span>Mostrando solo la zona visible del mapa.</span>
                <button type="button" onClick={() => setMapBbox(null)}>Ver todos</button>
              </div>
            )}

            {isLoading && (
              <div className="home-listing-grid">
                {Array.from({ length: 3 }, (_, index) => (
                  <PropertyCardSkeleton key={index} />
                ))}
              </div>
            )}

            {!isLoading && properties.length > 0 && (
              <div className="home-listing-grid">
                {properties.map((property) => (
                  <div
                    key={property.id}
                    className={`catalog-card${String(property.id) === hoveredPropertyId ? ' is-hovered' : ''}`}
                    onMouseEnter={() => setHoveredPropertyId(String(property.id))}
                    onMouseLeave={() => setHoveredPropertyId(null)}
                  >
                    <PropertyCard
                      property={property}
                      isAuthenticated={isAuthenticated}
                      onRequireAuth={() => setIsAuthModalOpen(true)}
                    />
                  </div>
                ))}
              </div>
            )}

            {!isLoading && properties.length === 0 && mapBbox && (
              <p className="catalog-empty" role="status">
                No hay inmuebles en esta zona del mapa. Aléjalo o pulsa «Ver todos».
              </p>
            )}

            {!isLoading && properties.length === 0 && !mapBbox && location && (
              <p className="catalog-empty" role="status">
                No hay inmuebles disponibles en {location.name} por ahora.
              </p>
            )}

            {!isLoading && properties.length === 0 && !mapBbox && !location && (
              <div className="home-empty-state">
                <h3>Aún no hay anuncios disponibles</h3>
                <p>Vuelve pronto para descubrir nuevos espacios.</p>
              </div>
            )}
          </section>

          <aside className="catalog-map-pane" aria-label="Mapa de inmuebles">
            <PropertyMapView
              locationId={location?.id ?? null}
              filterQuery={mapFilterParams.toString()}
              isAuthenticated={isAuthenticated}
              onRequireAuth={() => setIsAuthModalOpen(true)}
              onBoundsChange={(bounds: MapBounds) => setMapBbox(bboxParam(bounds))}
              hoveredPropertyId={hoveredPropertyId}
              onHoverProperty={setHoveredPropertyId}
              showBreadcrumbs
            />
          </aside>
        </section>
      </main>
      <SiteFooter />
      {isAuthModalOpen && (
        <AuthModal
          title={authModalCopy?.title}
          description={authModalCopy?.description}
          onClose={() => {
            setIsAuthModalOpen(false);
            setAuthModalCopy(null);
          }}
        />
      )}
      {isSaveModalOpen && (
        <SaveSearchModal
          activeLocation={location}
          onClose={() => setIsSaveModalOpen(false)}
        />
      )}
    </>
  );
}

export default CatalogPage;
