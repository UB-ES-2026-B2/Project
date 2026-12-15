import { useState } from 'react';
import useRevealOnScroll from '../../src/hooks/useRevealOnScroll.ts';

const BARCELONA_ZONES = [
  {
    id: 'ciutat-vella',
    code: '01',
    name: 'Ciutat Vella',
    caption: 'Gòtic, El Born y esencia histórica',
    image: '/assets/zone-01-ciutat-vella.jpg',
    alt: 'Piso restaurado en Ciutat Vella con vigas de madera y balcones soleados',
  },
  {
    id: 'eixample',
    code: '02',
    name: "L'Eixample",
    caption: 'Fincas regias, luz natural y avenidas amplias',
    image: '/assets/zone-02-eixample.jpg',
    alt: "Vivienda modernista en L'Eixample con suelo hidráulico y techos altos",
  },
  {
    id: 'sants-montjuic',
    code: '03',
    name: 'Sants-Montjuïc',
    caption: 'Vida de barrio, terrazas y miradores',
    image: '/assets/zone-03-sants-montjuic.jpg',
    alt: 'Salón luminoso en Sants-Montjuïc con terraza abierta hacia la montaña',
  },
  {
    id: 'les-corts',
    code: '04',
    name: 'Les Corts',
    caption: 'Espacios tranquilos, diseño y zonas verdes',
    image: '/assets/zone-04-les-corts.jpg',
    alt: 'Interior minimalista en Les Corts con cocina de mármol y ventanales',
  },
  {
    id: 'sarria-sant-gervasi',
    code: '05',
    name: 'Sarrià-Sant Gervasi',
    caption: 'Calma residencial y jardines privados',
    image: '/assets/zone-05-sarria-sant-gervasi.jpg',
    alt: 'Salón biblioteca en Sarrià-Sant Gervasi abierto a un jardín soleado',
  },
  {
    id: 'gracia',
    code: '06',
    name: 'Gràcia',
    caption: 'Estudios con carácter y plazas con vida',
    image: '/assets/zone-06-gracia.jpg',
    alt: 'Estudio bohemio y luminoso en Gràcia con salida a terraza con plantas',
  },
  {
    id: 'horta-guinardo',
    code: '07',
    name: 'Horta-Guinardó',
    caption: 'Vistas panorámicas y entornos serenos',
    image: '/assets/zone-07-horta-guinardo.jpg',
    alt: 'Vivienda en Horta-Guinardó con grandes ventanales y vistas a la ciudad',
  },
  {
    id: 'nou-barris',
    code: '08',
    name: 'Nou Barris',
    caption: 'Hogares luminosos frente a parques urbanos',
    image: '/assets/zone-08-nou-barris.jpg',
    alt: 'Comedor familiar moderno en Nou Barris con vistas a zonas arboladas',
  },
  {
    id: 'sant-andreu',
    code: '09',
    name: 'Sant Andreu',
    caption: 'Casas con patio y calles peatonales',
    image: '/assets/zone-09-sant-andreu.jpg',
    alt: 'Casa reformada en Sant Andreu abierta a un patio privado soleado',
  },
  {
    id: 'sant-marti',
    code: '10',
    name: 'Sant Martí',
    caption: 'Lofts en Poblenou, 22@ y brisa del mar',
    image: '/assets/zone-10-sant-marti.jpg',
    alt: 'Loft industrial contemporáneo en Sant Martí con grandes ventanales',
  },
];

function BarcelonaZones() {
  const [activeId, setActiveId] = useState(BARCELONA_ZONES[0].id);
  const { ref, isVisible } = useRevealOnScroll();
  const activeZone = BARCELONA_ZONES.find((zone) => zone.id === activeId) ?? BARCELONA_ZONES[0];

  return (
    <section
      ref={ref}
      id="zonas"
      className={`barcelona-zones reveal-section${isVisible ? ' is-revealed' : ''}`}
      aria-labelledby="zones-title"
    >
      <div className="barcelona-zones__inner">
        <div className="barcelona-zones__content reveal-item">
          <h2 id="zones-title" className="barcelona-zones__title">
            Tu próximo capítulo empieza en Barcelona
          </h2>

          <ul className="barcelona-zones__list" aria-label="Distritos de Barcelona">
            {BARCELONA_ZONES.map(({ id, code, name }) => {
              const isActive = id === activeZone.id;
              return (
                <li key={id} className="barcelona-zones__row">
                  <button
                    type="button"
                    className={`barcelona-zones__item${isActive ? ' is-active' : ''}`}
                    aria-pressed={isActive}
                    onMouseEnter={() => setActiveId(id)}
                    onFocus={() => setActiveId(id)}
                  >
                    <span>{name}</span>
                    <sup className="barcelona-zones__code">{code}</sup>
                  </button>
                </li>
              );
            })}
          </ul>
        </div>

        <div className="barcelona-zones__stage reveal-media">
          <div className="barcelona-zones__frame">
            {BARCELONA_ZONES.map(({ id, image, alt }) => (
              <img
                key={id}
                src={image}
                alt={alt}
                className={`barcelona-zones__image${id === activeZone.id ? ' is-visible' : ''}`}
                aria-hidden={id !== activeZone.id}
              />
            ))}
          </div>
          <p className="barcelona-zones__rail" aria-hidden="true">
            {activeZone.caption}
          </p>
        </div>
      </div>
    </section>
  );
}

export default BarcelonaZones;
