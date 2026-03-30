import { useState, useMemo } from 'react';
import { useDashboardData } from '@/hooks/useDashboardData';
import type { RegulatorienVerwaltung } from '@/types/app';
import { LOOKUP_OPTIONS } from '@/types/app';
import { LivingAppsService } from '@/services/livingAppsService';
import { AI_PHOTO_SCAN, AI_PHOTO_LOCATION } from '@/config/ai-features';
import { formatDate } from '@/lib/formatters';
import { StatCard } from '@/components/StatCard';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { RegulatorienVerwaltungDialog } from '@/components/dialogs/RegulatorienVerwaltungDialog';
import { RegulatorienVerwaltungViewDialog } from '@/components/dialogs/RegulatorienVerwaltungViewDialog';
import { Skeleton } from '@/components/ui/skeleton';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  IconAlertCircle, IconPlus, IconLeaf, IconUsers, IconBuildingBank,
  IconWorld, IconSearch, IconTrash, IconEye, IconFileText,
  IconCalendar, IconCheck, IconHourglass, IconArchive,
  IconRocket, IconChevronRight, IconClipboardCheck, IconCalendarStats,
} from '@tabler/icons-react';

const ESG_CATEGORIES = [
  {
    key: 'environmental',
    label: 'Environmental',
    sublabel: 'Umwelt',
    Icon: IconLeaf,
    color: 'text-emerald-600',
    bg: 'bg-emerald-50',
    border: 'border-emerald-200',
    countBg: 'bg-emerald-100',
  },
  {
    key: 'social',
    label: 'Social',
    sublabel: 'Soziales',
    Icon: IconUsers,
    color: 'text-blue-600',
    bg: 'bg-blue-50',
    border: 'border-blue-200',
    countBg: 'bg-blue-100',
  },
  {
    key: 'governance',
    label: 'Governance',
    sublabel: 'Unternehmensführung',
    Icon: IconBuildingBank,
    color: 'text-violet-600',
    bg: 'bg-violet-50',
    border: 'border-violet-200',
    countBg: 'bg-violet-100',
  },
  {
    key: 'uebergreifend',
    label: 'Übergreifend',
    sublabel: '',
    Icon: IconWorld,
    color: 'text-amber-600',
    bg: 'bg-amber-50',
    border: 'border-amber-200',
    countBg: 'bg-amber-100',
  },
] as const;

type CategoryKey = typeof ESG_CATEGORIES[number]['key'];
type StatusFilter = 'alle' | 'aktiv' | 'in_vorbereitung' | 'veraltet';

function getStatusStyle(key: string | undefined): string {
  switch (key) {
    case 'aktiv': return 'bg-emerald-100 text-emerald-700 border border-emerald-200';
    case 'in_vorbereitung': return 'bg-amber-100 text-amber-700 border border-amber-200';
    case 'veraltet': return 'bg-gray-100 text-gray-500 border border-gray-200';
    default: return 'bg-gray-100 text-gray-500 border border-gray-200';
  }
}

export default function DashboardOverview() {
  const { regulatorienVerwaltung, loading, error, fetchAll } = useDashboardData();

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('alle');
  const [createOpen, setCreateOpen] = useState(false);
  const [createCategory, setCreateCategory] = useState<CategoryKey | null>(null);
  const [editRecord, setEditRecord] = useState<RegulatorienVerwaltung | null>(null);
  const [viewRecord, setViewRecord] = useState<RegulatorienVerwaltung | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<RegulatorienVerwaltung | null>(null);

  const stats = useMemo(() => ({
    total: regulatorienVerwaltung.length,
    aktiv: regulatorienVerwaltung.filter(r => r.fields.status_regulierung?.key === 'aktiv').length,
    inVorbereitung: regulatorienVerwaltung.filter(r => r.fields.status_regulierung?.key === 'in_vorbereitung').length,
    veraltet: regulatorienVerwaltung.filter(r => r.fields.status_regulierung?.key === 'veraltet').length,
  }), [regulatorienVerwaltung]);

  const filtered = useMemo(() => {
    let items = regulatorienVerwaltung;
    if (statusFilter !== 'alle') {
      items = items.filter(r => r.fields.status_regulierung?.key === statusFilter);
    }
    if (search.trim()) {
      const q = search.toLowerCase();
      items = items.filter(r =>
        r.fields.titel?.toLowerCase().includes(q) ||
        r.fields.rechtsgrundlage?.toLowerCase().includes(q) ||
        r.fields.geltungsbereich?.toLowerCase().includes(q)
      );
    }
    return items;
  }, [regulatorienVerwaltung, statusFilter, search]);

  const byCategory = useMemo(() => {
    const map: Record<string, RegulatorienVerwaltung[]> = {};
    for (const cat of ESG_CATEGORIES) map[cat.key] = [];
    for (const r of filtered) {
      const k = r.fields.kategorie?.key ?? 'uebergreifend';
      if (k in map) map[k].push(r);
      else map['uebergreifend'].push(r);
    }
    return map;
  }, [filtered]);

  const handleCreate = async (fields: RegulatorienVerwaltung['fields']) => {
    await LivingAppsService.createRegulatorienVerwaltungEntry(fields);
    fetchAll();
  };

  const handleEdit = async (fields: RegulatorienVerwaltung['fields']) => {
    if (!editRecord) return;
    await LivingAppsService.updateRegulatorienVerwaltungEntry(editRecord.record_id, fields);
    fetchAll();
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    await LivingAppsService.deleteRegulatorienVerwaltungEntry(deleteTarget.record_id);
    setDeleteTarget(null);
    fetchAll();
  };

  const openCreate = (catKey?: CategoryKey) => {
    setCreateCategory(catKey ?? null);
    setCreateOpen(true);
  };

  const createDefaultValues = useMemo(() => {
    if (!createCategory) return undefined;
    const opt = LOOKUP_OPTIONS['regulatorien_verwaltung']?.kategorie?.find(o => o.key === createCategory);
    return opt ? { kategorie: opt } : undefined;
  }, [createCategory]);

  if (loading) return <DashboardSkeleton />;
  if (error) return <DashboardError error={error} onRetry={fetchAll} />;

  return (
    <div className="space-y-6">
      {/* Workflows */}
      <div>
        <div className="flex items-center gap-2 mb-3">
          <IconRocket size={18} className="text-primary shrink-0" />
          <h2 className="text-sm font-semibold text-foreground">Workflows</h2>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <a
            href="#/intents/jahres-compliance-review"
            className="flex items-center gap-4 bg-card border border-border border-l-4 border-l-primary rounded-xl p-4 shadow-sm hover:shadow-md transition-shadow"
          >
            <div className="w-10 h-10 rounded-xl bg-primary/10 flex items-center justify-center shrink-0">
              <IconClipboardCheck size={20} className="text-primary" />
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold text-foreground truncate">Jahres-Compliance-Review</p>
              <p className="text-xs text-muted-foreground line-clamp-2">Regulatorien systematisch durchgehen, Status aktualisieren und Änderungen dokumentieren</p>
            </div>
            <IconChevronRight size={16} className="text-muted-foreground shrink-0" />
          </a>
          <a
            href="#/intents/berichtspflicht-terminplan"
            className="flex items-center gap-4 bg-card border border-border border-l-4 border-l-primary rounded-xl p-4 shadow-sm hover:shadow-md transition-shadow"
          >
            <div className="w-10 h-10 rounded-xl bg-primary/10 flex items-center justify-center shrink-0">
              <IconCalendarStats size={20} className="text-primary" />
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold text-foreground truncate">Berichtspflicht-Terminplan</p>
              <p className="text-xs text-muted-foreground line-clamp-2">Fällige Berichtspflichten für einen Zeitraum identifizieren und als erledigt abhaken</p>
            </div>
            <IconChevronRight size={16} className="text-muted-foreground shrink-0" />
          </a>
        </div>
      </div>

      {/* KPI row */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <StatCard
          title="Gesamt"
          value={String(stats.total)}
          description="Regulatorien"
          icon={<IconFileText size={18} className="text-muted-foreground" />}
        />
        <StatCard
          title="Aktiv"
          value={String(stats.aktiv)}
          description="In Kraft"
          icon={<IconCheck size={18} className="text-emerald-600" />}
        />
        <StatCard
          title="In Vorbereitung"
          value={String(stats.inVorbereitung)}
          description="Kommend"
          icon={<IconHourglass size={18} className="text-amber-600" />}
        />
        <StatCard
          title="Veraltet"
          value={String(stats.veraltet)}
          description="Außer Kraft"
          icon={<IconArchive size={18} className="text-muted-foreground" />}
        />
      </div>

      {/* Filter bar */}
      <div className="flex flex-wrap gap-3 items-center">
        <div className="relative flex-1 min-w-[180px] max-w-sm">
          <IconSearch size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground shrink-0 pointer-events-none" />
          <Input
            placeholder="Regulierung suchen…"
            value={search}
            onChange={e => setSearch(e.target.value)}
            className="pl-8"
          />
        </div>
        <div className="flex gap-2 flex-wrap">
          {(['alle', 'aktiv', 'in_vorbereitung', 'veraltet'] as StatusFilter[]).map(s => (
            <button
              key={s}
              onClick={() => setStatusFilter(s)}
              className={`px-3 py-1.5 rounded-full text-sm font-medium transition-colors border ${
                statusFilter === s
                  ? 'bg-primary text-primary-foreground border-primary'
                  : 'bg-background text-muted-foreground border-border hover:bg-accent'
              }`}
            >
              {s === 'alle' ? 'Alle' : s === 'aktiv' ? 'Aktiv' : s === 'in_vorbereitung' ? 'In Vorbereitung' : 'Veraltet'}
            </button>
          ))}
        </div>
        <Button onClick={() => openCreate()} size="sm" className="shrink-0">
          <IconPlus size={16} className="shrink-0" />
          <span className="hidden sm:inline ml-1">Neue Regulierung</span>
        </Button>
      </div>

      {/* Kanban board */}
      <div className="overflow-x-auto pb-2">
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4" style={{ minWidth: '280px' }}>
          {ESG_CATEGORIES.map(cat => {
            const cards = byCategory[cat.key] ?? [];
            return (
              <div key={cat.key} className="flex flex-col gap-3">
                {/* Column header */}
                <div className={`flex items-center justify-between px-4 py-3 rounded-2xl ${cat.bg} border ${cat.border}`}>
                  <div className="flex items-center gap-2 min-w-0">
                    <cat.Icon size={18} className={`${cat.color} shrink-0`} />
                    <div className="min-w-0">
                      <p className={`text-sm font-semibold ${cat.color} truncate`}>{cat.label}</p>
                      {cat.sublabel && (
                        <p className="text-xs text-muted-foreground truncate">{cat.sublabel}</p>
                      )}
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0 ml-2">
                    <span className={`text-xs font-semibold px-2 py-0.5 rounded-full ${cat.countBg} ${cat.color}`}>
                      {cards.length}
                    </span>
                    <button
                      onClick={() => openCreate(cat.key as CategoryKey)}
                      className={`p-1 rounded-lg ${cat.color} hover:bg-accent transition-colors`}
                      title="Neue Regulierung"
                    >
                      <IconPlus size={15} />
                    </button>
                  </div>
                </div>

                {/* Cards */}
                <div className="flex flex-col gap-2 min-h-[60px]">
                  {cards.length === 0 ? (
                    <div className="text-center py-10 text-muted-foreground text-sm border border-dashed border-border rounded-2xl">
                      Keine Einträge
                    </div>
                  ) : (
                    cards.map(r => (
                      <div
                        key={r.record_id}
                        className="bg-card border border-border rounded-2xl p-4 space-y-3 hover:shadow-sm transition-shadow overflow-hidden"
                      >
                        {/* Title & status */}
                        <div className="flex items-start gap-2">
                          <p className="text-sm font-semibold text-foreground leading-tight min-w-0 flex-1 truncate">
                            {r.fields.titel ?? '(Kein Titel)'}
                          </p>
                          {r.fields.status_regulierung && (
                            <span className={`text-xs px-2 py-0.5 rounded-full font-medium shrink-0 ${getStatusStyle(r.fields.status_regulierung.key)}`}>
                              {r.fields.status_regulierung.label}
                            </span>
                          )}
                        </div>

                        {/* Rechtsgrundlage */}
                        {r.fields.rechtsgrundlage && (
                          <p className="text-xs text-muted-foreground truncate">{r.fields.rechtsgrundlage}</p>
                        )}

                        {/* Meta */}
                        <div className="flex flex-wrap gap-2 text-xs text-muted-foreground">
                          {r.fields.gueltig_ab && (
                            <span className="flex items-center gap-1">
                              <IconCalendar size={12} className="shrink-0" />
                              ab {formatDate(r.fields.gueltig_ab)}
                            </span>
                          )}
                          {r.fields.berichtspflicht_turnus && (
                            <span className="bg-muted px-2 py-0.5 rounded-full shrink-0">
                              {r.fields.berichtspflicht_turnus.label}
                            </span>
                          )}
                        </div>

                        {/* Actions */}
                        <div className="flex items-center gap-1 pt-1 border-t border-border">
                          <button
                            onClick={() => setViewRecord(r)}
                            className="flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground transition-colors px-2 py-1 rounded-lg hover:bg-accent"
                          >
                            <IconEye size={13} className="shrink-0" />
                            Details
                          </button>
                          <button
                            onClick={() => setEditRecord(r)}
                            className="flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground transition-colors px-2 py-1 rounded-lg hover:bg-accent"
                          >
                            Bearbeiten
                          </button>
                          <button
                            onClick={() => setDeleteTarget(r)}
                            className="flex items-center gap-1 text-xs text-red-500 hover:text-red-600 transition-colors px-2 py-1 rounded-lg hover:bg-red-50 ml-auto"
                          >
                            <IconTrash size={13} className="shrink-0" />
                          </button>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Create dialog */}
      <RegulatorienVerwaltungDialog
        open={createOpen}
        onClose={() => { setCreateOpen(false); setCreateCategory(null); }}
        onSubmit={handleCreate}
        defaultValues={createDefaultValues}
        enablePhotoScan={AI_PHOTO_SCAN['RegulatorienVerwaltung']}
        enablePhotoLocation={AI_PHOTO_LOCATION['RegulatorienVerwaltung']}
      />

      {/* Edit dialog */}
      <RegulatorienVerwaltungDialog
        open={!!editRecord}
        onClose={() => setEditRecord(null)}
        onSubmit={handleEdit}
        defaultValues={editRecord?.fields}
        enablePhotoScan={AI_PHOTO_SCAN['RegulatorienVerwaltung']}
        enablePhotoLocation={AI_PHOTO_LOCATION['RegulatorienVerwaltung']}
      />

      {/* View dialog */}
      <RegulatorienVerwaltungViewDialog
        open={!!viewRecord}
        onClose={() => setViewRecord(null)}
        record={viewRecord}
        onEdit={(r: RegulatorienVerwaltung) => { setViewRecord(null); setEditRecord(r); }}
      />

      {/* Delete confirm */}
      <ConfirmDialog
        open={!!deleteTarget}
        title="Regulierung löschen"
        description={`Soll „${deleteTarget?.fields.titel ?? 'dieser Eintrag'}" wirklich gelöscht werden? Diese Aktion kann nicht rückgängig gemacht werden.`}
        onConfirm={handleDelete}
        onClose={() => setDeleteTarget(null)}
      />
    </div>
  );
}

function DashboardSkeleton() {
  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {[...Array(4)].map((_, i) => <Skeleton key={i} className="h-24 rounded-2xl" />)}
      </div>
      <div className="flex gap-3 flex-wrap">
        <Skeleton className="h-9 flex-1 max-w-sm rounded-lg" />
        <Skeleton className="h-9 w-48 rounded-full" />
        <Skeleton className="h-9 w-32 rounded-lg" />
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        {[...Array(4)].map((_, i) => <Skeleton key={i} className="h-72 rounded-2xl" />)}
      </div>
    </div>
  );
}

function DashboardError({ error, onRetry }: { error: Error; onRetry: () => void }) {
  return (
    <div className="flex flex-col items-center justify-center py-24 gap-4">
      <div className="w-12 h-12 rounded-2xl bg-destructive/10 flex items-center justify-center">
        <IconAlertCircle size={22} className="text-destructive" />
      </div>
      <div className="text-center">
        <h3 className="font-semibold text-foreground mb-1">Fehler beim Laden</h3>
        <p className="text-sm text-muted-foreground max-w-xs">{error.message}</p>
      </div>
      <Button variant="outline" size="sm" onClick={onRetry}>Erneut versuchen</Button>
    </div>
  );
}
