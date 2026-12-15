import { useState, type ChangeEvent, type FormEvent, type ReactElement } from 'react';
import { useAuth } from '../../context/AuthContext';

/** Motivo de la solicitud, tal y como lo espera `POST /api/v1/properties/{id}/leads`. */
export type LeadMessageType = 'visit_request' | 'info_request' | 'other';

type LeadValues = {
  name: string;
  email: string;
  phone: string;
  message: string;
};

type Draft = Omit<LeadValues, 'name' | 'email'> & { name: string | null; email: string | null };

type LeadErrors = Partial<Record<keyof LeadValues, string>>;

type LeadContactFormProps = {
  propertyId: string | number;
  propertyTitle: string;
};

/** Mensajes rápidos (US 2.1, escenario 4): rellenan el mensaje con un clic. */
export const QUICK_MESSAGES: { label: string; type: LeadMessageType; text: string }[] = [
  {
    label: 'Quiero hacer una visita',
    type: 'visit_request',
    text: 'Hola, me gustaría visitar este inmueble. ¿Qué días os vienen bien?',
  },
  {
    label: 'Más información',
    type: 'info_request',
    text: 'Hola, me gustaría recibir más información sobre este inmueble.',
  },
  {
    label: '¿Sigue disponible?',
    type: 'info_request',
    text: 'Hola, ¿el inmueble sigue disponible? Me interesa mucho.',
  },
];

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PHONE_PATTERN = /^\+?[0-9]{9,15}$/;

/** Valida en cliente con las mismas reglas que la API, para avisar antes de enviar. */
export function validateLead(values: LeadValues): LeadErrors {
  const errors: LeadErrors = {};
  if (values.name.trim().length < 2) errors.name = 'Escribe tu nombre.';
  if (!EMAIL_PATTERN.test(values.email.trim())) errors.email = 'Introduce un email válido.';
  if (!PHONE_PATTERN.test(values.phone.replace(/[\s\-().]/g, ''))) {
    errors.phone = 'Introduce un teléfono válido (9 a 15 dígitos).';
  }
  const message = values.message.trim();
  if (message.length < 10) errors.message = 'El mensaje debe tener al menos 10 caracteres.';
  else if (message.length > 1000) errors.message = 'El mensaje no puede superar los 1000 caracteres.';
  return errors;
}

/** Formulario de contacto con el anunciante desde la ficha del inmueble (US 2.1.2). */
function LeadContactForm({ propertyId, propertyTitle }: LeadContactFormProps) {
  const { user } = useAuth();
  // null = sin tocar: se muestran el nombre y el email de la sesión, que llega después del render.
  const empty = (): Draft => ({ name: null, email: null, phone: '', message: '' });
  const [draft, setDraft] = useState<Draft>(empty);
  const values: LeadValues = {
    ...draft,
    name: draft.name ?? user?.full_name ?? '',
    email: draft.email ?? user?.email ?? '',
  };
  const [messageType, setMessageType] = useState<LeadMessageType>('info_request');
  const [errors, setErrors] = useState<LeadErrors>({});
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [status, setStatus] = useState<{ kind: 'success' | 'error'; text: string } | null>(null);


  const update = (field: keyof LeadValues) => (
    event: ChangeEvent<HTMLInputElement | HTMLTextAreaElement>,
  ) => {
    const { value } = event.target;
    setDraft((current) => ({ ...current, [field]: value }));
    if (errors[field]) setErrors((current) => ({ ...current, [field]: undefined }));
  };

  const pickQuickMessage = (quick: (typeof QUICK_MESSAGES)[number]) => {
    setDraft((current) => ({ ...current, message: quick.text }));
    setMessageType(quick.type);
    setErrors((current) => ({ ...current, message: undefined }));
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (isSubmitting) return;
    const found = validateLead(values);
    setErrors(found);
    setStatus(null);
    if (Object.keys(found).length > 0) return;

    setIsSubmitting(true);
    try {
      const response = await fetch(
        `/api/v1/properties/${encodeURIComponent(String(propertyId))}/leads`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            sender_name: values.name.trim(),
            sender_email: values.email.trim(),
            sender_phone: values.phone.trim(),
            message_type: messageType,
            message: values.message.trim(),
          }),
        },
      );
      if (response.status === 201) {
        setDraft(empty());
        setMessageType('info_request');
        setStatus({ kind: 'success', text: 'Tu mensaje se ha enviado al anunciante.' });
      } else if (response.status === 404) {
        setStatus({ kind: 'error', text: 'Este anuncio ya no está disponible.' });
      } else {
        setStatus({ kind: 'error', text: 'Revisa los datos e inténtalo de nuevo.' });
      }
    } catch {
      setStatus({ kind: 'error', text: 'No se pudo enviar el mensaje. Inténtalo de nuevo.' });
    } finally {
      setIsSubmitting(false);
    }
  };

  const field = (name: keyof LeadValues, label: string, input: ReactElement) => (
    <div className={`lead-form__field${errors[name] ? ' has-error' : ''}`}>
      <label htmlFor={`lead-${name}`}>{label}</label>
      {input}
      {errors[name] && (
        <p className="lead-form__error" id={`lead-${name}-error`}>{errors[name]}</p>
      )}
    </div>
  );

  const inputProps = (name: keyof LeadValues) => ({
    id: `lead-${name}`,
    name,
    value: values[name],
    onChange: update(name),
    'aria-invalid': Boolean(errors[name]),
    'aria-describedby': errors[name] ? `lead-${name}-error` : undefined,
  });

  return (
    <form
      className="property-detail__contact lead-form"
      onSubmit={handleSubmit}
      noValidate
      aria-label={`Contactar sobre ${propertyTitle}`}
    >
      <h2>Contacta con el anunciante</h2>
      <div className="lead-form__chips" role="group" aria-label="Mensajes rápidos">
        {QUICK_MESSAGES.map((quick) => (
          <button
            type="button"
            className="lead-form__chip"
            key={quick.label}
            onClick={() => pickQuickMessage(quick)}
          >
            {quick.label}
          </button>
        ))}
      </div>
      {field('name', 'Nombre', <input {...inputProps('name')} autoComplete="name" />)}
      {field('email', 'Email', <input {...inputProps('email')} type="email" autoComplete="email" />)}
      {field('phone', 'Teléfono', <input {...inputProps('phone')} type="tel" autoComplete="tel" />)}
      {field('message', 'Mensaje', <textarea {...inputProps('message')} rows={4} />)}
      <button type="submit" disabled={isSubmitting} aria-busy={isSubmitting}>
        {isSubmitting && <span className="lead-form__spinner" aria-hidden="true" />}
        {isSubmitting ? 'Enviando…' : 'Enviar mensaje'}
      </button>
      {status && (
        <p
          className={`lead-form__status lead-form__status--${status.kind}`}
          role={status.kind === 'success' ? 'status' : 'alert'}
        >
          {status.text}
        </p>
      )}
    </form>
  );
}

export default LeadContactForm;
