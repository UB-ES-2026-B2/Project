import { useEffect, useState } from 'react';
import PropertyCard, { PropertyCardSkeleton, type Property } from '../../components/catalog/PropertyCard';
import useProperties from '../../components/catalog/useProperties.js';
import SiteFooter from '../../components/landing/SiteFooter.jsx';
import SiteHeader from '../../components/landing/SiteHeader.jsx';
import AuthModal from '../AuthModal.jsx';
import NumericFilterDropdown, { readNumericFilters } from '../components/filters/NumericFilterDropdown';
import OperationAndTypeFilter, { readCatalogFilters } from '../components/filters/OperationAndTypeFilter';
import SortSelect, { readSort } from '../components/filters/SortSelect';
import LocationSearchBar, { type LocationSuggestion } from '../components/search/LocationSearchBar';
import SaveSearchModal from '../components/search/SaveSearchModal';
import { useAuth } from '../context/AuthContext';
import useSearchParams from '../hooks/useSearchParams';
import { saveRecentSearch } from '../utils/recentActivity';

function CatalogPage() {
  const { isAuthenticated } = useAuth();
  const [location, setLocation] = useState<LocationSuggestion | null>(null);
  const [searchParams] = useSearchParams();
  const filters = readCatalogFilters(searchParams);
  const { properties: rawProperties, isLoading } = useProperties(
    location?.id ?? null,
    filters.operationType,
    filters.propertyTypes,
    { sort: readSort(searchParams), ...readNumericFilters(searchParams) },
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
      <main id="inicio" className="catalog-page">
        <section className="page-hero" aria-labelledby="featured-title">
          <div className="page-hero__inner">
            <p className="page-hero__eyebrow">ENCUENTRA TU LUGAR · BARCELONA</p>
            <h1 id="featured-title" className="page-hero__title">
              Anuncios destacados
            </h1>
            <p className="page-hero__subtitle">
              Espacios seleccionados para ayudarte a dar el siguiente paso.
            </p>
          </div>
        </section>

        <section
          id="destacados"
          className="home-content home-section catalog-page__section"
          aria-labelledby="featured-title"
          aria-busy={isLoading}
        >
          <div className="catalog-controls">
            <LocationSearchBar onLocationChange={setLocation} />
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
                <PropertyCard
                  key={property.id}
                  property={property}
                  isAuthenticated={isAuthenticated}
                  onRequireAuth={() => setIsAuthModalOpen(true)}
                />
              ))}
            </div>
          )}

          {!isLoading && properties.length === 0 && location && (
            <p className="catalog-empty" role="status">
              No hay inmuebles disponibles en {location.name} por ahora.
            </p>
          )}

          {!isLoading && properties.length === 0 && !location && (
            <div className="home-empty-state">
              <h3>Aún no hay anuncios disponibles</h3>
              <p>Vuelve pronto para descubrir nuevos espacios.</p>
            </div>
          )}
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
