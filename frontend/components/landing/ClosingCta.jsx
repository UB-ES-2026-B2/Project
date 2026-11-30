import useRevealOnScroll from '../../src/hooks/useRevealOnScroll.ts';

function ClosingCta() {
  const { ref, isVisible } = useRevealOnScroll();
  const scrollToTop = () => {
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <section
      ref={ref}
      className={`closing-cta reveal-section${isVisible ? ' is-revealed' : ''}`}
      aria-labelledby="closing-cta-title"
    >
      <img
        className="closing-cta__backdrop"
        src="/assets/closing-cta.jpg"
        alt=""
        aria-hidden="true"
      />
      <img
        className="closing-cta__media reveal-media"
        src="/assets/closing-cta.jpg"
        alt=""
        aria-hidden="true"
      />
      <div className="closing-cta__scrim" aria-hidden="true" />
      <div className="closing-cta__inner reveal-item">
        <h2 id="closing-cta-title" className="closing-cta__title">
          Donde empieza lo extraordinario
        </h2>
        <button type="button" className="closing-cta__button" onClick={scrollToTop}>
          <span>Encuentra tu espacio</span>
          <span aria-hidden="true">→</span>
        </button>
      </div>
    </section>
  );
}

export default ClosingCta;
