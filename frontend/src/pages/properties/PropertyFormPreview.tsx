import PropertyCard, {
  type GarageLevel,
  type PropertyFloor,
  type PropertyType,
} from '../../../components/catalog/PropertyCard';

type PropertyFormPreviewProps = {
  isPreviewable: boolean;
  operationLabel: string;
  spaceTypeLabel: string;
  propertyType?: PropertyType;
  price: number;
  surface: number;
  address: string;
  description: string;
  bedrooms?: number;
  bathrooms?: number;
  floor?: PropertyFloor;
  parkingSpaces?: number;
  garageLevel?: GarageLevel;
};

function PropertyFormPreview({
  isPreviewable,
  operationLabel,
  spaceTypeLabel,
  propertyType,
  price,
  surface,
  address,
  description,
  bedrooms,
  bathrooms,
  floor,
  parkingSpaces,
  garageLevel,
}: PropertyFormPreviewProps) {
  if (!isPreviewable) {
    return (
      <div className="property-form-preview__empty" role="status">
        Completa el tipo de operación, el espacio, el precio, la superficie y la dirección
        para previsualizar tu anuncio.
      </div>
    );
  }

  return (
    <div className="property-form-preview">
      <PropertyCard
        property={{
          id: 'preview',
          title: `${spaceTypeLabel} en ${operationLabel.toLowerCase()}`,
          location: address,
          price,
          propertyType,
          bedrooms,
          bathrooms,
          floor,
          parkingSpaces,
          garageLevel,
          area: surface,
          images: [],
        }}
        showFavorite={false}
        showDetailsLink={false}
      />
      <section className="property-form-preview__description" aria-labelledby="preview-description-title">
        <h3 id="preview-description-title">Descripción</h3>
        <p>{description.trim() || 'La descripción de tu anuncio aparecerá aquí.'}</p>
      </section>
    </div>
  );
}

export default PropertyFormPreview;
