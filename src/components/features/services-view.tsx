'use client';

import { Clock, Pencil, Plus, Trash2 } from 'lucide-react';
import { useMemo, useState } from 'react';
import { CategoryBadge } from '@/components/ui/badges';
import { Button } from '@/components/ui/button';
import { formatARS } from '@/lib/formatters';
import { canAccessService, getAllowedRubros } from '@/lib/permissions';
import { useStudioStore } from '@/store/studio-store';
import type { ServiceCategory } from '@/types/studio';

export function ServicesView() {
  const currentUser = useStudioStore((s) => s.currentUser);
  const allServices = useStudioStore((s) => s.services);
  const openServiceModal = useStudioStore((s) => s.openServiceModal);
  const deleteService = useStudioStore((s) => s.deleteService);
  const openConfirmModal = useStudioStore((s) => s.openConfirmModal);

  const allowedRubros = getAllowedRubros(currentUser);
  const singleRubro = allowedRubros.length === 1 ? allowedRubros[0] : null;
  const categoryTabs: Array<'Todos' | ServiceCategory> = singleRubro
    ? [singleRubro]
    : ['Todos', ...allowedRubros];

  const [categoryFilter, setCategoryFilter] = useState<
    'Todos' | ServiceCategory
  >('Todos');

  const scopedServices = useMemo(
    () => allServices.filter((srv) => canAccessService(currentUser, srv)),
    [allServices, currentUser]
  );

  const filtered = useMemo(() => {
    if (singleRubro || categoryFilter === 'Todos') return scopedServices;
    return scopedServices.filter((srv) => srv.category === categoryFilter);
  }, [scopedServices, singleRubro, categoryFilter]);

  const handleDelete = (srvId: string) => {
    openConfirmModal(
      'Eliminar servicio',
      '¿Seguro que querés eliminar este servicio del catálogo?',
      () => deleteService(srvId)
    );
  };

  return (
    <div className="space-y-6 view-fade-in">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        {singleRubro ? (
          <div className="inline-flex items-center gap-2.5 bg-white px-4 py-2.5 rounded-2xl border border-beige-100 shadow-xs self-start">
            <span className="text-xs font-medium text-ink-secondary">
              Catálogo asignado:
            </span>
            <CategoryBadge category={singleRubro} />
          </div>
        ) : (
          <div className="inline-flex bg-white p-1.5 rounded-2xl border border-beige-100 shadow-xs self-start">
            {categoryTabs.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setCategoryFilter(cat)}
                className={`px-4 py-2 rounded-xl text-xs font-semibold transition-colors ${
                  categoryFilter === cat
                    ? 'bg-blush-50 text-blush-400'
                    : 'text-ink-secondary hover:text-ink-primary'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>
        )}

        <Button onClick={() => openServiceModal()}>
          <Plus className="w-4 h-4" />
          <span>Nuevo Servicio</span>
        </Button>
      </div>

      {filtered.length === 0 ? (
        <div className="bg-white rounded-3xl p-12 border border-beige-100 text-center space-y-3">
          <p className="text-sm text-ink-secondary">
            Todavía no hay servicios cargados en esta categoría.
          </p>
          <Button size="sm" onClick={() => openServiceModal()}>
            <Plus className="w-4 h-4" />
            <span>Agregar primer servicio</span>
          </Button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
          {filtered.map((srv) => (
            <div
              key={srv.id}
              className="bg-white rounded-3xl p-6 border border-beige-100 shadow-soft hover:border-blush-200 transition-colors flex flex-col justify-between gap-4"
            >
              <div>
                <div className="flex items-start justify-between gap-2">
                  <CategoryBadge category={srv.category} />
                  <div className="flex items-center gap-1">
                    <Button
                      variant="ghost"
                      size="icon"
                      title="Editar"
                      aria-label={`Editar ${srv.name}`}
                      onClick={() => openServiceModal(srv.id)}
                      className="p-1.5"
                    >
                      <Pencil className="w-4 h-4" />
                    </Button>
                    <Button
                      variant="danger"
                      size="icon"
                      title="Eliminar"
                      aria-label={`Eliminar ${srv.name}`}
                      onClick={() => handleDelete(srv.id)}
                      className="p-1.5"
                    >
                      <Trash2 className="w-4 h-4" />
                    </Button>
                  </div>
                </div>
                <h4 className="font-serif text-lg font-semibold text-ink-primary mt-3">
                  {srv.name}
                </h4>
                <p className="text-xs text-ink-secondary mt-1 leading-relaxed">
                  {srv.desc || 'Servicio profesional de salón.'}
                </p>
              </div>

              <div className="pt-4 border-t border-beige-100 flex items-center justify-between">
                <span className="font-serif text-xl font-semibold text-ink-primary tabular-nums">
                  {formatARS(srv.price)}
                </span>
                <span className="text-xs font-medium text-ink-muted flex items-center gap-1 bg-beige-50 px-2.5 py-1 rounded-full">
                  <Clock className="w-3.5 h-3.5 text-blush-300" />
                  {srv.duration} min
                </span>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
