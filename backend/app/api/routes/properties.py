import logging
from datetime import datetime
from decimal import Decimal
from typing import Annotated, Literal, Self

from botocore.exceptions import BotoCoreError, ClientError
from fastapi import APIRouter, Depends, HTTPException, Path, Query, Response, status
from pydantic import (
    BaseModel,
    ConfigDict,
    Field,
    HttpUrl,
    StringConstraints,
    computed_field,
    model_validator,
)
from sqlalchemy import ColumnElement, func, or_, select
from sqlalchemy.orm import Session

from app.api.routes.auth import CurrentUser
from app.core.config import Settings, get_settings
from app.db.session import get_db
from app.models.location import Location
from app.models.property import Property
from app.models.property_image import PropertyImage
from app.models.user import User
from app.services.geo import parse_bbox, validate_bounds
from app.services.media import s3_storage

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/v1/properties", tags=["properties"])
DbSession = Annotated[Session, Depends(get_db)]

Title = Annotated[str, StringConstraints(strip_whitespace=True, min_length=5, max_length=120)]
Price = Annotated[Decimal, Field(gt=0, le=Decimal("99999999.99"))]
ImageUrl = Annotated[HttpUrl, Field(max_length=500)]
PropertyDescription = Annotated[
    str, StringConstraints(strip_whitespace=True, min_length=1, max_length=10_000)
]
Address = Annotated[str, StringConstraints(strip_whitespace=True, min_length=5, max_length=160)]

CREATE_RESPONSES = {
    201: {"description": "Anuncio publicado"},
    401: {"description": "Sin token o token no válido"},
    422: {"description": "Datos del anuncio o ubicación no válidos"},
}


OperationType = Literal["sale", "rent"]
SortOrder = Literal["newest", "price_asc", "price_desc", "area_asc", "area_desc"]
PropertyType = Literal["flat", "house", "local", "office", "garage", "storage"]
Floor = Literal["ground", "1", "2", "attic"]
GarageLevel = Literal["basement_1", "street"]


def validate_property_attributes(
    property_type: PropertyType,
    bedrooms: int | None,
    bathrooms: int | None,
    floor: Floor | None,
    parking_spaces: int | None,
    garage_level: GarageLevel | None,
    require_complete: bool = True,
) -> None:
    if property_type in {"flat", "house"}:
        if require_complete and (bedrooms is None or bathrooms is None):
            raise ValueError("Pisos y casas requieren habitaciones y baños")
        if require_complete and property_type == "flat" and floor is None:
            raise ValueError("Los pisos requieren indicar la planta")
        if property_type == "house" and floor is not None:
            raise ValueError("Las casas no admiten planta")
        if parking_spaces is not None or garage_level is not None:
            raise ValueError("Las plazas y el nivel solo aplican a garajes")
    elif property_type == "garage":
        if require_complete and (parking_spaces is None or garage_level is None):
            raise ValueError("Los garajes requieren plazas y nivel")
        if bedrooms is not None or bathrooms is not None or floor is not None:
            raise ValueError("Habitaciones, baños y planta no aplican a garajes")
    elif property_type == "office":
        if any(value is not None for value in (bedrooms, floor, parking_spaces, garage_level)):
            raise ValueError("Solo los baños son opcionales para oficinas")
    elif any(
        value is not None for value in (bedrooms, bathrooms, floor, parking_spaces, garage_level)
    ):
        raise ValueError("Esta tipología no admite atributos específicos")


class PropertyCoordinates(BaseModel):
    model_config = ConfigDict(extra="forbid")

    latitude: float | None = Field(default=None, ge=-90, le=90)
    longitude: float | None = Field(default=None, ge=-180, le=180)

    @model_validator(mode="after")
    def validate_coordinate_pair(self) -> Self:
        coordinate_fields = {"latitude", "longitude"} & self.model_fields_set
        if len(coordinate_fields) == 1 or (self.latitude is None) != (self.longitude is None):
            raise ValueError(
                "Envía la latitud y la longitud juntas, con dos valores o con dos nulos"
            )
        return self


class PropertyCreate(PropertyCoordinates):
    """Datos necesarios para publicar un anuncio inmobiliario."""

    title: Title
    location_id: int = Field(ge=1)
    operation_type: OperationType
    property_type: PropertyType
    description: PropertyDescription
    address: Address
    price: Price
    bedrooms: int | None = Field(default=None, ge=0, le=50)
    bathrooms: int | None = Field(default=None, ge=0, le=50)
    floor: Floor | None = None
    parking_spaces: int | None = Field(default=None, ge=1, le=50)
    garage_level: GarageLevel | None = None
    area: int = Field(ge=1, le=100_000)
    image_url: ImageUrl | None = None

    @model_validator(mode="after")
    def validate_attributes_for_type(self) -> "PropertyCreate":
        validate_property_attributes(
            self.property_type,
            self.bedrooms,
            self.bathrooms,
            self.floor,
            self.parking_spaces,
            self.garage_level,
        )
        return self


class PropertyResponse(BaseModel):
    """Datos de una tarjeta de catálogo, incluidos los valores calculados."""

    model_config = ConfigDict(from_attributes=True)

    id: int
    owner_id: int | None = None
    title: str
    location: str
    price: float
    previous_price: float | None
    property_type: str | None = None
    bedrooms: int | None
    bathrooms: int | None
    floor: str | None
    parking_spaces: int | None
    garage_level: str | None
    area: int
    image_url: str | None
    is_active: bool = True

    @computed_field
    @property
    def price_per_m2(self) -> float:
        return round(self.price / self.area, 2)

    @computed_field
    @property
    def has_price_drop(self) -> bool:
        return self.previous_price is not None and self.previous_price > self.price


class PropertyDetailResponse(PropertyResponse):
    """Ficha completa del inmueble (US 5.1.1)."""

    operation_type: str | None
    property_type: str | None
    description: str | None
    address: str | None
    created_at: datetime
    images: list[str]


class PropertySummary(BaseModel):
    """Resumen para el mapa; el id es int porque properties.id es entero, no UUID."""

    id: int
    title: str
    price: float
    currency: Literal["EUR"] = "EUR"
    surface_m2: int
    rooms: int
    bathrooms: int
    thumbnail_url: str | None
    is_active: bool


DETAIL_RESPONSES = {404: {"description": "El inmueble no existe"}}


def image_urls(property_: Property) -> list[str]:
    """Fotos en orden (la primera es la portada); si no hay, la imagen de la tarjeta."""
    urls = [image.url for image in property_.images]
    if not urls and property_.image_url:
        urls = [property_.image_url]
    return urls


class PaginatedProperties(BaseModel):
    items: list[PropertyResponse]
    page: int
    limit: int
    total: int


class MapPinProperties(BaseModel):
    id: int
    price: float
    title: str
    thumbnail_url: str | None


class MapPinGeometry(BaseModel):
    type: Literal["Point"] = "Point"
    coordinates: tuple[float, float]


class MapPinFeature(BaseModel):
    type: Literal["Feature"] = "Feature"
    geometry: MapPinGeometry
    properties: MapPinProperties


class MapPinCollection(BaseModel):
    type: Literal["FeatureCollection"] = "FeatureCollection"
    features: list[MapPinFeature]


# Límite por consulta para evitar respuestas con miles de pines.
MAX_PINS = 500


SORT_COLUMNS = {
    "newest": (Property.created_at.desc(),),
    "price_asc": (Property.price.asc(),),
    "price_desc": (Property.price.desc(),),
    "area_asc": (Property.area.asc(),),
    "area_desc": (Property.area.desc(),),
}


def check_range(message: str, minimum: float | None, maximum: float | None) -> None:
    """Un rango con el mínimo por encima del máximo no tiene resultados posibles (US 1.5.1)."""
    if minimum is not None and maximum is not None and minimum > maximum:
        raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_CONTENT, detail=message)


def in_location(location_id: int) -> ColumnElement[bool]:
    # una ciudad abarca sus barrios y codigos postales, un barrio o un cp solo a si mismo
    area = select(Location.id).where(
        or_(Location.id == location_id, Location.parent_id == location_id)
    )
    return or_(Property.neighborhood_id.in_(area), Property.postal_code_id.in_(area))


def location_values(db: Session, location: Location) -> tuple[str, int | None, int | None]:
    """Convierte una ubicación seleccionada en los campos que usa el catálogo."""
    parent = db.get(Location, location.parent_id) if location.parent_id is not None else None
    location_text = f"{location.name}, {parent.name}" if parent is not None else location.name

    if location.type == "postal_code":
        return location_text, None, location.id
    # El filtro trata la ciudad como parte del área; se guarda en neighborhood_id
    # porque el modelo actual no tiene city_id (y US 6.1.1 no añade esa columna).
    return location_text, location.id, None


@router.post(
    "",
    status_code=status.HTTP_201_CREATED,
    response_model=PropertyResponse,
    responses=CREATE_RESPONSES,
)
def create_property(payload: PropertyCreate, user: CurrentUser, db: DbSession) -> Property:
    """Publica un inmueble asociado al usuario autenticado."""
    selected_location = db.get(Location, payload.location_id)
    if selected_location is None:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
            detail="La ubicación indicada no existe",
        )

    location_text, neighborhood_id, postal_code_id = location_values(db, selected_location)
    property_ = Property(
        operation_type=payload.operation_type,
        property_type=payload.property_type,
        description=payload.description,
        address=payload.address,
        title=payload.title,
        location=location_text,
        latitude=payload.latitude,
        longitude=payload.longitude,
        price=payload.price,
        previous_price=None,
        bedrooms=payload.bedrooms,
        bathrooms=payload.bathrooms,
        floor=payload.floor,
        parking_spaces=payload.parking_spaces,
        garage_level=payload.garage_level,
        area=payload.area,
        image_url=str(payload.image_url) if payload.image_url is not None else None,
        neighborhood_id=neighborhood_id,
        postal_code_id=postal_code_id,
        owner_id=user.id,
    )
    db.add(property_)
    db.commit()
    db.refresh(property_)
    return property_


@router.get("", response_model=PaginatedProperties)
def list_properties(
    db: DbSession,
    page: int = Query(default=1, ge=1),
    limit: int = Query(default=12, ge=1, le=50),
    location_id: int | None = Query(
        default=None,
        ge=1,
        le=2_147_483_647,
        description="Id de una sugerencia de GET /api/v1/locations/suggest",
    ),
    operation_type: Annotated[
        OperationType | None, Query(description="Compra (`sale`) o alquiler (`rent`)")
    ] = None,
    property_types: Annotated[
        list[PropertyType] | None,
        Query(description="Tipologías; se repite: `?property_types=flat&property_types=office`"),
    ] = None,
    sort: Annotated[
        SortOrder,
        Query(description="Orden: más recientes, precio o superficie (US 1.6)"),
    ] = "newest",
    min_price: Annotated[float | None, Query(ge=0, description="Precio mínimo (€)")] = None,
    max_price: Annotated[float | None, Query(ge=0, description="Precio máximo (€)")] = None,
    min_rooms: Annotated[int | None, Query(ge=0, le=50, description="Habitaciones mínimas")] = None,
    min_surface: Annotated[int | None, Query(ge=0, description="Superficie mínima (m²)")] = None,
    max_surface: Annotated[int | None, Query(ge=0, description="Superficie máxima (m²)")] = None,
    bbox: Annotated[
        str | None,
        Query(description="Límites geográficos min_lng,min_lat,max_lng,max_lat (WGS84)"),
    ] = None,
) -> PaginatedProperties:
    check_range("El precio mínimo no puede ser mayor que el máximo", min_price, max_price)
    check_range("La superficie mínima no puede ser mayor que la máxima", min_surface, max_surface)
    query = select(Property).where(Property.is_active.is_(True))
    if bbox is not None:
        min_lng, min_lat, max_lng, max_lat = parse_bbox(bbox)
        query = query.where(
            Property.latitude.between(min_lat, max_lat),
            Property.longitude.between(min_lng, max_lng),
        )
    if min_price is not None:
        query = query.where(Property.price >= min_price)
    if max_price is not None:
        query = query.where(Property.price <= max_price)
    if min_rooms is not None:
        query = query.where(Property.bedrooms >= min_rooms)
    if min_surface is not None:
        query = query.where(Property.area >= min_surface)
    if max_surface is not None:
        query = query.where(Property.area <= max_surface)
    if location_id is not None:
        query = query.where(in_location(location_id))
    if operation_type is not None:
        query = query.where(Property.operation_type == operation_type)
    if property_types:
        query = query.where(Property.property_type.in_(set(property_types)))

    total = db.scalar(select(func.count()).select_from(query.subquery())) or 0
    properties = db.scalars(
        query.order_by(*SORT_COLUMNS[sort], Property.id.desc())
        .offset((page - 1) * limit)
        .limit(limit)
    ).all()
    return PaginatedProperties(items=properties, page=page, limit=limit, total=total)


FORBIDDEN = "Solo el anunciante puede modificar este anuncio"
OWNER_RESPONSES = {
    401: {"description": "Sin token o token no válido"},
    403: {"description": FORBIDDEN},
    404: {"description": "El inmueble no existe"},
}
PathPropertyId = Annotated[int, Path(ge=1, le=2_147_483_647)]


class PropertyUpdate(PropertyCoordinates):
    """Campos que el anunciante puede cambiar; solo se actualizan los que llegan (US 6.3.1)."""

    title: Title | None = None
    operation_type: OperationType | None = None
    property_type: PropertyType | None = None
    description: PropertyDescription | None = None
    address: Address | None = None
    price: Price | None = None
    bedrooms: int | None = Field(default=None, ge=0, le=50)
    bathrooms: int | None = Field(default=None, ge=0, le=50)
    floor: Floor | None = None
    parking_spaces: int | None = Field(default=None, ge=1, le=50)
    garage_level: GarageLevel | None = None
    area: int | None = Field(default=None, ge=1, le=100_000)


class StatusUpdate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    is_active: bool


class MyProperties(BaseModel):
    items: list[PropertyResponse]


def owned_property(db: Session, property_id: int, user: User) -> Property:
    property_ = db.get(Property, property_id)
    if property_ is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="El inmueble no existe")
    if property_.owner_id != user.id:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail=FORBIDDEN)
    return property_


def apply_price(property_: Property, new_price: Decimal) -> None:
    """Una bajada guarda el precio anterior para la etiqueta de rebaja (US 1.1)."""
    current = Decimal(property_.price)
    if new_price < current:
        if property_.previous_price is None or Decimal(property_.previous_price) < current:
            property_.previous_price = current
    elif property_.previous_price is not None and new_price >= Decimal(property_.previous_price):
        property_.previous_price = None
    property_.price = new_price


@router.get("/mine", response_model=MyProperties, responses={401: OWNER_RESPONSES[401]})
def list_my_properties(user: CurrentUser, db: DbSession) -> MyProperties:
    """Anuncios del usuario, activos y desactivados, del más reciente al más antiguo."""
    properties = db.scalars(
        select(Property)
        .where(Property.owner_id == user.id)
        .order_by(Property.created_at.desc(), Property.id.desc())
    ).all()
    return MyProperties(items=[PropertyResponse.model_validate(p) for p in properties])


@router.patch("/{property_id}", response_model=PropertyResponse, responses=OWNER_RESPONSES)
def update_property(
    property_id: PathPropertyId, payload: PropertyUpdate, user: CurrentUser, db: DbSession
) -> Property:
    property_ = owned_property(db, property_id, user)
    changes = payload.model_dump(exclude_unset=True, exclude_none=True)
    attribute_fields = (
        "bedrooms",
        "bathrooms",
        "floor",
        "parking_spaces",
        "garage_level",
    )
    for field in attribute_fields:
        if field in payload.model_fields_set and getattr(payload, field) is None:
            changes[field] = None

    updated_type = changes.get("property_type", property_.property_type)
    attributes_changed = any(field in payload.model_fields_set for field in attribute_fields)
    should_validate_attributes = "property_type" in payload.model_fields_set or attributes_changed
    if updated_type is not None and should_validate_attributes:
        changing_type = updated_type != property_.property_type
        if changing_type:
            provided_attributes = {
                field: changes[field] for field in attribute_fields if field in changes
            }
            changes.update(dict.fromkeys(attribute_fields))
            changes.update(provided_attributes)
        attributes = {
            field: changes.get(field, getattr(property_, field)) for field in attribute_fields
        }
        try:
            validate_property_attributes(
                updated_type,
                **attributes,
                require_complete=changing_type,
            )
        except ValueError as error:
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
                detail=str(error),
            ) from error

    if "latitude" in payload.model_fields_set:
        # La pareja explícita de null elimina el pin. Omitirla conserva las coordenadas.
        changes.update(latitude=payload.latitude, longitude=payload.longitude)
    new_price = changes.pop("price", None)
    for field, value in changes.items():
        setattr(property_, field, value)
    if new_price is not None:
        apply_price(property_, new_price)
    db.commit()
    db.refresh(property_)
    return property_


@router.patch("/{property_id}/status", response_model=PropertyResponse, responses=OWNER_RESPONSES)
def update_status(
    property_id: PathPropertyId, payload: StatusUpdate, user: CurrentUser, db: DbSession
) -> Property:
    """Activa o desactiva el anuncio. Desactivado, deja de salir en el catálogo."""
    property_ = owned_property(db, property_id, user)
    property_.is_active = payload.is_active
    db.commit()
    db.refresh(property_)
    return property_


@router.delete(
    "/{property_id}",
    status_code=status.HTTP_204_NO_CONTENT,
    response_class=Response,
    responses=OWNER_RESPONSES,
)
def delete_property(
    property_id: PathPropertyId,
    user: CurrentUser,
    db: DbSession,
    settings: Annotated[Settings, Depends(get_settings)],
) -> Response:
    """Borra el anuncio, sus fotos y los favoritos que lo apuntaban."""
    property_ = owned_property(db, property_id, user)
    keys = [image.s3_key for image in property_.images if image.s3_key]
    db.delete(property_)
    db.commit()
    if keys and settings.media_bucket:
        storage = s3_storage(settings.media_bucket, settings.aws_region)
        for key in keys:
            try:
                storage.delete(key)
            except (BotoCoreError, ClientError) as error:
                logger.warning("No se pudo borrar %s de S3: %s", key, error)
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.get("/map-pins", response_model=MapPinCollection)
def list_map_pins(
    db: DbSession,
    min_lat: float,
    max_lat: float,
    min_lng: float,
    max_lng: float,
    zoom: Annotated[int | None, Query(ge=0, le=22)] = None,
    location_id: int | None = Query(default=None, ge=1, le=2_147_483_647),
    operation_type: OperationType | None = None,
    property_types: Annotated[list[PropertyType] | None, Query()] = None,
    min_price: Annotated[float | None, Query(ge=0)] = None,
    max_price: Annotated[float | None, Query(ge=0)] = None,
    min_rooms: Annotated[int | None, Query(ge=0, le=50)] = None,
    min_surface: Annotated[int | None, Query(ge=0)] = None,
    max_surface: Annotated[int | None, Query(ge=0)] = None,
) -> MapPinCollection:
    """Devuelve los pines que cumplen los filtros dentro de los límites del mapa."""
    validate_bounds(min_lng, min_lat, max_lng, max_lat)
    check_range("El precio mínimo no puede ser mayor que el máximo", min_price, max_price)
    check_range("La superficie mínima no puede ser mayor que la máxima", min_surface, max_surface)
    # Se valida zoom para el cliente. El agrupamiento por nivel de zoom queda pendiente.
    cover_url = (
        select(PropertyImage.url)
        .where(PropertyImage.property_id == Property.id)
        .order_by(PropertyImage.position, PropertyImage.id)
        .limit(1)
        .scalar_subquery()
    )
    query = select(
        Property.id,
        Property.price,
        Property.title,
        Property.latitude,
        Property.longitude,
        func.coalesce(cover_url, Property.image_url).label("thumbnail_url"),
    ).where(
        Property.is_active.is_(True),
        Property.latitude.between(min_lat, max_lat),
        Property.longitude.between(min_lng, max_lng),
    )
    if location_id is not None:
        query = query.where(in_location(location_id))
    if operation_type is not None:
        query = query.where(Property.operation_type == operation_type)
    if property_types:
        query = query.where(Property.property_type.in_(set(property_types)))
    if min_price is not None:
        query = query.where(Property.price >= min_price)
    if max_price is not None:
        query = query.where(Property.price <= max_price)
    if min_rooms is not None:
        query = query.where(Property.bedrooms >= min_rooms)
    if min_surface is not None:
        query = query.where(Property.area >= min_surface)
    if max_surface is not None:
        query = query.where(Property.area <= max_surface)
    query = query.order_by(Property.id).limit(MAX_PINS)

    return MapPinCollection(
        features=[
            MapPinFeature(
                geometry=MapPinGeometry(coordinates=(row.longitude, row.latitude)),
                properties=MapPinProperties(
                    id=row.id, price=row.price, title=row.title, thumbnail_url=row.thumbnail_url
                ),
            )
            for row in db.execute(query)
        ]
    )


@router.get("/{property_id}", response_model=PropertyDetailResponse, responses=DETAIL_RESPONSES)
def get_property(
    db: DbSession,
    property_id: Annotated[int, Path(ge=1, le=2_147_483_647)],
) -> PropertyDetailResponse:
    """Ficha del inmueble. Un anuncio desactivado se devuelve con `is_active: false`."""
    property_ = db.get(Property, property_id)
    if property_ is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="El inmueble no existe")
    base = PropertyResponse.model_validate(property_).model_dump(
        exclude={"price_per_m2", "has_price_drop", "property_type"}
    )
    return PropertyDetailResponse(
        **base,
        operation_type=property_.operation_type,
        property_type=property_.property_type,
        description=property_.description,
        address=property_.address,
        created_at=property_.created_at,
        images=image_urls(property_),
    )


@router.get("/{property_id}/summary", response_model=PropertySummary, responses=DETAIL_RESPONSES)
def get_property_summary(db: DbSession, property_id: PathPropertyId) -> PropertySummary:
    """Resumen ligero del mapa; el id es int porque properties.id no es UUID."""
    cover = (
        select(PropertyImage.url)
        .where(PropertyImage.property_id == Property.id)
        .order_by(PropertyImage.position, PropertyImage.id)
        .limit(1)
        .scalar_subquery()
    )
    row = db.execute(
        select(
            Property.id,
            Property.title,
            Property.price,
            Property.area,
            Property.bedrooms,
            Property.bathrooms,
            func.coalesce(cover, Property.image_url),
            Property.is_active,
        ).where(Property.id == property_id)
    ).one_or_none()
    if row is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="El inmueble no existe")
    return PropertySummary(
        id=row[0],
        title=row[1],
        price=float(row[2]),
        surface_m2=row[3],
        rooms=row[4],
        bathrooms=row[5],
        thumbnail_url=row[6],
        is_active=row[7],
    )
