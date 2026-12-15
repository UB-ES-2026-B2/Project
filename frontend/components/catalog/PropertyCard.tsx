import { useRef, useState, type KeyboardEvent, type SyntheticEvent, type TouchEvent } from 'react';
import FavoriteButton from './FavoriteButton';

export type PropertyType = 'flat' | 'house' | 'local' | 'office' | 'garage' | 'storage';
export type PropertyFloor = 'ground' | '1' | '2' | 'attic';
export type GarageLevel = 'basement_1' | 'street';

export type Property = {
  id: string;
  title: string;
  location: string;
  price: number;
  previousPrice?: number;
  propertyType?: PropertyType | null;
  bedrooms?: number | null;
  bathrooms?: number | null;
  floor?: PropertyFloor | null;
  parkingSpaces?: number | null;
  garageLevel?: GarageLevel | null;
  area: number;
  images: string[];
  isFavorite?: boolean;
  is_active?: boolean;
}

type PropertyCardProps = {
  property: Property;
  onSelect?: (property: Property) => void;
  isAuthenticated?: boolean;
  onRequireAuth?: () => void;
  showFavorite?: boolean;
  showDetailsLink?: boolean;
  isAvailable?: boolean;
  onBeforeFavoriteRemove?: () => Promise<void> | void;
  onFavoriteToggleSettled?: (success: boolean) => void;
};

const PLACEHOLDER_IMAGE = '/assets/property-placeholder.webp';

function PropertyCard({
  property,
  onSelect,
  isAuthenticated = false,
  onRequireAuth,
  showFavorite = true,
  showDetailsLink = true,
  isAvailable = true,
  onBeforeFavoriteRemove,
  onFavoriteToggleSettled,
}: PropertyCardProps) {
  const [imageIndex, setImageIndex] = useState(0);
  const [imageFailed, setImageFailed] = useState(false);
  const [placeholderFailed, setPlaceholderFailed] = useState(false);
  const touchStartX = useRef<number | null>(null);
  const image = imageFailed
    ? PLACEHOLDER_IMAGE
    : property.images[imageIndex] ?? PLACEHOLDER_IMAGE;
  const hasPriceDrop = property.previousPrice !== undefined && property.previousPrice > property.price;
  const isResidential = property.propertyType === 'flat' || property.propertyType === 'house';
  const showLegacyRoomAttributes = !property.propertyType;
  const floorLabel = property.floor === 'ground'
    ? 'Bajo'
    : property.floor === 'attic'
      ? 'Ático'
      : property.floor
        ? `Planta ${property.floor}`
        : undefined;
  const garageLevelLabel = property.garageLevel === 'basement_1'
    ? 'Sótano -1'
    : property.garageLevel === 'street'
      ? 'A pie de calle'
      : undefined;

  const changeImage = (direction: number) => {
    if (property.images.length < 2) return;
    setImageIndex((currentIndex) => (
      (currentIndex + direction + property.images.length) % property.images.length
    ));
    setImageFailed(false);
  };

  const handleImageError = (event: SyntheticEvent<HTMLImageElement>) => {
    const imageElement = event.currentTarget;
    if (imageElement.getAttribute('src') === PLACEHOLDER_IMAGE) {
      setPlaceholderFailed(true);
      return;
    }
    setImageFailed(true);
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLElement>) => {
    if (!onSelect || (event.key !== 'Enter' && event.key !== ' ')) return;
    event.preventDefault();
    onSelect(property);
  };

  const handleTouchStart = (event: TouchEvent<HTMLDivElement>) => {
    touchStartX.current = event.touches[0]?.clientX ?? null;
  };

  const handleTouchEnd = (event: TouchEvent<HTMLDivElement>) => {
    if (touchStartX.current === null) return;
    const distance = event.changedTouches[0].clientX - touchStartX.current;
    if (Math.abs(distance) >= 40) changeImage(distance < 0 ? 1 : -1);
    touchStartX.current = null;
  };

  return (
    <article
      className="property-card"
      onClick={() => onSelect?.(property)}
      onKeyDown={handleKeyDown}
      role={onSelect ? 'link' : undefined}
      tabIndex={onSelect ? 0 : undefined}
    >
      <div
        className="property-card__gallery"
        onTouchStart={handleTouchStart}
        onTouchEnd={handleTouchEnd}
      >
        <img
          className="property-card__image"
          src={image}
          alt={`${property.title} - imagen ${imageIndex + 1}`}
          onError={handleImageError}
          hidden={image === PLACEHOLDER_IMAGE && placeholderFailed}
        />
        {!isAvailable && (
          <div className="property-card__unavailable" aria-label="Propiedad no disponible">
            Propiedad no disponible
          </div>
        )}
        {showFavorite && (
          <FavoriteButton
            propertyId={property.id}
            isFavorite={property.isFavorite ?? false}
            isAuthenticated={isAuthenticated}
            onRequireAuth={onRequireAuth}
            onBeforeRemove={onBeforeFavoriteRemove}
            onToggleSettled={onFavoriteToggleSettled}
          />
        )}
        {hasPriceDrop && (
          <span className="property-card__price-drop">Bajada de precio</span>
        )}
        {property.images.length > 1 && (
          <>
            <button
              className="property-card__gallery-button property-card__gallery-button--previous"
              type="button"
              aria-label="Ver imagen anterior"
              onClick={(event) => {
                event.stopPropagation();
                changeImage(-1);
              }}
            >
              ‹
            </button>
            <button
              className="property-card__gallery-button property-card__gallery-button--next"
              type="button"
              aria-label="Ver imagen siguiente"
              onClick={(event) => {
                event.stopPropagation();
                changeImage(1);
              }}
            >
              ›
            </button>
            <span className="property-card__image-count" aria-live="polite">
              {imageIndex + 1} / {property.images.length}
            </span>
          </>
        )}
      </div>

      <div className="property-card__content">
        <p className="property-card__price">
          {property.price.toLocaleString('es-ES')} €
        </p>
        <h2 className="property-card__title">{property.title}</h2>
        <p className="property-card__location">{property.location}</p>
        <ul className="property-card__features" aria-label="Características">
          {(isResidential || showLegacyRoomAttributes) && typeof property.bedrooms === 'number' && (
            <li>{property.bedrooms} hab.</li>
          )}
          {(isResidential || property.propertyType === 'office' || showLegacyRoomAttributes)
            && typeof property.bathrooms === 'number' && (
              <li>{property.bathrooms} baños</li>
            )}
          {property.propertyType === 'flat' && floorLabel && <li>{floorLabel}</li>}
          {property.propertyType === 'garage' && typeof property.parkingSpaces === 'number' && (
            <li>{property.parkingSpaces} plazas</li>
          )}
          {property.propertyType === 'garage' && garageLevelLabel && <li>{garageLevelLabel}</li>}
          <li>{property.area} m²</li>
        </ul>
        {showDetailsLink && (
          <a className="property-card__details" href={`/inmueble/${property.id}`}>
            Ver inmueble
          </a>
        )}
      </div>
    </article>
  );
}

export function PropertyCardSkeleton() {
  return (
    <article className="property-card property-card--skeleton" aria-hidden="true">
      <div
        className="property-card__gallery property-card__skeleton-image"
        style={{ aspectRatio: '16 / 9' }}
      />
      <div className="property-card__content">
        <span className="property-card__skeleton-line property-card__skeleton-line--price" />
        <span className="property-card__skeleton-line property-card__skeleton-line--title" />
        <span className="property-card__skeleton-line property-card__skeleton-line--location" />
        <span className="property-card__skeleton-line property-card__skeleton-line--features" />
      </div>
    </article>
  );
}

export default PropertyCard;
