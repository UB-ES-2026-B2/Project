import LocationSearchBar, { type LocationSuggestion } from './LocationSearchBar';
import NumericFilterDropdown from '../filters/NumericFilterDropdown';
import { OperationFilter, PropertyTypeFilter } from '../filters/OperationAndTypeFilter';
import { saveRecentSearch } from '../../utils/recentActivity';

type HeroSearchBarProps = {
  onLocationChange?: (location: LocationSuggestion | null) => void;
  onNavigate?: (path: string) => void;
};

/** Barra de búsqueda principal en 4 secciones: tipo, ubicación, operación y precio/tamaño. */
function HeroSearchBar({
  onLocationChange,
  onNavigate = (path) => window.location.assign(path),
}: HeroSearchBarProps) {
  const goToResults = () => {
    saveRecentSearch(new URLSearchParams(window.location.search));
    onNavigate(`/anuncios${window.location.search}`);
  };

  return (
    <div className="hero-search" aria-label="Buscador principal de inmuebles">
      <div className="hero-search__segments">
        <PropertyTypeFilter variant="hero" />
        <LocationSearchBar variant="hero" onLocationChange={onLocationChange} />
        <OperationFilter variant="hero" />
        <NumericFilterDropdown variant="hero" />
      </div>
      <button type="button" className="hero-search__submit" onClick={goToResults}>
        Buscar
        <span aria-hidden="true">→</span>
      </button>
    </div>
  );
}

export default HeroSearchBar;
