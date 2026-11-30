import { useEffect, useState } from 'react';
import { useAuth } from '../../src/context/AuthContext.tsx';
import UserMenu from '../../src/components/UserMenu.tsx';
import { MenuIcon, UserIcon } from './icons.jsx';

const PUBLIC_LINKS = [
  { href: '/anuncios', label: 'Anuncios' },
  { href: '/#tipos', label: 'Tipos de espacio' },
  { href: '/#como-funciona', label: 'Cómo funciona' },
];

const AUTHENTICATED_LINKS = [
  { href: '/anuncios', label: 'Anuncios' },
  { href: '/#actividad', label: 'Tu actividad' },
  { href: '/#novedades', label: 'Novedades' },
  { href: '/favoritos', label: 'Favoritos' },
];

function SiteHeader({ variant = 'default' }) {
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const { isAuthenticated } = useAuth();
  const links = isAuthenticated ? AUTHENTICATED_LINKS : PUBLIC_LINKS;

  useEffect(() => {
    if (!isMenuOpen) return undefined;
    const closeOnEscape = (event) => {
      if (event.key === 'Escape') setIsMenuOpen(false);
    };
    document.addEventListener('keydown', closeOnEscape);
    return () => document.removeEventListener('keydown', closeOnEscape);
  }, [isMenuOpen]);

  const closeMenu = () => setIsMenuOpen(false);

  return (
    <header className={`site-header${variant === 'hero' ? ' site-header--hero' : ''}`}>
      <div className="site-header__inner">
        <a className="site-header__brand" href="/#inicio" onClick={closeMenu}>
          <span className="site-header__logo" aria-hidden="true">L</span>
          Llar
        </a>

        <button
          className="site-header__menu-button"
          type="button"
          aria-expanded={isMenuOpen}
          aria-controls="site-menu"
          onClick={() => setIsMenuOpen((open) => !open)}
        >
          <MenuIcon open={isMenuOpen} />
          <span className="visually-hidden">{isMenuOpen ? 'Cerrar menú' : 'Abrir menú'}</span>
        </button>

        <div id="site-menu" className={`site-header__menu${isMenuOpen ? ' is-open' : ''}`}>
          <nav aria-label="Principal">
            <ul className="site-header__links">
              {links.map(({ href, label }) => (
                <li key={href}>
                  <a href={href} onClick={closeMenu}>{label}</a>
                </li>
              ))}
            </ul>
          </nav>
          <div className="site-header__actions">
            <UserMenu />
            {isAuthenticated && (
              <span className="site-header__user-icon" role="img" aria-label="Sesión iniciada">
                <UserIcon />
              </span>
            )}
            {!isAuthenticated && (
              <a className="button button--accent" href="/anuncios" onClick={closeMenu}>
                Explorar anuncios
              </a>
            )}
          </div>
        </div>
      </div>
    </header>
  );
}

export default SiteHeader;
