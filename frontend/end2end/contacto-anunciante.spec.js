import { test, expect } from '@playwright/test';

// US 2.1 y 2.2: un visitante escribe al anunciante desde la ficha y el
// anunciante ve la solicitud en /solicitudes y la marca como leída.

const createTestUser = () => ({
  email: `e2e-contacto-${Date.now()}-${Math.random().toString(36).slice(2, 8)}@example.com`,
  password: 'Password123!',
});

async function registerAndLogin(page, request) {
  const user = createTestUser();
  const register = await request.post('/api/auth/register', {
    data: { email: user.email, password: user.password },
  });
  expect(register.ok(), await register.text()).toBeTruthy();

  await page.goto('/login');
  await page.locator('#login-email').fill(user.email);
  await page.locator('#login-password').fill(user.password);
  await page.getByRole('button', { name: /iniciar sesión/i }).click();
  await expect(page).not.toHaveURL(/\/login/);
  return user;
}

async function publishProperty(page) {
  await page.goto('/publicar');
  await page.locator('#property-operation').selectOption('alquiler');
  await page.locator('#property-space-type').selectOption('piso');
  await page.locator('#property-bedrooms').fill('2');
  await page.locator('#property-bathrooms').fill('1');
  await page.locator('#property-floor').selectOption('2');
  await page.locator('#property-price').fill('1200');
  await page.locator('#property-surface').fill('70');
  await page.getByRole('combobox', { name: /buscar por ubicación/i }).fill('Barcelona');
  await page.getByRole('option', { name: /Barcelona/ }).click();
  await page.locator('#property-address').fill('Carrer de prova 22');
  await page.locator('#property-description').fill('Piso exterior para probar el contacto.');

  const published = page.waitForResponse((response) =>
    response.url().includes('/api/v1/properties') && response.request().method() === 'POST'
  );
  await page.getByRole('button', { name: /publicar anuncio/i }).click();
  const response = await published;
  expect(response.ok(), await response.text()).toBeTruthy();
  return (await response.json()).id;
}

test('un visitante contacta con el anunciante y este ve la solicitud', async ({
  browser,
  page,
  request,
}) => {
  await registerAndLogin(page, request);
  const propertyId = await publishProperty(page);

  // El visitante, sin sesión, escribe desde la ficha.
  const visitorContext = await browser.newContext();
  const visitor = await visitorContext.newPage();
  await visitor.goto(`/inmueble/${propertyId}`);
  await visitor.getByRole('button', { name: 'Quiero hacer una visita' }).click();
  await visitor.getByLabel('Nombre').fill('Laura Gómez');
  await visitor.getByLabel('Email').fill('laura@example.com');
  await visitor.getByLabel('Teléfono').fill('612 34 56 78');

  const sent = visitor.waitForResponse((response) =>
    response.url().includes(`/api/v1/properties/${propertyId}/leads`)
  );
  await visitor.getByRole('button', { name: 'Enviar mensaje' }).click();
  expect((await sent).status()).toBe(201);
  await expect(visitor.getByRole('status')).toContainText('Tu mensaje se ha enviado');
  await visitorContext.close();

  // El anunciante la ve como nueva y la marca como leída.
  await page.goto('/solicitudes');
  const card = page.getByRole('listitem').filter({ hasText: 'Laura Gómez' });
  await expect(card).toBeVisible();
  await expect(card.getByText('Nueva')).toBeVisible();
  await expect(card.getByRole('link', { name: 'laura@example.com' })).toHaveAttribute(
    'href',
    'mailto:laura@example.com'
  );

  const read = page.waitForResponse((response) => response.url().includes('/read'));
  await card.getByRole('button', { name: 'Marcar como leída' }).click();
  expect((await read).status()).toBe(200);
  await expect(card.getByText('Nueva')).toHaveCount(0);
});
