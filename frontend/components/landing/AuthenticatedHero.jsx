import useFavoriteIds from '../catalog/useFavoriteIds';

function getTimeGreeting(date = new Date()) {
  const hour = date.getHours();
  if (hour >= 6 && hour < 13) return 'Buenos días';
  if (hour >= 13 && hour < 20) return 'Buenas tardes';
  return 'Buenas noches';
}

function AuthenticatedHero({ displayName }) {
  const greeting = getTimeGreeting();
  const { data: favoriteIds } = useFavoriteIds(true);
  const favoritesValue = favoriteIds ? String(favoriteIds.length) : 'Colección';

  return (
    <section className="personal-hero" aria-labelledby="personal-home-title">
      <div className="personal-hero__media" aria-hidden="true" />
      <div className="personal-hero__scrim" aria-hidden="true" />
      <div className="personal-hero__inner">
        <div className="personal-hero__copy">
          <p className="personal-hero__eyebrow">TU ESPACIO EN LLAR · BARCELONA</p>
          <h1 id="personal-home-title" className="personal-hero__title">
            {greeting}, {displayName}
          </h1>
          <p className="personal-hero__subtitle">
            Retoma tus búsquedas al instante, descubre las últimas novedades en Barcelona y accede a tus espacios guardados.
          </p>
          <div className="personal-hero__actions">
            <a className="personal-hero__cta" href="#destacados">
              Explorar recomendados
              <span aria-hidden="true">↓</span>
            </a>
            <a className="personal-hero__cta personal-hero__cta--ghost" href="/publicar">
              Publicar espacio
              <span aria-hidden="true">→</span>
            </a>
          </div>
        </div>

        <nav className="personal-hero__panel" aria-label="Accesos rápidos de tu cuenta">
          <a className="personal-hero__stat" href="/favoritos">
            <span className="personal-hero__stat-eyebrow">MIS FAVORITOS</span>
            <strong className="personal-hero__stat-value">{favoritesValue}</strong>
            <span className="personal-hero__stat-link">
              {favoriteIds ? 'espacios guardados' : 'ver guardados'} →
            </span>
          </a>
          <a className="personal-hero__stat" href="#novedades">
            <span className="personal-hero__stat-eyebrow">HOY EN BARCELONA</span>
            <strong className="personal-hero__stat-value">Novedades</strong>
            <span className="personal-hero__stat-link">recién llegados →</span>
          </a>
          <a className="personal-hero__stat" href="/mis-anuncios">
            <span className="personal-hero__stat-eyebrow">ÁREA ANUNCIANTE</span>
            <strong className="personal-hero__stat-value">Mis anuncios</strong>
            <span className="personal-hero__stat-link">gestionar espacios →</span>
          </a>
        </nav>
      </div>
    </section>
  );
}

export default AuthenticatedHero;
