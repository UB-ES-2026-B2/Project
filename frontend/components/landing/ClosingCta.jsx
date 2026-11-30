function ClosingCta() {
  const scrollToTop = () => {
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <section className="closing-cta" aria-labelledby="closing-cta-title">
      <div className="closing-cta__plinth" aria-hidden="true" />
      <div className="closing-cta__ribs" aria-hidden="true" />
      <div className="closing-cta__portal" aria-hidden="true" />
      <div className="closing-cta__inner">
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
