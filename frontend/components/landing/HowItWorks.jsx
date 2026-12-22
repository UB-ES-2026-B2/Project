import { useState } from 'react';
import useRevealOnScroll from '../../src/hooks/useRevealOnScroll.ts';

const STEPS = [
  {
    title: 'Explora espacios únicos',
    text: 'Descubre pisos luminosos, estudios creativos, oficinas y locales en Barcelona pensados para tu próximo proyecto.',
    image: '/assets/how-step-1.jpg',
    alt: 'Dos personas visitando un estudio loft de ladrillo visto con grandes ventanales en Barcelona',
  },
  {
    title: 'Guarda tus favoritos',
    text: 'Inicia sesión para guardar los inmuebles que más te gusten, compararlos con calma y seguir cualquier bajada de precio.',
    image: '/assets/how-step-2.jpg',
    alt: 'Salón luminoso de un piso con balcón, decoración natural y acabados cuidados',
  },
  {
    title: 'Da el siguiente paso',
    text: 'Revisa cada ficha con sus fotos al detalle, contacta con el anunciante o publica tus propios espacios en minutos.',
    image: '/assets/how-step-3.jpg',
    alt: 'Oficina moderna y luminosa con mesa de reuniones y grandes ventanales',
    alignBottom: true,
  },
];

function formatStepNumber(value) {
  return String(value).padStart(2, '0');
}

function HowItWorks() {
  const [stepIndex, setStepIndex] = useState(0);
  const { ref, isVisible } = useRevealOnScroll();
  const currentStep = STEPS[stepIndex];
  const totalLabel = formatStepNumber(STEPS.length);
  const currentLabel = formatStepNumber(stepIndex + 1);

  return (
    <section
      ref={ref}
      id="como-funciona"
      className={`home-section how-carousel reveal-section${isVisible ? ' is-revealed' : ''}`}
      aria-labelledby="how-title"
    >
      <h2 id="how-title" className="how-carousel__display reveal-item">Cómo funciona</h2>

      <div className="how-carousel__grid">
        <div className="how-carousel__media reveal-media">
          {STEPS.map(({ title, image, alt, alignBottom }, index) => (
            <img
              key={title}
              src={image}
              alt={alt}
              className={`how-carousel__image${alignBottom ? ' how-carousel__image--bottom' : ''}${index === stepIndex ? ' is-visible' : ''}`}
              aria-hidden={index !== stepIndex}
            />
          ))}
        </div>

        <div className="how-carousel__body reveal-item">
          <div className="how-carousel__copy">
            <p className="how-carousel__eyebrow">SENCILLO DESDE EL PRINCIPIO</p>
            <h3 className="how-carousel__step-title">{currentStep.title}</h3>
            <p className="how-carousel__step-text">{currentStep.text}</p>
          </div>

          <div className="how-carousel__controls">
            <button
              type="button"
              className="how-carousel__arrow"
              aria-label="Paso anterior"
              disabled={stepIndex === 0}
              onClick={() => setStepIndex((current) => Math.max(0, current - 1))}
            >
              <span aria-hidden="true">←</span>
            </button>
            <button
              type="button"
              className="how-carousel__arrow"
              aria-label="Paso siguiente"
              disabled={stepIndex === STEPS.length - 1}
              onClick={() => setStepIndex((current) => Math.min(STEPS.length - 1, current + 1))}
            >
              <span aria-hidden="true">→</span>
            </button>
            <span className="how-carousel__counter" aria-live="polite">
              {currentLabel} / {totalLabel}
            </span>
          </div>
        </div>
      </div>
    </section>
  );
}

export default HowItWorks;
