import { useState } from 'react';
import PropertyCard, { PropertyCardSkeleton } from '../../components/catalog/PropertyCard.tsx';
import useProperties from '../../components/catalog/useProperties.js';
import HowItWorks from '../../components/landing/HowItWorks.jsx';
import SiteFooter from '../../components/landing/SiteFooter.jsx';
import SiteHeader from '../../components/landing/SiteHeader.jsx';
import SpaceTypeGrid from '../../components/landing/SpaceTypeGrid.jsx';
import LocationSearchBar from '../components/search/LocationSearchBar.tsx';
import SaveSearchModal from '../components/search/SaveSearchModal.tsx';
import { useAuth } from '../context/AuthContext.tsx';
import AuthModal from '../AuthModal.jsx';
import OperationAndTypeFilter from '../components/filters/OperationAndTypeFilter.tsx';
import useSearchParams from '../hooks/useSearchParams.ts';
import SortSelect, { readSort } from '../components/filters/SortSelect.tsx';
import NumericFilterDropdown, { readNumericFilters } from '../components/filters/NumericFilterDropdown.tsx';

function HomePage() {
  const { isAuthenticated } = useAuth();

  if (isAuthenticated) return <AuthenticatedHomePage />;

  return <PublicHomePage />;
}

function getPropertyFilters(searchParams) {
  const operationParam = searchParams.get('operation_type');
  return {
    operationType: operationParam === 'sale' || operationParam === 'rent'
      ? operationParam
      : null,
    propertyTypes: searchParams.getAll('property_types'),
  };
}

function CatalogToolbarControls({ onSaveSearch }) {
  return (
    <div className="catalog-toolbar">
      <OperationAndTypeFilter />
      <NumericFilterDropdown />
      <SortSelect />
      <button
        type="button"
        className="save-search-trigger"
        onClick={onSaveSearch}
      >
        Guardar búsqueda
      </button>
    </div>
  );
}

function PublicHomePage() {
  const { isAuthenticated } = useAuth();
  // US 1.3.2: la ubicación elegida en el buscador filtra los anuncios (location_id).
  const [location, setLocation] = useState(null);
  const [searchParams] = useSearchParams();
  const filters = getPropertyFilters(searchParams);
  const { properties, isLoading } = useProperties(
    location?.id ?? null,
    filters.operationType,
    filters.propertyTypes,
    { sort: readSort(searchParams), ...readNumericFilters(searchParams) },
  );
  const [isAuthModalOpen, setIsAuthModalOpen] = useState(false);
  const [authModalCopy, setAuthModalCopy] = useState(null);

  return (
    <>
      <a className="skip-link" href="#destacados">Saltar a los anuncios</a>
      <SiteHeader />
      <main id="inicio">
        <section className="home-hero" aria-labelledby="home-hero-title">
          <div className="home-hero__inner">
            <p className="home-hero__eyebrow">HOGARES Y ESPACIOS EN BARCELONA</p>
            <h1 id="home-hero-title" className="home-hero__title">
              Encuentra el espacio donde empieza tu próximo capítulo
            </h1>
            <p className="home-hero__subtitle">
              Explora hogares y espacios para vivir, trabajar y emprender.
            </p>
            <a className="button button--accent home-hero__button" href="#destacados">
              Ver anuncios
              <span aria-hidden="true">→</span>
            </a>
            <p className="home-hero__note">Un lugar para cada plan, en Barcelona y alrededores.</p>
          </div>
        </section>

        <div className="home-content">
          <SpaceTypeGrid />

          <section
            id="destacados"
            className="home-section"
            aria-labelledby="featured-title"
            aria-busy={isLoading}
          >
            <div className="home-section__header">
              <div>
                <p className="home-section__eyebrow">ENCUENTRA TU LUGAR</p>
                <h2 id="featured-title" className="home-section__title">
                  Anuncios destacados
                </h2>
              </div>
              <p className="home-section__description">
                Espacios seleccionados para ayudarte a dar el siguiente paso.
              </p>
            </div>

            <LocationSearchBar onLocationChange={setLocation} />
            <CatalogToolbarControls
              onSaveSearch={() => {
                setAuthModalCopy({
                  title: 'Inicia sesión para guardar búsquedas',
                  description: 'Puedes crear una cuenta o iniciar sesión para guardar esta búsqueda y recibir avisos de novedades.',
                });
                setIsAuthModalOpen(true);
              }}
            />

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

          <HowItWorks />
        </div>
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
    </>
  );
}

function AuthenticatedHomePage() {
  const { user } = useAuth();
  const [location, setLocation] = useState(null);
  const [searchParams] = useSearchParams();
  const filters = getPropertyFilters(searchParams);
  const { properties, isLoading } = useProperties(
    location?.id ?? null,
    filters.operationType,
    filters.propertyTypes,
    { sort: readSort(searchParams), ...readNumericFilters(searchParams) },
  );
  const recommendedProperties = properties;
  const displayName = user?.full_name || user?.email || 'tu cuenta';
  const [isSaveModalOpen, setIsSaveModalOpen] = useState(false);

  return (
    <>
      <a className="skip-link" href="#destacados">Saltar a los anuncios recomendados</a>
      <SiteHeader />
      <main id="inicio" className="personal-home">
        <section className="personal-home__intro" aria-labelledby="personal-home-title">
          <p className="home-section__eyebrow">TU ESPACIO EN LLAR</p>
          <h1 id="personal-home-title">Hola, {displayName}</h1>
          <p>Encuentra nuevos espacios y vuelve rápidamente a los anuncios que te interesan.</p>
        </section>

        <div className="home-content personal-home__content">
          <section
            id="destacados"
            className="home-section personal-home__section"
            aria-labelledby="recommended-title"
            aria-busy={isLoading}
          >
            <div className="home-section__header">
              <div>
                <p className="home-section__eyebrow">PARA TI</p>
                <h2 id="recommended-title" className="home-section__title">
                  Anuncios recomendados
                </h2>
              </div>
              <p className="home-section__description">
                Espacios seleccionados para ayudarte a encontrar tu próximo lugar.
              </p>
            </div>
            <LocationSearchBar onLocationChange={setLocation} />
            <CatalogToolbarControls onSaveSearch={() => setIsSaveModalOpen(true)} />
            <PropertyListing
              properties={recommendedProperties}
              isLoading={isLoading}
              isAuthenticated
              emptyMessage={location
                ? `No hay recomendaciones disponibles en ${location.name} por ahora.`
                : 'Aún no hay anuncios recomendados. Vuelve pronto para descubrir nuevos espacios.'}
            />
          </section>

          <SpaceTypeGrid />
          <HowItWorks />
        </div>
      </main>
      <SiteFooter />
      {isSaveModalOpen && (
        <SaveSearchModal
          activeLocation={location}
          onClose={() => setIsSaveModalOpen(false)}
        />
      )}
    </>
  );
}

function PropertyListing({ properties, isLoading, isAuthenticated, emptyMessage }) {
  if (isLoading) {
    return (
      <div className="home-listing-grid">
        {Array.from({ length: 3 }, (_, index) => <PropertyCardSkeleton key={index} />)}
      </div>
    );
  }

  if (properties.length === 0) {
    return <p className="catalog-empty" role="status">{emptyMessage}</p>;
  }

  return (
    <div className="home-listing-grid">
      {properties.map((property) => (
        <PropertyCard key={property.id} property={property} isAuthenticated={isAuthenticated} />
      ))}
    </div>
  );
}

export default HomePage;
