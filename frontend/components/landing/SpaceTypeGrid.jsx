import { useState } from 'react';
import useRevealOnScroll from '../../src/hooks/useRevealOnScroll.ts';
import useSearchParams from '../../src/hooks/useSearchParams.ts';
import { PROPERTY_TYPES_PARAM } from '../../src/components/filters/OperationAndTypeFilter.tsx';

const SPACE_TYPES = [
  {
    id: 'flat',
    label: 'Pisos',
    caption: 'LUMINOSOS · BARCELONA',
    image: '/assets/space-flat.jpg',
    alt: 'Salón luminoso de un piso moderno en Barcelona con balcones',
  },
  {
    id: 'house',
    label: 'Casas',
    caption: 'CON JARDÍN · MEDITERRÁNEO',
    image: '/assets/space-house.jpg',
    alt: 'Casa mediterránea moderna abierta a una terraza ajardinada',
  },
  {
    id: 'local',
    label: 'Locales',
    caption: 'A PIE DE CALLE · EIXAMPLE',
    image: '/assets/space-local.jpg',
    alt: 'Local comercial con bóveda catalana y grandes escaparates',
  },
  {
    id: 'office',
    label: 'Oficinas',
    caption: 'ESPACIOS DE TRABAJO · 22@',
    image: '/assets/space-office.jpg',
    alt: 'Oficina creativa luminosa con ventanales industriales y mesa de madera',
  },
  {
    id: 'garage',
    label: 'Garajes',
    caption: 'PLAZAS AMPLIAS · CIUDAD',
    image: '/assets/space-garage.jpg',
    alt: 'Garaje residencial moderno con iluminación cálida y suelo pulido',
  },
  {
    id: 'storage',
    label: 'Trasteros',
    caption: 'ALMACENAJE · ACCESO 24H',
    image: '/assets/space-storage.jpg',
    alt: 'Trastero urbano limpio y organizado con estanterías e iluminación LED',
  },
];

function SpaceTypeGrid({ onNavigate = (path) => window.location.assign(path) }) {
  const [activeId, setActiveId] = useState(SPACE_TYPES[0].id);
  const [searchParams, setSearchParams] = useSearchParams();
  const { ref, isVisible } = useRevealOnScroll();
  const activeSpace = SPACE_TYPES.find((item) => item.id === activeId) ?? SPACE_TYPES[0];

  const selectCategory = (typeId) => {
    const next = new URLSearchParams(searchParams);
    next.delete(PROPERTY_TYPES_PARAM);
    next.append(PROPERTY_TYPES_PARAM, typeId);
    setSearchParams(next);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const viewAllSpaces = () => {
    const next = new URLSearchParams(searchParams);
    next.delete(PROPERTY_TYPES_PARAM);
    const query = next.toString();
    onNavigate(`/anuncios${query ? `?${query}` : ''}`);
  };

  return (
    <section
      ref={ref}
      id="tipos"
      className={`home-section space-showcase reveal-section${isVisible ? ' is-revealed' : ''}`}
      aria-labelledby="types-title"
    >
      <div className="space-showcase__grid">
        <div className="space-showcase__content reveal-item">
          <div>
            <p className="home-section__eyebrow">MÁS QUE VIVIENDAS</p>
            <h2 id="types-title" className="space-showcase__title">
              Explora por tipo de espacio
            </h2>
            <p className="space-showcase__subtitle">
              Encuentra el lugar que encaja con tu forma de vivir, trabajar o emprender.
            </p>
          </div>

          <ul className="space-showcase__list" aria-label="Categorías de espacios">
            {SPACE_TYPES.map(({ id, label }) => {
              const isActive = id === activeSpace.id;
              return (
                <li key={id}>
                  <button
                    type="button"
                    className={`space-showcase__item${isActive ? ' is-active' : ''}`}
                    onMouseEnter={() => setActiveId(id)}
                    onFocus={() => setActiveId(id)}
                    onClick={() => selectCategory(id)}
                  >
                    {label}
                  </button>
                </li>
              );
            })}
          </ul>

          <div>
            <button type="button" className="space-showcase__cta" onClick={viewAllSpaces}>
              Ver todos los espacios
            </button>
          </div>
        </div>

        <div className="space-showcase__stage reveal-media">
          <div className="space-showcase__frame">
            {SPACE_TYPES.map(({ id, image, alt }) => (
              <img
                key={id}
                src={image}
                alt={alt}
                className={`space-showcase__image${id === activeSpace.id ? ' is-visible' : ''}`}
                aria-hidden={id !== activeSpace.id}
              />
            ))}
          </div>
          <div className="space-showcase__rail" aria-hidden="true">
            <span>{activeSpace.label}</span>
            <small>{activeSpace.caption}</small>
          </div>
        </div>
      </div>
    </section>
  );
}

export default SpaceTypeGrid;
