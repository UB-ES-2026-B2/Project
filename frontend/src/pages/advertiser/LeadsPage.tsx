import { useEffect, useState, type ChangeEvent } from 'react';
import SiteFooter from '../../../components/landing/SiteFooter';
import SiteHeader from '../../../components/landing/SiteHeader';
import { apiFetch } from '../../api/client';

/** Solicitud tal y como la devuelve `GET /api/v1/advertiser/leads`. */
export type AdvertiserLead = {
  id: number;
  property_id: number;
  property_title: string;
  sender_name: string;
  sender_email: string;
  sender_phone: string;
  message_type: string;
  message: string;
  is_read: boolean;
  created_at: string;
};

type LeadPage = { items: AdvertiserLead[]; total: number; unread_count: number };
type OwnListing = { id: number; title: string };

const TYPE_LABELS: Record<string, string> = {
  visit_request: 'Visita',
  info_request: 'Información',
  other: 'Otro',
};

const formatDate = (value: string) => new Intl.DateTimeFormat('es-ES', {
  dateStyle: 'medium',
  timeStyle: 'short',
}).format(new Date(value));

/** URL del listado con los filtros elegidos; solo añade los que tienen valor. */
export function leadsUrl(propertyId: string, onlyUnread: boolean): string {
  const params = new URLSearchParams({ page_size: '50' });
  if (propertyId) params.set('property_id', propertyId);
  if (onlyUnread) params.set('only_unread', 'true');
  return `/api/v1/advertiser/leads?${params}`;
}

/** Panel de solicitudes recibidas por el anunciante (US 2.2.2). */
function LeadsPage() {
  const [listings, setListings] = useState<OwnListing[]>([]);
  const [propertyId, setPropertyId] = useState('');
  const [onlyUnread, setOnlyUnread] = useState(false);
  const [page, setPage] = useState<LeadPage | null>(null);
  const [loadedUrl, setLoadedUrl] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [deletingIds, setDeletingIds] = useState<Set<number>>(() => new Set());
  const url = leadsUrl(propertyId, onlyUnread);

  useEffect(() => {
    let cancelled = false;
    apiFetch('/api/v1/properties/mine')
      .then((response) => (response.ok ? response.json() : { items: [] }))
      .then((data: { items: OwnListing[] }) => {
        if (!cancelled) setListings(data.items);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    apiFetch(url)
      .then((response) => {
        if (!response.ok) throw new Error();
        return response.json();
      })
      .then((data: LeadPage) => {
        if (cancelled) return;
        setPage(data);
        setError('');
        setLoadedUrl(url);
      })
      .catch(() => {
        if (cancelled) return;
        setError('No se han podido cargar las solicitudes.');
        setLoadedUrl(url);
      });
    return () => {
      cancelled = true;
    };
  }, [url]);

  const markAsRead = async (lead: AdvertiserLead) => {
    if (!page) return;
    const previous = page;
    setPage({
      ...page,
      items: page.items.map((item) => (item.id === lead.id ? { ...item, is_read: true } : item)),
      unread_count: Math.max(page.unread_count - 1, 0),
    });
    const response = await apiFetch(`/api/v1/advertiser/leads/${lead.id}/read`, {
      method: 'PATCH',
    }).catch(() => null);
    if (!response?.ok) {
      setPage(previous);
      setError('No se pudo marcar la solicitud como leída.');
    }
  };

  const deleteLead = async (lead: AdvertiserLead) => {
    setDeletingIds((current) => new Set(current).add(lead.id));
    const response = await apiFetch(`/api/v1/advertiser/leads/${lead.id}`, {
      method: 'DELETE',
    }).catch(() => null);
    if (response?.ok) {
      setPage((current) => current && ({
        ...current,
        items: current.items.filter((item) => item.id !== lead.id),
        total: Math.max(current.total - 1, 0),
        unread_count: lead.is_read ? current.unread_count : Math.max(current.unread_count - 1, 0),
      }));
      setError('');
    } else {
      setError('No se pudo eliminar la solicitud.');
    }
    setDeletingIds((current) => {
      const next = new Set(current);
      next.delete(lead.id);
      return next;
    });
  };

  const isLoading = loadedUrl !== url;
  const items = page?.items ?? [];

  return (
    <>
      <SiteHeader />
      <main className="leads-page">
        <div className="leads-page__header">
          <h1>Solicitudes recibidas</h1>
          {page && page.unread_count > 0 && (
            <span className="leads-page__unread">{page.unread_count} sin leer</span>
          )}
        </div>

        <div className="leads-page__filters">
          <label htmlFor="leads-property">Anuncio</label>
          <select
            id="leads-property"
            value={propertyId}
            onChange={(event: ChangeEvent<HTMLSelectElement>) => setPropertyId(event.target.value)}
          >
            <option value="">Todos mis anuncios</option>
            {listings.map((listing) => (
              <option key={listing.id} value={String(listing.id)}>{listing.title}</option>
            ))}
          </select>
          <label className="leads-page__toggle">
            <input
              type="checkbox"
              checked={onlyUnread}
              onChange={(event) => setOnlyUnread(event.target.checked)}
            />
            Solo sin leer
          </label>
        </div>

        {error && <p className="leads-page__error" role="alert">{error}</p>}
        {isLoading && <p aria-busy="true">Cargando solicitudes…</p>}
        {!isLoading && !error && items.length === 0 && (
          <div className="catalog-empty leads-page__empty">
            <h2>Todavía no tienes solicitudes</h2>
            <p>Cuando alguien te escriba desde la ficha de un anuncio, lo verás aquí.</p>
          </div>
        )}

        {items.length > 0 && (
          <ul className="leads-page__list" aria-label="Solicitudes">
            {items.map((lead) => (
              <li className={`lead-card${lead.is_read ? '' : ' is-new'}`} key={lead.id}>
                <div className="lead-card__top">
                  <a href={`/inmueble/${lead.property_id}`}>{lead.property_title}</a>
                  {!lead.is_read && <span className="lead-card__badge">Nueva</span>}
                  <span className="lead-card__type">{TYPE_LABELS[lead.message_type] ?? 'Otro'}</span>
                  <time dateTime={lead.created_at}>{formatDate(lead.created_at)}</time>
                </div>
                <p className="lead-card__sender"><strong>{lead.sender_name}</strong></p>
                <p className="lead-card__message">{lead.message}</p>
                <div className="lead-card__actions">
                  <a href={`mailto:${lead.sender_email}`}>{lead.sender_email}</a>
                  <a href={`tel:${lead.sender_phone}`}>{lead.sender_phone}</a>
                  {!lead.is_read && (
                    <button type="button" onClick={() => void markAsRead(lead)}>
                      Marcar como leída
                    </button>
                  )}
                </div>
                <button
                  type="button"
                  className="lead-card__delete"
                  aria-label={`Eliminar solicitud de ${lead.sender_name}`}
                  title="Eliminar solicitud"
                  disabled={deletingIds.has(lead.id)}
                  onClick={() => void deleteLead(lead)}
                >
                  <svg
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.8"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    aria-hidden="true"
                  >
                    <path d="M4 7h16M10 11v6m4-6v6M5 7l1 14h12l1-14M9 7V4h6v3" />
                  </svg>
                </button>
              </li>
            ))}
          </ul>
        )}
      </main>
      <SiteFooter />
    </>
  );
}

export default LeadsPage;
