function AuthModal({
  onClose,
  title = 'Inicia sesión para guardar favoritos',
  description = 'Puedes crear una cuenta para empezar a guardar tus inmuebles favoritos.',
}) {
  return (
    <div className="auth-modal-backdrop" onClick={onClose}>
      <section
        className="auth-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="auth-modal-title"
        onClick={(event) => event.stopPropagation()}
      >
        <button
          className="auth-modal__close"
          type="button"
          aria-label="Cerrar"
          onClick={onClose}
        >
          ×
        </button>
        <h2 id="auth-modal-title">{title}</h2>
        <p>{description}</p>
        <a className="auth-modal__register" href="/login">Iniciar sesión</a>
        <a className="auth-modal__secondary" href="/register">Crear una cuenta</a>
        <button className="auth-modal__dismiss" type="button" onClick={onClose}>
          Entendido
        </button>
      </section>
    </div>
  );
}

export default AuthModal;
