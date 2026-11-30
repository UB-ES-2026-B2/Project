import { useState } from 'react';
import PropertyCard, { PropertyCardSkeleton } from '../../components/catalog/PropertyCard.tsx';
import useProperties from '../../components/catalog/useProperties.js';
import HowItWorks from '../../components/landing/HowItWorks.jsx';
import SiteFooter from '../../components/landing/SiteFooter.jsx';
import SiteHeader from '../../components/landing/SiteHeader.jsx';
import SpaceTypeGrid from '../../components/landing/SpaceTypeGrid.jsx';
import BarcelonaZones from '../../components/landing/BarcelonaZones.jsx';
import ClosingCta from '../../components/landing/ClosingCta.jsx';
import HeroSearchBar from '../components/search/HeroSearchBar.tsx';
import LocationSearchBar from '../components/search/LocationSearchBar.tsx';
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

function HeroSection({ eyebrow, titleId, title, subtitle, onLocationChange }) {
  return (
    <section className="home-hero" aria-labelledby={titleId}>
      <div className="home-hero__media" aria-hidden="true" />
      <div className="home-hero__scrim" aria-hidden="true" />
      <div className="home-hero__inner">
        <div className="home-hero__search-wrap">
          <HeroSearchBar onLocationChange={onLocationChange} />
        </div>
        <div className="home-hero__bottom">
          <div className="home-hero__copy">
            <p className="home-hero__eyebrow">{eyebrow}</p>
            <h1 id={titleId} className="home-hero__title">{title}</h1>
            {subtitle && <p className="home-hero__subtitle">{subtitle}</p>}
          </div>
          <p className="home-hero__caption" aria-hidden="true">
            <span>Loft industrial · L&apos;Eixample</span>
            <small>BARCELONA, ES</small>
          </p>
        </div>
      </div>
    </section>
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

  return (
    <>
      <a className="skip-link" href="#destacados">Saltar a los anuncios</a>
      <SiteHeader variant="hero" />
      <main id="inicio" className="home-page">
        <HeroSection
          eyebrow="HOGARES Y ESPACIOS EN BARCELONA"
          titleId="home-hero-title"
          title="Encuentra el espacio donde empieza tu próximo capítulo"
          subtitle="Explora hogares y espacios para vivir, trabajar y emprender."
          onLocationChange={setLocation}
        />

        <div className="home-content">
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
                <p className="home-section__description">
                  Espacios seleccionados para ayudarte a dar el siguiente paso.
                </p>
              </div>
              <SortSelect />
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

          <SpaceTypeGrid />
        </div>

        <BarcelonaZones />

        <div className="home-content">
          <HowItWorks />
        </div>

        <ClosingCta />
      </main>
      <SiteFooter />
      {isAuthModalOpen && <AuthModal onClose={() => setIsAuthModalOpen(false)} />}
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
            <div className="catalog-toolbar">
              <OperationAndTypeFilter />
              <NumericFilterDropdown />
              <SortSelect />
            </div>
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
        </div>

        <BarcelonaZones />

        <div className="home-content">
          <HowItWorks />
        </div>

        <ClosingCta />
      </main>
      <SiteFooter />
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
