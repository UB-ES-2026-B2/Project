import { useEffect, useState } from 'react';
import PropertyCard, { PropertyCardSkeleton } from '../../components/catalog/PropertyCard.tsx';
import useProperties from '../../components/catalog/useProperties.js';
import AuthenticatedHero from '../../components/landing/AuthenticatedHero.jsx';
import BarcelonaZones from '../../components/landing/BarcelonaZones.jsx';
import ClosingCta from '../../components/landing/ClosingCta.jsx';
import HowItWorks from '../../components/landing/HowItWorks.jsx';
import NewestBarcelonaCarousel from '../../components/landing/NewestBarcelonaCarousel.jsx';
import RecentActivitySection from '../../components/landing/RecentActivitySection.jsx';
import SiteFooter from '../../components/landing/SiteFooter.jsx';
import SiteHeader from '../../components/landing/SiteHeader.jsx';
import SpaceTypeGrid from '../../components/landing/SpaceTypeGrid.jsx';
import NumericFilterDropdown, { readNumericFilters } from '../components/filters/NumericFilterDropdown.tsx';
import OperationAndTypeFilter, { readCatalogFilters } from '../components/filters/OperationAndTypeFilter.tsx';
import SortSelect, { readSort } from '../components/filters/SortSelect.tsx';
import HeroSearchBar from '../components/search/HeroSearchBar.tsx';
import LocationSearchBar from '../components/search/LocationSearchBar.tsx';
import { useAuth } from '../context/AuthContext.tsx';
import useSearchParams from '../hooks/useSearchParams.ts';
import { saveRecentSearch } from '../utils/recentActivity.ts';

function HomePage() {
  const { isAuthenticated } = useAuth();

  if (isAuthenticated) return <AuthenticatedHomePage />;

  return <PublicHomePage />;
}

function PublicHomePage() {
  return (
    <>
      <a className="skip-link" href="#tipos">Saltar al contenido</a>
      <SiteHeader variant="hero" />
      <main id="inicio" className="home-page home-page--landing">
        <section className="home-hero" aria-labelledby="home-hero-title">
          <div className="home-hero__media" aria-hidden="true" />
          <div className="home-hero__scrim" aria-hidden="true" />
          <div className="home-hero__inner">
            <div className="home-hero__search-wrap">
              <HeroSearchBar />
            </div>
            <div className="home-hero__bottom">
              <div className="home-hero__copy">
                <p className="home-hero__eyebrow">HOGARES Y ESPACIOS EN BARCELONA</p>
                <h1 id="home-hero-title" className="home-hero__title">
                  Encuentra el espacio donde empieza tu próximo capítulo
                </h1>
                <p className="home-hero__subtitle">
                  Explora hogares y espacios para vivir, trabajar y emprender.
                </p>
              </div>
              <p className="home-hero__caption" aria-hidden="true">
                <span>Loft industrial · L&apos;Eixample</span>
                <small>BARCELONA, ES</small>
              </p>
            </div>
          </div>
        </section>

        <div className="home-content">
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

function AuthenticatedHomePage() {
  const { user } = useAuth();
  const [location, setLocation] = useState(null);
  const [searchParams] = useSearchParams();
  const filters = readCatalogFilters(searchParams);
  const { properties, isLoading } = useProperties(
    location?.id ?? null,
    filters.operationType,
    filters.propertyTypes,
    { sort: readSort(searchParams), ...readNumericFilters(searchParams) },
  );
  const recommendedProperties = properties;
  const displayName = user?.full_name || user?.email || 'tu cuenta';

  useEffect(() => {
    saveRecentSearch(searchParams);
  }, [searchParams]);

  return (
    <>
      <a className="skip-link" href="#destacados">Saltar a los anuncios recomendados</a>
      <SiteHeader variant="hero" />
      <main id="inicio" className="personal-home">
        <AuthenticatedHero displayName={displayName} />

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
        </div>

        <RecentActivitySection />

        <div className="home-content personal-home__content">
          <NewestBarcelonaCarousel isAuthenticated />
        </div>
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
