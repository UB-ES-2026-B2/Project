import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthProvider } from '../../context/AuthContext.tsx';
import LeadContactForm, { validateLead } from './LeadContactForm.tsx';

const valid = {
  name: 'Laura Gómez',
  email: 'laura@example.com',
  phone: '+34 612 34 56 78',
  message: 'Hola, me gustaría visitar el piso.',
};

function renderForm() {
  return render(
    <AuthProvider>
      <LeadContactForm propertyId={42} propertyTitle="Ático soleado" />
    </AuthProvider>,
  );
}

function fill(values = valid) {
  fireEvent.change(screen.getByLabelText('Nombre'), { target: { value: values.name } });
  fireEvent.change(screen.getByLabelText('Email'), { target: { value: values.email } });
  fireEvent.change(screen.getByLabelText('Teléfono'), { target: { value: values.phone } });
  fireEvent.change(screen.getByLabelText('Mensaje'), { target: { value: values.message } });
}

beforeEach(() => localStorage.clear());
afterEach(() => vi.unstubAllGlobals());

describe('validateLead', () => {
  it('accepts valid data', () => {
    expect(validateLead(valid)).toEqual({});
  });

  it('flags every invalid field with a readable message', () => {
    const errors = validateLead({ name: ' ', email: 'laura@', phone: '123', message: 'Hola' });
    expect(Object.keys(errors).sort()).toEqual(['email', 'message', 'name', 'phone']);
    expect(errors.email).toBe('Introduce un email válido.');
  });
});

describe('LeadContactForm', () => {
  it('fills the message with a quick option', () => {
    vi.stubGlobal('fetch', vi.fn());
    renderForm();

    fireEvent.click(screen.getByRole('button', { name: 'Quiero hacer una visita' }));

    expect(screen.getByLabelText('Mensaje').value).toMatch(/me gustaría visitar/);
  });

  it('marks the wrong fields and does not call the API', () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    renderForm();

    fill({ ...valid, email: 'no-es-un-email' });
    fireEvent.click(screen.getByRole('button', { name: 'Enviar mensaje' }));

    expect(screen.getByText('Introduce un email válido.')).toBeInTheDocument();
    expect(screen.getByLabelText('Email')).toHaveAttribute('aria-invalid', 'true');
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('sends the lead with the chosen type, blocks the button while sending and clears the form', async () => {
    let resolve;
    const fetchMock = vi.fn(() => new Promise((r) => { resolve = r; }));
    vi.stubGlobal('fetch', fetchMock);
    renderForm();

    fireEvent.click(screen.getByRole('button', { name: 'Quiero hacer una visita' }));
    fill({ ...valid, message: 'Hola, me gustaría visitar el piso el sábado.' });
    fireEvent.click(screen.getByRole('button', { name: 'Enviar mensaje' }));

    expect(screen.getByRole('button', { name: 'Enviando…' })).toBeDisabled();
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe('/api/v1/properties/42/leads');
    expect(JSON.parse(init.body)).toEqual({
      sender_name: 'Laura Gómez',
      sender_email: 'laura@example.com',
      sender_phone: '+34 612 34 56 78',
      message_type: 'visit_request',
      message: 'Hola, me gustaría visitar el piso el sábado.',
    });

    resolve({ ok: true, status: 201, json: async () => ({ id: 1 }) });

    expect(await screen.findByRole('status')).toHaveTextContent('Tu mensaje se ha enviado');
    expect(screen.getByLabelText('Nombre').value).toBe('');
    expect(screen.getByRole('button', { name: 'Enviar mensaje' })).not.toBeDisabled();
  });

  it('explains when the listing is no longer available', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => ({ ok: false, status: 404 })));
    renderForm();

    fill();
    fireEvent.click(screen.getByRole('button', { name: 'Enviar mensaje' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('ya no está disponible');
  });

  it('prefills the name and email of the logged-in user', async () => {
    localStorage.setItem('access_token', 'token');
    vi.stubGlobal('fetch', vi.fn(async () => ({
      ok: true,
      status: 200,
      json: async () => ({ id: 1, email: 'yo@example.com', full_name: 'Jose' }),
    })));
    renderForm();

    await waitFor(() => expect(screen.getByLabelText('Email').value).toBe('yo@example.com'));
  });
});
