import { test, expect } from '@playwright/test';

// Cada ejecución genera un correo diferente para evitar conflictos
// con cuentas creadas en ejecuciones anteriores
const createTestUser = () => ({
  email: `e2e-${Date.now()}-${Math.random()
    .toString(36)
    .slice(2, 8)}@example.com`,
  password: 'Password123!',
});

// Registra un usuario mediante la API para preparar los tests
// que necesitan una cuenta existente
async function registerUser(request, user) {
  const response = await request.post('/api/auth/register', {
    data: {
      email: user.email,
      password: user.password,
    },
  });

  expect(
    response.ok(),
    `No se pudo registrar el usuario de prueba: ${await response.text()}`
  ).toBeTruthy();
}

// Inicia sesión a través de la interfaz
async function loginThroughUI(page, user) {
  await page.goto('/login');

  await page.locator('#login-email').fill(user.email);
  await page.locator('#login-password').fill(user.password);

  const loginResponsePromise = page.waitForResponse((response) =>
    response.url().includes('/api/auth/login')
  );

  await page.getByRole('button', { name: /iniciar sesión/i }).click();

  const loginResponse = await loginResponsePromise;

  expect(loginResponse.status()).toBe(200);

  await expect(page).not.toHaveURL(/\/login/);
}

// TEST 1: Registro de usuario
test('un usuario puede registrarse', async ({ page }) => {
  const user = createTestUser();

  await page.goto('/register');

  await page.locator('#register-email').fill(user.email);
  await page.locator('#register-password').fill(user.password);
  await page.locator('#register-terms').check();

  const registerResponsePromise = page.waitForResponse((response) =>
    response.url().includes('/api/auth/register')
  );

  await page.getByRole('button', { name: /crear cuenta/i }).click();

  const registerResponse = await registerResponsePromise;

  expect(registerResponse.ok()).toBeTruthy();
});

// TEST 2: Inicio de sesión
test('un usuario registrado puede iniciar sesión', async ({
  page,
  request,
}) => {
  const user = createTestUser();

  // Preparamos una cuenta nueva
  await registerUser(request, user);

  // Comprobamos el inicio de sesión desde la interfaz
  await loginThroughUI(page, user);

  // El formulario de login ya no debería mostrar errores
  await expect(page.getByRole('alert')).toHaveCount(0);
});

// TEST 3: Publicación de inmueble
test('un usuario autenticado puede publicar un inmueble', async ({
  page,
  request,
}) => {
  const user = createTestUser();

  await registerUser(request, user);
  await loginThroughUI(page, user);

  await page.goto('/publicar');

  // Seleccionamos el tipo de operación y de inmueble
  await page.locator('#property-operation').selectOption('venta');
  await page.locator('#property-space-type').selectOption('piso');
  await page.locator('#property-bedrooms').fill('2');
  await page.locator('#property-bathrooms').fill('1');
  await page.locator('#property-floor').selectOption('2');

  // Completamos los datos del inmueble
  await page.locator('#property-price').fill('250000');
  await page.locator('#property-surface').fill('85');
  await page.getByRole('combobox', { name: /buscar por ubicación/i }).fill('Barcelona');
  await page.getByRole('option', { name: /Barcelona/ }).click();
  await page.locator('#property-address').fill('Carrer de prova 10');
  await page
    .locator('#property-description')
    .fill('Piso luminoso de dos habitaciones con terraza.');

  const publishResponsePromise = page.waitForResponse((response) =>
    response.url().includes('/api/v1/properties') &&
    response.request().method() === 'POST'
  );

  await page.getByRole('button', { name: /publicar anuncio/i }).click();

  const publishResponse = await publishResponsePromise;

  expect(publishResponse.ok()).toBeTruthy();
  const submittedProperty = publishResponse.request().postDataJSON();
  expect(submittedProperty).toMatchObject({
    title: 'Piso en venta',
    operation_type: 'sale',
    property_type: 'flat',
    description: 'Piso luminoso de dos habitaciones con terraza.',
    address: 'Carrer de prova 10',
    price: 250000,
    bedrooms: 2,
    bathrooms: 1,
    floor: '2',
    area: 85,
    image_url: null,
  });
  expect(submittedProperty.location_id).toEqual(expect.any(Number));
  expect(submittedProperty.location_id).toBeGreaterThan(0);

  await expect(
    page.getByRole('status')
  ).toContainText('Tu anuncio se ha publicado correctamente.');
});

test('un usuario autenticado puede publicar un garaje con sus atributos', async ({
  page,
  request,
}) => {
  const user = createTestUser();

  await registerUser(request, user);
  await loginThroughUI(page, user);
  await page.goto('/publicar');

  await page.locator('#property-operation').selectOption('venta');
  await page.locator('#property-space-type').selectOption('garaje');
  await page.locator('#property-parking-spaces').fill('2');
  await page.locator('#property-garage-level').selectOption('basement_1');
  await page.locator('#property-price').fill('25000');
  await page.locator('#property-surface').fill('20');
  await page.getByRole('combobox', { name: /buscar por ubicación/i }).fill('Barcelona');
  await page.getByRole('option', { name: /Barcelona/ }).click();
  await page.locator('#property-address').fill('Carrer de prova 12');
  await page.locator('#property-description').fill('Plaza amplia en sótano.');

  const publishResponsePromise = page.waitForResponse((response) =>
    response.url().includes('/api/v1/properties') &&
    response.request().method() === 'POST'
  );
  await page.getByRole('button', { name: /publicar anuncio/i }).click();
  const publishResponse = await publishResponsePromise;

  expect(publishResponse.status()).toBe(201);
  expect(publishResponse.request().postDataJSON()).toMatchObject({
    property_type: 'garage',
    parking_spaces: 2,
    garage_level: 'basement_1',
    area: 20,
  });
  expect(publishResponse.request().postDataJSON()).not.toHaveProperty('bedrooms');
  expect(publishResponse.request().postDataJSON()).not.toHaveProperty('bathrooms');
  await expect(page.getByRole('status')).toContainText(
    'Tu anuncio se ha publicado correctamente.',
  );
});

// TEST 4: Visualización del catálogo de inmuebles
test('un visitante puede ver el catálogo de inmuebles', async ({ page }) => {
  await page.goto('/');

  const propertiesResponsePromise = page.waitForResponse((response) =>
    response.url().includes('/api/v1/properties') &&
    response.request().method() === 'GET'
  );

  await page.getByRole('button', { name: 'Buscar' }).click();

  await expect(page).toHaveURL(/\/anuncios/);
  await expect(
    page.getByRole('heading', { name: /anuncios destacados/i })
  ).toBeVisible();

  const propertiesResponse = await propertiesResponsePromise;

  expect(propertiesResponse.ok()).toBeTruthy();

  const properties = await propertiesResponse.json();

  expect(properties.items).toBeDefined();
  expect(Array.isArray(properties.items)).toBeTruthy();

  // El catálogo debe mostrar anuncios o el mensaje de catálogo vacío
  if (properties.items.length === 0) {
    await expect(
      page.getByText(/aún no hay anuncios disponibles/i)
    ).toBeVisible();
  } else {
    // Si hay anuncios, comprobamos que se haya cargado al menos uno
    await expect(page.locator('#destacados')).toBeVisible();
  }
});

// Helper: publica un inmueble desde la interfaz y devuelve su ID.
async function publishPropertyThroughUI(page) {
  await page.goto('/publicar');

  await page.locator('#property-operation').selectOption('venta');
  await page.locator('#property-space-type').selectOption('piso');
  await page.locator('#property-bedrooms').fill('2');
  await page.locator('#property-bathrooms').fill('1');
  await page.locator('#property-floor').selectOption('2');
  await page.locator('#property-price').fill('250000');
  await page.locator('#property-surface').fill('85');

  await page.getByRole('combobox', { name: /buscar por ubicación/i }).fill('Barcelona');
  await page.getByRole('option', { name: /Barcelona/ }).click();

  await page.locator('#property-address').fill('Carrer de prova 10');
  await page.locator('#property-description').fill(
    'Piso luminoso de dos habitaciones con terraza.'
  );

  const publishResponsePromise = page.waitForResponse((response) =>
    response.url().includes('/api/v1/properties') &&
    response.request().method() === 'POST'
  );

  await page.getByRole('button', { name: /publicar anuncio/i }).click();

  const publishResponse = await publishResponsePromise;

  expect(
    publishResponse.ok(),
    `No se pudo publicar el inmueble: ${await publishResponse.text()}`
  ).toBeTruthy();

  const property = await publishResponse.json();

  expect(property.id).toBeDefined();

  return property.id;
}

// TEST 5: Un visitante puede consultar el detalle de un inmueble
test('un visitante puede ver el detalle de un inmueble', async ({
  page,
  request,
}) => {
  const user = createTestUser();

  await registerUser(request, user);
  await loginThroughUI(page, user);

  const propertyId = await publishPropertyThroughUI(page);

  const detailResponsePromise = page.waitForResponse((response) =>
    response.url().includes(`/api/v1/properties/${propertyId}`) &&
    response.request().method() === 'GET'
  );

  await page.goto(`/inmueble/${propertyId}`);

  const detailResponse = await detailResponsePromise;

  expect(detailResponse.status()).toBe(200);

  await expect(
    page.getByRole('heading', { name: 'Piso en venta', level: 1 })
  ).toBeVisible();

  await expect(
    page.getByText('Piso luminoso de dos habitaciones con terraza.')
  ).toBeVisible();

  await expect(
    page.getByRole('heading', { name: /descripción/i })
  ).toBeVisible();
});

// TEST 6: Se pueden combinar filtros de operación y tipología aleatoriamente
test('un visitante puede combinar filtros de operación y tipología', async ({
  page,
}) => {
  await page.goto('/anuncios');

  await expect(
    page.getByRole('heading', { name: /anuncios destacados/i })
  ).toBeVisible();

  // Opciones y tipos
  const OPERATIONS = [
    { value: 'sale', label: 'Compra' },
    { value: 'rent', label: 'Alquiler' },
  ];

  const PROPERTY_TYPES = [
    { value: 'flat', label: 'Piso' },
    { value: 'house', label: 'Casa' },
    { value: 'local', label: 'Local' },
    { value: 'office', label: 'Oficina' },
    { value: 'garage', label: 'Garaje' },
    { value: 'storage', label: 'Trastero' },
  ];

  // Selección aleatoria de operación y tipología
  const operation =
    OPERATIONS[Math.floor(Math.random() * OPERATIONS.length)];

  const propertyType =
    PROPERTY_TYPES[Math.floor(Math.random() * PROPERTY_TYPES.length)];

  // Aplicamos el filtro de operación
  await page.getByRole('tab', { name: operation.label }).click();

  await expect(page).toHaveURL(
    new RegExp(`operation_type=${operation.value}`)
  );

  // Aplicamos el filtro de tipología
  await page.getByRole('button', { name: /tipo de inmueble/i }).click();

  await page.getByRole('dialog', {
    name: /seleccionar tipos de inmueble/i,
  }).getByLabel(propertyType.label).check();

  // Comprobamos que ambos filtros están aplicados
  await expect(page).toHaveURL(
    new RegExp(`property_types=${propertyType.value}`)
  );

  const currentUrl = new URL(page.url());

  expect(currentUrl.searchParams.get('operation_type')).toBe(
    operation.value
  );

  expect(currentUrl.searchParams.getAll('property_types')).toContain(
    propertyType.value
  );

  // Limpiamos los filtros
  await page.getByRole('button', { name: /limpiar filtros/i }).click();

  await expect(page).not.toHaveURL(/operation_type=/);
  await expect(page).not.toHaveURL(/property_types=/);
});

// TEST 7: Un usuario puede añadir y quitar inmuebles de favoritos
test('un usuario puede gestionar sus inmuebles favoritos', async ({
  page,
  request,
}) => {
  const user = createTestUser();

  await registerUser(request, user);
  await loginThroughUI(page, user);

  const propertyId = await publishPropertyThroughUI(page);

  // Comprobamos inicialmente que no haya favoritos
  await page.goto('/favoritos');

  await expect(
    page.getByRole('heading', { name: /mis inmuebles favoritos/i })
  ).toBeVisible();

  await expect(
    page.getByRole('heading', { name: 'Aún no tienes favoritos' })
  ).toBeVisible();

  // Volvemos al catálogo
  await page.goto('/anuncios');

  // Localizamos la tarjeta mediante el enlace del ID publicado.
  const propertyLink = page.locator(`a[href="/inmueble/${propertyId}"]`);

  await expect(propertyLink).toBeVisible();

  const propertyCard = page.locator('.property-card').filter({
    has: propertyLink,
  });

  await expect(propertyCard).toHaveCount(1);

  // Añadimos el inmueble a favoritos
  const addResponsePromise = page.waitForResponse((response) =>
    response.url().includes(`/api/v1/favorites/${propertyId}`) &&
    response.request().method() === 'POST'
  );

  await propertyCard.getByRole('button', {
    name: 'Añadir a favoritos',
  }).click();

  const addResponse = await addResponsePromise;

  expect(addResponse.status()).toBe(201);

  await expect(
    propertyCard.getByRole('button', { name: 'Quitar de favoritos' })
  ).toHaveAttribute('aria-pressed', 'true');

  // Entramos en favoritos
  await page.goto('/favoritos');

  await expect(
    page.getByRole('heading', { name: /mis inmuebles favoritos/i })
  ).toBeVisible();

  const favoriteLink = page.locator(
    `a[href="/inmueble/${propertyId}"]`
  );

  await expect(favoriteLink).toBeVisible();

  const favoriteCard = page.locator('.property-card').filter({
    has: favoriteLink,
  });

  await expect(favoriteCard).toHaveCount(1);

  await expect(
    favoriteCard.getByRole('button', { name: 'Quitar de favoritos' })
  ).toHaveAttribute('aria-pressed', 'true');

  // Quitamos el inmueble de favoritos
  const deleteResponsePromise = page.waitForResponse((response) =>
    response.url().includes(`/api/v1/favorites/${propertyId}`) &&
    response.request().method() === 'DELETE'
  );

  await favoriteCard.getByRole('button', {
    name: 'Quitar de favoritos',
  }).click();

  const deleteResponse = await deleteResponsePromise;

  expect(deleteResponse.status()).toBe(204);

  // Comprobamos que desaparece de favoritos
  await expect(favoriteCard).toHaveCount(0);

  await expect(
    page.getByRole('heading', { name: 'Aún no tienes favoritos' })
  ).toBeVisible();
});

