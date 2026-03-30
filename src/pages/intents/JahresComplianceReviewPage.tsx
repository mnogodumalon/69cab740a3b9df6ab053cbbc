import { useState, useCallback, useMemo } from 'react';
import { useSearchParams } from 'react-router-dom';
import type { RegulatorienVerwaltung } from '@/types/app';
import { LOOKUP_OPTIONS } from '@/types/app';
import { LivingAppsService } from '@/services/livingAppsService';
import { useDashboardData } from '@/hooks/useDashboardData';
import { IntentWizardShell } from '@/components/IntentWizardShell';
import { StatusBadge } from '@/components/StatusBadge';
import { formatDate } from '@/lib/formatters';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Textarea } from '@/components/ui/textarea';
import {
  IconLeaf,
  IconUsers,
  IconBuildingBank,
  IconWorld,
  IconList,
  IconArrowRight,
  IconArrowLeft,
  IconCheck,
  IconArrowForwardUp,
  IconRefresh,
  IconHome,
  IconChevronDown,
  IconChevronUp,
  IconAlertTriangle,
} from '@tabler/icons-react';

// ---- Types ----------------------------------------------------------------

type CategoryKey = 'environmental' | 'social' | 'governance' | 'uebergreifend' | 'alle';

interface ChangeEntry {
  recordId: string;
  title: string;
  oldStatus: string | undefined;
  oldStatusLabel: string;
  newStatus: string;
  newStatusLabel: string;
  kategorie: string;
}

// ---- Helpers ---------------------------------------------------------------

const CATEGORY_META: Record<CategoryKey, { label: string; icon: React.ReactNode; color: string }> = {
  alle: {
    label: 'Alle Kategorien',
    icon: <IconList size={22} />,
    color: 'text-slate-600 bg-slate-100 border-slate-200',
  },
  environmental: {
    label: 'Environmental',
    icon: <IconLeaf size={22} />,
    color: 'text-green-700 bg-green-50 border-green-200',
  },
  social: {
    label: 'Social',
    icon: <IconUsers size={22} />,
    color: 'text-blue-700 bg-blue-50 border-blue-200',
  },
  governance: {
    label: 'Governance',
    icon: <IconBuildingBank size={22} />,
    color: 'text-violet-700 bg-violet-50 border-violet-200',
  },
  uebergreifend: {
    label: 'Übergreifend',
    icon: <IconWorld size={22} />,
    color: 'text-amber-700 bg-amber-50 border-amber-200',
  },
};

const STATUS_OPTIONS = LOOKUP_OPTIONS['regulatorien_verwaltung']['status_regulierung'];
const KATEGORIE_OPTIONS = LOOKUP_OPTIONS['regulatorien_verwaltung']['kategorie'];

function getLabelForKey(options: { key: string; label: string }[], key: string | undefined): string {
  if (!key) return '—';
  return options.find((o) => o.key === key)?.label ?? key;
}

function getStatusKey(reg: RegulatorienVerwaltung): string | undefined {
  const s = reg.fields.status_regulierung;
  if (!s) return undefined;
  if (typeof s === 'object' && 'key' in s) return s.key;
  return s as string;
}

function getKategorieKey(reg: RegulatorienVerwaltung): string | undefined {
  const k = reg.fields.kategorie;
  if (!k) return undefined;
  if (typeof k === 'object' && 'key' in k) return k.key;
  return k as string;
}

const WIZARD_STEPS = [
  { label: 'Prüfumfang' },
  { label: 'Prüfen' },
  { label: 'Zusammenfassung' },
];

// ---- Main Component --------------------------------------------------------

export default function JahresComplianceReviewPage() {
  const [searchParams] = useSearchParams();

  // Derive initial step from URL
  const initialStep = useMemo(() => {
    const urlStep = parseInt(searchParams.get('step') ?? '', 10);
    if (urlStep >= 1 && urlStep <= 3) return urlStep - 1;
    return 0;
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // Wizard state
  const [currentStep, setCurrentStep] = useState(initialStep);

  // Step 0: scope filters
  const [selectedCategory, setSelectedCategory] = useState<CategoryKey>('alle');
  const [includeAktiv, setIncludeAktiv] = useState(true);
  const [includeInVorbereitung, setIncludeInVorbereitung] = useState(true);
  const [includeVeraltet, setIncludeVeraltet] = useState(false);

  // Step 1: review queue state
  const [queueIndex, setQueueIndex] = useState(0);
  const [reviewedIds, setReviewedIds] = useState<Set<string>>(new Set());
  const [changes, setChanges] = useState<ChangeEntry[]>([]);
  // Local status overrides during review session
  const [localStatuses, setLocalStatuses] = useState<Record<string, string>>({});
  // Local anmerkungen overrides
  const [localAnmerkungen, setLocalAnmerkungen] = useState<Record<string, string>>({});
  const [actionLoading, setActionLoading] = useState<string | null>(null);
  const [actionSuccess, setActionSuccess] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [expandedDesc, setExpandedDesc] = useState(false);

  const { regulatorienVerwaltung, loading, error, fetchAll } = useDashboardData();

  // ---- Derived data --------------------------------------------------------

  const filteredQueue = useMemo(() => {
    return regulatorienVerwaltung.filter((reg) => {
      const katKey = getKategorieKey(reg);
      if (selectedCategory !== 'alle' && katKey !== selectedCategory) return false;
      const statusKey = localStatuses[reg.record_id] ?? getStatusKey(reg);
      if (statusKey === 'aktiv' && !includeAktiv) return false;
      if (statusKey === 'in_vorbereitung' && !includeInVorbereitung) return false;
      if (statusKey === 'veraltet' && !includeVeraltet) return false;
      return true;
    });
  }, [regulatorienVerwaltung, selectedCategory, includeAktiv, includeInVorbereitung, includeVeraltet, localStatuses]);

  const categoryCountMap = useMemo(() => {
    const counts: Record<string, number> = { alle: 0 };
    regulatorienVerwaltung.forEach((reg) => {
      const katKey = getKategorieKey(reg) ?? 'uebergreifend';
      counts[katKey] = (counts[katKey] ?? 0) + 1;
      counts['alle'] = (counts['alle'] ?? 0) + 1;
    });
    return counts;
  }, [regulatorienVerwaltung]);

  const currentReg = filteredQueue[queueIndex] ?? null;
  const totalInQueue = filteredQueue.length;
  const reviewedCount = reviewedIds.size;

  // ---- Handlers ------------------------------------------------------------

  const handleStepChange = useCallback((step: number) => {
    setCurrentStep(step);
  }, []);

  const handleGoToReview = useCallback(() => {
    setQueueIndex(0);
    setReviewedIds(new Set());
    setChanges([]);
    setLocalStatuses({});
    setLocalAnmerkungen({});
    setExpandedDesc(false);
    setCurrentStep(1);
  }, []);

  const handleReset = useCallback(() => {
    setSelectedCategory('alle');
    setIncludeAktiv(true);
    setIncludeInVorbereitung(true);
    setIncludeVeraltet(false);
    setQueueIndex(0);
    setReviewedIds(new Set());
    setChanges([]);
    setLocalStatuses({});
    setLocalAnmerkungen({});
    setExpandedDesc(false);
    setCurrentStep(0);
  }, []);

  const handleStatusAction = useCallback(
    async (reg: RegulatorienVerwaltung, newStatusKey: string) => {
      const recordId = reg.record_id;
      const oldStatusKey = localStatuses[recordId] ?? getStatusKey(reg);
      const oldStatusLabel = getLabelForKey(STATUS_OPTIONS, oldStatusKey);
      const newStatusLabel = getLabelForKey(STATUS_OPTIONS, newStatusKey);
      const katKey = getKategorieKey(reg) ?? 'uebergreifend';
      const katLabel = getLabelForKey(KATEGORIE_OPTIONS, katKey);

      setActionLoading(recordId);
      setActionError(null);
      try {
        const anmerkungen = localAnmerkungen[recordId] ?? reg.fields.anmerkungen ?? '';
        await LivingAppsService.updateRegulatorienVerwaltungEntry(recordId, {
          status_regulierung: newStatusKey,
          anmerkungen: anmerkungen || undefined,
        });

        // Update local state optimistically
        setLocalStatuses((prev) => ({ ...prev, [recordId]: newStatusKey }));

        // Record change (only if status actually changed)
        if (oldStatusKey !== newStatusKey) {
          setChanges((prev) => {
            const existing = prev.findIndex((c) => c.recordId === recordId);
            const entry: ChangeEntry = {
              recordId,
              title: reg.fields.titel ?? recordId,
              oldStatus: oldStatusKey,
              oldStatusLabel,
              newStatus: newStatusKey,
              newStatusLabel,
              kategorie: katLabel,
            };
            if (existing >= 0) {
              const updated = [...prev];
              updated[existing] = entry;
              return updated;
            }
            return [...prev, entry];
          });
        }

        setReviewedIds((prev) => new Set([...prev, recordId]));
        setActionSuccess(recordId);
        setTimeout(() => {
          setActionSuccess(null);
          setExpandedDesc(false);
          // Auto-advance
          setQueueIndex((idx) => {
            const next = idx + 1;
            if (next < filteredQueue.length) return next;
            return idx;
          });
        }, 800);
      } catch {
        setActionError('Fehler beim Speichern. Bitte erneut versuchen.');
      } finally {
        setActionLoading(null);
      }
    },
    [localAnmerkungen, localStatuses, filteredQueue.length]
  );

  const handleMarkUnchanged = useCallback(
    async (reg: RegulatorienVerwaltung) => {
      const recordId = reg.record_id;
      const currentStatusKey = localStatuses[recordId] ?? getStatusKey(reg);
      // Save anmerkungen if changed
      const anmerkungen = localAnmerkungen[recordId];
      if (anmerkungen !== undefined && anmerkungen !== reg.fields.anmerkungen) {
        setActionLoading(recordId);
        try {
          await LivingAppsService.updateRegulatorienVerwaltungEntry(recordId, {
            anmerkungen,
            status_regulierung: currentStatusKey,
          });
        } catch {
          // non-fatal
        } finally {
          setActionLoading(null);
        }
      }
      setReviewedIds((prev) => new Set([...prev, recordId]));
      setActionSuccess(recordId);
      setTimeout(() => {
        setActionSuccess(null);
        setExpandedDesc(false);
        setQueueIndex((idx) => {
          const next = idx + 1;
          if (next < filteredQueue.length) return next;
          return idx;
        });
      }, 600);
    },
    [localAnmerkungen, localStatuses, filteredQueue.length]
  );

  const handleSkipAll = useCallback(() => {
    const allIds = new Set(filteredQueue.map((r) => r.record_id));
    setReviewedIds(allIds);
    setCurrentStep(2);
  }, [filteredQueue]);

  const allReviewed = totalInQueue > 0 && reviewedCount >= totalInQueue;

  // ---- Category card render ------------------------------------------------

  const categoryKeys: CategoryKey[] = ['alle', 'environmental', 'social', 'governance', 'uebergreifend'];

  // ---- Summary helpers -----------------------------------------------------

  const changesByKategorie = useMemo(() => {
    const grouped: Record<string, ChangeEntry[]> = {};
    changes.forEach((c) => {
      if (!grouped[c.kategorie]) grouped[c.kategorie] = [];
      grouped[c.kategorie].push(c);
    });
    return grouped;
  }, [changes]);

  const countAktiv = changes.filter((c) => c.newStatus === 'aktiv').length;
  const countVeraltet = changes.filter((c) => c.newStatus === 'veraltet').length;
  const countInVorbereitung = changes.filter((c) => c.newStatus === 'in_vorbereitung').length;
  const countUnchanged = reviewedCount - changes.length;

  // ---- Render --------------------------------------------------------------

  return (
    <IntentWizardShell
      title="Jahres-Compliance-Review"
      subtitle="Prüfe systematisch alle ESG-Regulatorien und aktualisiere deren Status."
      steps={WIZARD_STEPS}
      currentStep={currentStep + 1}
      onStepChange={(s) => handleStepChange(s - 1)}
      loading={loading}
      error={error}
      onRetry={fetchAll}
    >
      {/* ===== STEP 0: Scope ===== */}
      {currentStep === 0 && (
        <div className="space-y-6">
          <div>
            <h2 className="text-lg font-semibold mb-1">Prüfumfang festlegen</h2>
            <p className="text-sm text-muted-foreground">
              Wähle die ESG-Kategorie und die Status-Filter für deine Jahresüberprüfung.
            </p>
          </div>

          {/* Category Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {categoryKeys.map((catKey) => {
              const meta = CATEGORY_META[catKey];
              const count = categoryCountMap[catKey] ?? 0;
              const isSelected = selectedCategory === catKey;
              return (
                <button
                  key={catKey}
                  onClick={() => setSelectedCategory(catKey)}
                  className={`flex items-center gap-3 p-4 rounded-xl border-2 text-left transition-all w-full ${
                    isSelected
                      ? 'border-primary bg-primary/5 shadow-sm'
                      : 'border-border bg-card hover:border-primary/40'
                  }`}
                >
                  <div className={`w-10 h-10 rounded-lg flex items-center justify-center shrink-0 border ${meta.color}`}>
                    {meta.icon}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="font-medium text-sm truncate">{meta.label}</div>
                    <div className="text-xs text-muted-foreground">{count} Regulatorien</div>
                  </div>
                  {isSelected && (
                    <IconCheck size={18} className="text-primary shrink-0" />
                  )}
                </button>
              );
            })}
          </div>

          {/* Status Filters */}
          <div className="bg-muted/40 rounded-xl p-4 space-y-3 border border-border">
            <p className="text-sm font-medium">Welche Status sollen geprüft werden?</p>
            <div className="flex flex-wrap gap-4">
              <label className="flex items-center gap-2 cursor-pointer">
                <Checkbox
                  checked={includeAktiv}
                  onCheckedChange={(v) => setIncludeAktiv(Boolean(v))}
                />
                <span className="text-sm">Aktiv</span>
              </label>
              <label className="flex items-center gap-2 cursor-pointer">
                <Checkbox
                  checked={includeInVorbereitung}
                  onCheckedChange={(v) => setIncludeInVorbereitung(Boolean(v))}
                />
                <span className="text-sm">In Vorbereitung</span>
              </label>
              <label className="flex items-center gap-2 cursor-pointer">
                <Checkbox
                  checked={includeVeraltet}
                  onCheckedChange={(v) => setIncludeVeraltet(Boolean(v))}
                />
                <span className="text-sm">Veraltet</span>
              </label>
            </div>
          </div>

          {/* Summary + CTA */}
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pt-2">
            <div className="text-sm text-muted-foreground">
              <span className="text-foreground font-semibold text-base">{filteredQueue.length}</span> Regulatorien werden geprüft
            </div>
            <Button
              onClick={handleGoToReview}
              disabled={filteredQueue.length === 0}
              className="gap-2"
            >
              Prüfung starten
              <IconArrowRight size={16} />
            </Button>
          </div>
        </div>
      )}

      {/* ===== STEP 1: Review Queue ===== */}
      {currentStep === 1 && (
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
            <h2 className="text-lg font-semibold">Regulatorien prüfen</h2>
            <div className="text-sm text-muted-foreground">
              {reviewedCount} von {totalInQueue} geprüft
            </div>
          </div>

          {/* Progress bar */}
          <div className="w-full bg-muted rounded-full h-2 overflow-hidden">
            <div
              className="h-2 bg-primary rounded-full transition-all duration-500"
              style={{ width: totalInQueue > 0 ? `${(reviewedCount / totalInQueue) * 100}%` : '0%' }}
            />
          </div>

          {/* Queue navigation */}
          <div className="flex items-center justify-between text-sm text-muted-foreground">
            <button
              onClick={() => { setQueueIndex((i) => Math.max(0, i - 1)); setExpandedDesc(false); }}
              disabled={queueIndex === 0}
              className="flex items-center gap-1 px-3 py-1.5 rounded-lg border border-border disabled:opacity-40 hover:bg-muted transition-colors"
            >
              <IconArrowLeft size={14} />
              Zurück
            </button>
            <span>{queueIndex + 1} / {totalInQueue}</span>
            <button
              onClick={() => { setQueueIndex((i) => Math.min(totalInQueue - 1, i + 1)); setExpandedDesc(false); }}
              disabled={queueIndex >= totalInQueue - 1}
              className="flex items-center gap-1 px-3 py-1.5 rounded-lg border border-border disabled:opacity-40 hover:bg-muted transition-colors"
            >
              Weiter
              <IconArrowRight size={14} />
            </button>
          </div>

          {/* Current Regulation Card */}
          {currentReg ? (
            <div className="border border-border rounded-2xl overflow-hidden bg-card">
              {/* Card Header */}
              <div className="p-5 border-b border-border">
                <div className="flex flex-wrap items-start gap-2 mb-3">
                  {reviewedIds.has(currentReg.record_id) && (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 bg-green-100 text-green-700 border border-green-200 rounded-full text-xs font-medium">
                      <IconCheck size={12} stroke={2.5} /> Geprüft
                    </span>
                  )}
                  <StatusBadge
                    statusKey={localStatuses[currentReg.record_id] ?? getStatusKey(currentReg)}
                    label={getLabelForKey(STATUS_OPTIONS, localStatuses[currentReg.record_id] ?? getStatusKey(currentReg))}
                  />
                  {getKategorieKey(currentReg) && (
                    <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium border ${CATEGORY_META[getKategorieKey(currentReg) as CategoryKey]?.color ?? 'bg-gray-100 text-gray-600 border-gray-200'}`}>
                      {getLabelForKey(KATEGORIE_OPTIONS, getKategorieKey(currentReg))}
                    </span>
                  )}
                </div>
                <h3 className="text-xl font-bold leading-tight">
                  {currentReg.fields.titel ?? '(Kein Titel)'}
                </h3>
              </div>

              {/* Card Body */}
              <div className="p-5 space-y-4">
                {/* Meta grid */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
                  {currentReg.fields.rechtsgrundlage && (
                    <div>
                      <span className="text-muted-foreground block text-xs mb-0.5">Rechtsgrundlage / Quelle</span>
                      <span className="font-medium truncate block min-w-0">{currentReg.fields.rechtsgrundlage}</span>
                    </div>
                  )}
                  {currentReg.fields.geltungsbereich && (
                    <div>
                      <span className="text-muted-foreground block text-xs mb-0.5">Geltungsbereich</span>
                      <span className="font-medium truncate block min-w-0">{currentReg.fields.geltungsbereich}</span>
                    </div>
                  )}
                  {currentReg.fields.gueltig_ab && (
                    <div>
                      <span className="text-muted-foreground block text-xs mb-0.5">Gültig ab</span>
                      <span className="font-medium">{formatDate(currentReg.fields.gueltig_ab)}</span>
                    </div>
                  )}
                  {currentReg.fields.gueltig_bis && (
                    <div>
                      <span className="text-muted-foreground block text-xs mb-0.5">Gültig bis</span>
                      <span className="font-medium">{formatDate(currentReg.fields.gueltig_bis)}</span>
                    </div>
                  )}
                  {currentReg.fields.berichtspflicht_turnus && (
                    <div>
                      <span className="text-muted-foreground block text-xs mb-0.5">Berichtspflicht-Turnus</span>
                      <StatusBadge
                        statusKey={typeof currentReg.fields.berichtspflicht_turnus === 'object' ? currentReg.fields.berichtspflicht_turnus.key : currentReg.fields.berichtspflicht_turnus}
                        label={typeof currentReg.fields.berichtspflicht_turnus === 'object' ? currentReg.fields.berichtspflicht_turnus.label : currentReg.fields.berichtspflicht_turnus}
                      />
                    </div>
                  )}
                </div>

                {/* Beschreibung */}
                {currentReg.fields.beschreibung && (
                  <div>
                    <span className="text-muted-foreground block text-xs mb-1">Beschreibung</span>
                    <div className="text-sm">
                      <p className={expandedDesc ? '' : 'line-clamp-3'}>
                        {currentReg.fields.beschreibung}
                      </p>
                      <button
                        onClick={() => setExpandedDesc((v) => !v)}
                        className="text-primary text-xs mt-1 flex items-center gap-1"
                      >
                        {expandedDesc ? (
                          <><IconChevronUp size={12} /> Weniger anzeigen</>
                        ) : (
                          <><IconChevronDown size={12} /> Mehr anzeigen</>
                        )}
                      </button>
                    </div>
                  </div>
                )}

                {/* Anmerkungen */}
                <div>
                  <label className="text-muted-foreground block text-xs mb-1">
                    Interne Anmerkungen (optional)
                  </label>
                  <Textarea
                    value={localAnmerkungen[currentReg.record_id] ?? currentReg.fields.anmerkungen ?? ''}
                    onChange={(e) =>
                      setLocalAnmerkungen((prev) => ({
                        ...prev,
                        [currentReg.record_id]: e.target.value,
                      }))
                    }
                    placeholder="Deine Notizen zu dieser Regulierung..."
                    className="text-sm resize-none"
                    rows={2}
                  />
                </div>

                {/* Error */}
                {actionError && (
                  <div className="flex items-center gap-2 text-sm text-destructive bg-destructive/10 rounded-lg px-3 py-2">
                    <IconAlertTriangle size={14} />
                    {actionError}
                  </div>
                )}

                {/* Action Buttons */}
                <div className="flex flex-wrap gap-2 pt-1">
                  {actionSuccess === currentReg.record_id ? (
                    <div className="flex items-center gap-2 text-green-700 text-sm font-medium px-4 py-2 bg-green-50 border border-green-200 rounded-lg">
                      <IconCheck size={16} stroke={2.5} />
                      Gespeichert
                    </div>
                  ) : (
                    <>
                      <Button
                        size="sm"
                        className="bg-green-600 hover:bg-green-700 text-white gap-1.5"
                        disabled={actionLoading === currentReg.record_id}
                        onClick={() => handleStatusAction(currentReg, 'aktiv')}
                      >
                        <IconCheck size={14} />
                        Als Aktiv markieren
                      </Button>
                      <Button
                        size="sm"
                        className="bg-amber-500 hover:bg-amber-600 text-white gap-1.5"
                        disabled={actionLoading === currentReg.record_id}
                        onClick={() => handleStatusAction(currentReg, 'in_vorbereitung')}
                      >
                        In Vorbereitung
                      </Button>
                      <Button
                        size="sm"
                        className="bg-slate-400 hover:bg-slate-500 text-white gap-1.5"
                        disabled={actionLoading === currentReg.record_id}
                        onClick={() => handleStatusAction(currentReg, 'veraltet')}
                      >
                        Als Veraltet markieren
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        className="gap-1.5"
                        disabled={actionLoading === currentReg.record_id}
                        onClick={() => handleMarkUnchanged(currentReg)}
                      >
                        <IconCheck size={14} />
                        Unverändert
                      </Button>
                    </>
                  )}
                </div>
              </div>
            </div>
          ) : (
            <div className="text-center py-12 text-muted-foreground text-sm">
              Keine Regulatorien in dieser Auswahl.
            </div>
          )}

          {/* Bottom Navigation */}
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pt-2">
            <Button variant="outline" onClick={() => setCurrentStep(0)} className="gap-2">
              <IconArrowLeft size={15} />
              Scope ändern
            </Button>
            <div className="flex gap-2 flex-wrap">
              <Button variant="ghost" size="sm" onClick={handleSkipAll} className="text-muted-foreground gap-1.5">
                <IconArrowForwardUp size={15} />
                Alle überspringen
              </Button>
              {(allReviewed || reviewedCount > 0) && (
                <Button onClick={() => setCurrentStep(2)} className="gap-2">
                  Zur Zusammenfassung
                  <IconArrowRight size={15} />
                </Button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ===== STEP 2: Summary ===== */}
      {currentStep === 2 && (
        <div className="space-y-6">
          <div>
            <h2 className="text-lg font-semibold mb-1">Zusammenfassung</h2>
            <p className="text-sm text-muted-foreground">
              Deine Jahres-Compliance-Review ist abgeschlossen.
            </p>
          </div>

          {/* Hero Number */}
          <div className="bg-primary/5 border border-primary/20 rounded-2xl p-6 text-center">
            <div className="text-5xl font-bold text-primary mb-1">{reviewedCount}</div>
            <div className="text-sm text-muted-foreground">Regulatorien geprüft</div>
          </div>

          {/* Outcome Counts */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="bg-card border border-border rounded-xl p-4 text-center">
              <div className="text-2xl font-bold text-green-700">{countAktiv}</div>
              <div className="text-xs text-muted-foreground mt-0.5">→ Aktiv</div>
            </div>
            <div className="bg-card border border-border rounded-xl p-4 text-center">
              <div className="text-2xl font-bold text-amber-600">{countInVorbereitung}</div>
              <div className="text-xs text-muted-foreground mt-0.5">→ In Vorbereitung</div>
            </div>
            <div className="bg-card border border-border rounded-xl p-4 text-center">
              <div className="text-2xl font-bold text-slate-500">{countVeraltet}</div>
              <div className="text-xs text-muted-foreground mt-0.5">→ Veraltet</div>
            </div>
            <div className="bg-card border border-border rounded-xl p-4 text-center">
              <div className="text-2xl font-bold text-muted-foreground">{countUnchanged < 0 ? 0 : countUnchanged}</div>
              <div className="text-xs text-muted-foreground mt-0.5">Unverändert</div>
            </div>
          </div>

          {/* Changes List */}
          {changes.length > 0 && (
            <div>
              <h3 className="text-sm font-semibold mb-3">Statusänderungen ({changes.length})</h3>
              <div className="space-y-4">
                {Object.entries(changesByKategorie).map(([kategorie, entries]) => (
                  <div key={kategorie}>
                    <div className="text-xs font-medium text-muted-foreground uppercase tracking-wide mb-2">
                      {kategorie}
                    </div>
                    <div className="border border-border rounded-xl overflow-hidden divide-y divide-border">
                      {entries.map((c) => (
                        <div key={c.recordId} className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 p-3 bg-card">
                          <span className="text-sm font-medium truncate min-w-0 flex-1">{c.title}</span>
                          <div className="flex items-center gap-2 shrink-0">
                            <StatusBadge statusKey={c.oldStatus} label={c.oldStatusLabel} />
                            <IconArrowRight size={14} className="text-muted-foreground" />
                            <StatusBadge statusKey={c.newStatus} label={c.newStatusLabel} />
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {changes.length === 0 && reviewedCount > 0 && (
            <div className="text-center py-6 text-muted-foreground text-sm bg-muted/30 rounded-xl border border-border">
              Keine Statusänderungen vorgenommen — alle Regulatorien als unverändert markiert.
            </div>
          )}

          {/* Action Buttons */}
          <div className="flex flex-col sm:flex-row gap-3 pt-2">
            <Button onClick={handleReset} variant="outline" className="gap-2">
              <IconRefresh size={15} />
              Neue Überprüfung starten
            </Button>
            <a href="#/">
              <Button variant="ghost" className="gap-2 w-full sm:w-auto">
                <IconHome size={15} />
                Zur Übersicht
              </Button>
            </a>
          </div>
        </div>
      )}
    </IntentWizardShell>
  );
}
