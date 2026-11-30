import AuthenticatedHero from '../../components/landing/AuthenticatedHero.jsx';
import BarcelonaZones from '../../components/landing/BarcelonaZones.jsx';
import ClosingCta from '../../components/landing/ClosingCta.jsx';
import HowItWorks from '../../components/landing/HowItWorks.jsx';
import NewestBarcelonaCarousel from '../../components/landing/NewestBarcelonaCarousel.jsx';
import RecentActivitySection from '../../components/landing/RecentActivitySection.jsx';
import SiteFooter from '../../components/landing/SiteFooter.jsx';
import SiteHeader from '../../components/landing/SiteHeader.jsx';
import SpaceTypeGrid from '../../components/landing/SpaceTypeGrid.jsx';
import HeroSearchBar from '../components/search/HeroSearchBar.tsx';
import { useAuth } from '../context/AuthContext.tsx';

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
  const displayName = user?.full_name || user?.email || 'tu cuenta';

  return (
    <>
      <a className="skip-link" href="#actividad">Saltar a tu actividad</a>
      <SiteHeader variant="hero" />
      <main id="inicio" className="personal-home home-page--landing">
        <AuthenticatedHero displayName={displayName} />

        <RecentActivitySection />

        <div className="home-content">
          <NewestBarcelonaCarousel isAuthenticated />
        </div>

        <ClosingCta />
      </main>
      <SiteFooter />
    </>
  );
}

export default HomePage;
