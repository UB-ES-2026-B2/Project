import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import SiteFooter from '../../components/landing/SiteFooter';
import SiteHeader from '../../components/landing/SiteHeader';
import { apiFetch } from '../api/client';
import {
  SAVED_SEARCHES_QUERY_KEY,
  buildSavedSearchUrl,
  formatSavedSearchSummary,
  type SavedSearch,
  type SavedSearchListResponse,
} from '../api/savedSearches';

const formatDate = (value: string) => new Intl.DateTimeFormat('es-ES', {
  dateStyle: 'medium',
}).format(new Date(value));

/** Panel de administración de búsquedas guardadas del usuario (US 1.8.2). */
function SavedSearchesPage() {
  const queryClient = useQueryClient();
  const [actionError, setActionError] = useState('');

  const {
    data: searches = [],
    isLoading,
    isError,
  } = useQuery({
    queryKey: SAVED_SEARCHES_QUERY_KEY,
    queryFn: async (): Promise<SavedSearch[]> => {
      const response = await apiFetch('/api/v1/saved-searches');
      if (!response.ok) throw new Error('No se pudieron cargar tus búsquedas guardadas.');
      const data = (await response.json()) as SavedSearchListResponse;
      return Array.isArray(data.items) ? data.items : [];
    },
  });

  const toggleNotifications = useMutation({
    mutationFn: async ({ id, notificationsEnabled }: { id: number; notificationsEnabled: boolean }) => {
      const response = await apiFetch(`/api/v1/saved-searches/${id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ notifications_enabled: notificationsEnabled }),
      });
      if (!response.ok) throw new Error('No se pudo actualizar el estado de los avisos.');
      return (await response.json()) as SavedSearch;
    },
    onMutate: async ({ id, notificationsEnabled }) => {
      setActionError('');
      await queryClient.cancelQueries({ queryKey: SAVED_SEARCHES_QUERY_KEY });
      const previous = queryClient.getQueryData<SavedSearch[]>(SAVED_SEARCHES_QUERY_KEY);
      queryClient.setQueryData<SavedSearch[]>(
        SAVED_SEARCHES_QUERY_KEY,
        (current = []) => current.map((item) => (
          item.id === id ? { ...item, notifications_enabled: notificationsEnabled } : item
        )),
      );
      return { previous };
    },
    onError: (_error, _variables, context) => {
      if (context?.previous) {
        queryClient.setQueryData(SAVED_SEARCHES_QUERY_KEY, context.previous);
      }
      setActionError('No se pudo actualizar el estado de los avisos. Inténtalo de nuevo.');
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: SAVED_SEARCHES_QUERY_KEY }),
  });

  const deleteSearch = useMutation({
    mutationFn: async (id: number) => {
      const response = await apiFetch(`/api/v1/saved-searches/${id}`, {
        method: 'DELETE',
      });
      if (!response.ok) throw new Error('No se pudo eliminar la búsqueda guardada.');
      return id;
    },
    onMutate: async (id) => {
      setActionError('');
      await queryClient.cancelQueries({ queryKey: SAVED_SEARCHES_QUERY_KEY });
      const previous = queryClient.getQueryData<SavedSearch[]>(SAVED_SEARCHES_QUERY_KEY);
      queryClient.setQueryData<SavedSearch[]>(
        SAVED_SEARCHES_QUERY_KEY,
        (current = []) => current.filter((item) => item.id !== id),
      );
      return { previous };
    },
    onError: (_error, _variables, context) => {
      if (context?.previous) {
        queryClient.setQueryData(SAVED_SEARCHES_QUERY_KEY, context.previous);
      }
      setActionError('No se pudo eliminar la búsqueda guardada. Inténtalo de nuevo.');
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: SAVED_SEARCHES_QUERY_KEY }),
  });

  return (
    <>
      <SiteHeader />
      <main className="saved-searches-page">
        <section className="page-hero" aria-labelledby="saved-searches-title">
          <div className="page-hero__inner saved-searches-page__hero-inner">
            <div>
              <p className="page-hero__eyebrow">LISTADO Y BÚSQUEDA</p>
              <h1 id="saved-searches-title" className="page-hero__title">
                Mis búsquedas guardadas
              </h1>
              <p className="page-hero__subtitle">
                Reabre tus búsquedas con un clic o gestiona tus avisos de novedades.
              </p>
            </div>
            <a className="create-property__submit" href="/anuncios#destacados">
              Nueva búsqueda
            </a>
          </div>
        </section>

        <div className="saved-searches-page__body">
          {actionError && (
            <p className="saved-searches-page__error" role="alert">
              {actionError}
            </p>
          )}

          {isLoading && (
            <p aria-busy="true">Cargando tus búsquedas guardadas…</p>
          )}

          {!isLoading && isError && (
            <p className="catalog-empty" role="alert">
              No se pudieron cargar tus búsquedas guardadas. Inténtalo de nuevo más tarde.
            </p>
          )}

          {!isLoading && !isError && searches.length === 0 && (
            <section className="favorites-empty">
              <h2>Todavía no tienes búsquedas guardadas</h2>
              <p>
                Aplica tus filtros favoritos en el catálogo y pulsa «Guardar búsqueda» para volver a ellos cuando quieras.
              </p>
              <a className="button button--accent" href="/anuncios#destacados">
                Explorar anuncios
              </a>
            </section>
          )}

        {!isLoading && !isError && searches.length > 0 && (
          <ul className="saved-searches-page__list" aria-label="Búsquedas guardadas">
            {searches.map((search) => (
              <li className="saved-search-card" key={search.id}>
                <div className="saved-search-card__info">
                  <div className="saved-search-card__title-row">
                    <h2>{search.name}</h2>
                    <time dateTime={search.created_at}>{formatDate(search.created_at)}</time>
                  </div>
                  <p className="saved-search-card__summary">
                    {formatSavedSearchSummary(search.filters)}
                  </p>
                </div>

                <div className="saved-search-card__actions">
                  <label className="switch saved-search-card__toggle">
                    <input
                      type="checkbox"
                      role="switch"
                      checked={search.notifications_enabled}
                      aria-label={`Avisos para ${search.name}`}
                      onChange={() => toggleNotifications.mutate({
                        id: search.id,
                        notificationsEnabled: !search.notifications_enabled,
                      })}
                    />
                    <span>{search.notifications_enabled ? 'Avisos activos' : 'Avisos desactivados'}</span>
                  </label>

                  <a
                    className="saved-search-card__view"
                    href={buildSavedSearchUrl(search.filters)}
                  >
                    Ver resultados
                  </a>

                  <button
                    type="button"
                    className="danger"
                    aria-label={`Eliminar ${search.name}`}
                    onClick={() => deleteSearch.mutate(search.id)}
                  >
                    Eliminar
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
        </div>
      </main>
      <SiteFooter />
    </>
  );
}

export default SavedSearchesPage;
