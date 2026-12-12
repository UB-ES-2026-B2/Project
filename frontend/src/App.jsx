import LoginPage from './pages/auth/LoginPage.tsx';
import RegisterPage from './pages/auth/RegisterPage.tsx';
import CreatePropertyPage from './pages/properties/CreatePropertyPage.tsx';
import FavoritesPage from './pages/FavoritesPage.tsx';
import ProtectedRoute from './components/ProtectedRoute.tsx';
import PropertyDetailPage from './pages/PropertyDetailPage.tsx';
import HomePage from './pages/HomePage.jsx';
import MyPropertiesPage from './pages/advertiser/MyPropertiesPage.tsx';
import LeadsPage from './pages/advertiser/LeadsPage.tsx';
import CatalogPage from './pages/CatalogPage.tsx';
import SavedSearchesPage from './pages/SavedSearchesPage.tsx';

function App() {
  if (window.location.pathname === '/anuncios') {
    return <CatalogPage />;
  }
  if (window.location.pathname === '/mis-anuncios') {
    return <MyPropertiesPage />;
  }
  if (window.location.pathname === '/solicitudes') {
    return (
      <ProtectedRoute>
        <LeadsPage />
      </ProtectedRoute>
    );
  }
  const propertyDetailMatch = window.location.pathname.match(/^\/inmueble\/([^/]+)\/?$/);
  if (propertyDetailMatch) {
    return <PropertyDetailPage propertyId={decodeURIComponent(propertyDetailMatch[1])} />;
  }
  if (window.location.pathname === '/publicar') {
    return <CreatePropertyPage />;
  }
  if (window.location.pathname === '/favoritos') {
    return (
      <ProtectedRoute>
        <FavoritesPage />
      </ProtectedRoute>
    );
  }
  if (window.location.pathname === '/busquedas-guardadas') {
    return (
      <ProtectedRoute>
        <SavedSearchesPage />
      </ProtectedRoute>
    );
  }
  if (window.location.pathname === '/register') {
    return <RegisterPage />;
  }
  if (window.location.pathname === '/login') {
    return <LoginPage />;
  }

  return <HomePage />;
}

export default App;
