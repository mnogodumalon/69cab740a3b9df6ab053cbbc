import { useState, useMemo, useCallback } from 'react';
import { useSearchParams } from 'react-router-dom';
import type { RegulatorienVerwaltung } from '@/types/app';
import { LivingAppsService } from '@/services/livingAppsService';
import { useDashboardData } from '@/hooks/useDashboardData';
import { IntentWizardShell } from '@/components/IntentWizardShell';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Checkbox } from '@/components/ui/checkbox';
import { Textarea } from '@/components/ui/textarea';
import {
  IconCalendar,
  IconChevronDown,
  IconChevronRight,
  IconCircleCheck,
  IconClipboardList,
  IconInfoCircle,
  IconRefresh,
} from '@tabler/icons-react';

// ─── Period definition ────────────────────────────────────────────────────────

type PeriodKey = 'monat' | 'quartal' | 'halbjahr' | 'jahr' | 'einmalig';

interface Period {
  key: PeriodKey;
  label: string;
  dateRange: string;
  turnusKeys: string[];
  startDate: Date | null;
  endDate: Date | null;
}

function buildPeriods(today: Date): Period[] {
  const year = today.getFullYear();
  const month = today.getMonth(); // 0-based

  // Aktueller Monat
  const monatStart = new Date(year, month, 1);
  const monatEnd = new Date(year, month + 1, 0);

  // Aktuelles Quartal
  const quarterIndex = Math.floor(month / 3);
  const quarterStart = new Date(year, quarterIndex * 3, 1);
  const quarterEnd = new Date(year, quarterIndex * 3 + 3, 0);

  // Aktuelles Halbjahr
  const halvYear = month < 6 ? 0 : 1;
  const halvStart = new Date(year, halvYear * 6, 1);
  const halvEnd = new Date(year, halvYear * 6 + 6, 0);

  // Aktuelles Jahr
  const yearStart = new Date(year, 0, 1);
  const yearEnd = new Date(year, 12, 0);

  const quarterLabels = ['Q1', 'Q2', 'Q3', 'Q4'];
  const halvLabels = ['H1', 'H2'];
  const monthNames = [
    'Januar', 'Februar', 'März', 'April', 'Mai', 'Juni',
    'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember',
  ];

  function fmt(d: Date) {
    return `${d.getDate().toString().padStart(2, '0')}.${(d.getMonth() + 1).toString().padStart(2, '0')}.${d.getFullYear()}`;
  }

  return [
    {
      key: 'monat',
      label: `Aktueller Monat`,
      dateRange: `${monthNames[month]} ${year} (${fmt(monatStart)} – ${fmt(monatEnd)})`,
      turnusKeys: ['monatlich'],
      startDate: monatStart,
      endDate: monatEnd,
    },
    {
      key: 'quartal',
      label: `Aktuelles Quartal`,
      dateRange: `${quarterLabels[quarterIndex]} ${year} (${fmt(quarterStart)} – ${fmt(quarterEnd)})`,
      turnusKeys: ['monatlich', 'quartalsweise'],
      startDate: quarterStart,
      endDate: quarterEnd,
    },
    {
      key: 'halbjahr',
      label: `Aktuelles Halbjahr`,
      dateRange: `${halvLabels[halvYear]} ${year} (${fmt(halvStart)} – ${fmt(halvEnd)})`,
      turnusKeys: ['monatlich', 'quartalsweise', 'halbjaehrlich'],
      startDate: halvStart,
      endDate: halvEnd,
    },
    {
      key: 'jahr',
      label: `Aktuelles Jahr`,
      dateRange: `${year} (${fmt(yearStart)} – ${fmt(yearEnd)})`,
      turnusKeys: ['monatlich', 'quartalsweise', 'halbjaehrlich', 'jaehrlich'],
      startDate: yearStart,
      endDate: yearEnd,
    },
    {
      key: 'einmalig',
      label: `Einmalig`,
      dateRange: `Alle einmaligen Berichtspflichten`,
      turnusKeys: ['einmalig'],
      startDate: null,
      endDate: null,
    },
  ];
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

function isValidForPeriod(reg: RegulatorienVerwaltung, period: Period): boolean {
  const { startDate, endDate, turnusKeys } = period;
  const turnus = reg.fields.berichtspflicht_turnus?.key;
  if (!turnus) return false;
  if (!turnusKeys.includes(turnus)) return false;
  if (reg.fields.status_regulierung?.key !== 'aktiv') return false;

  if (startDate !== null && endDate !== null) {
    // gueltig_ab ≤ period end AND (gueltig_bis null OR gueltig_bis ≥ period start)
    if (reg.fields.gueltig_ab) {
      const ab = new Date(reg.fields.gueltig_ab);
      if (ab > endDate) return false;
    }
    if (reg.fields.gueltig_bis) {
      const bis = new Date(reg.fields.gueltig_bis);
      if (bis < startDate) return false;
    }
  }

  return true;
}

const CATEGORY_CONFIG: Record<string, { label: string; borderClass: string; bgClass: string; textClass: string }> = {
  environmental: { label: 'Environmental', borderClass: 'border-l-emerald-500', bgClass: 'bg-emerald-50 dark:bg-emerald-950/30', textClass: 'text-emerald-700 dark:text-emerald-400' },
  social: { label: 'Social', borderClass: 'border-l-blue-500', bgClass: 'bg-blue-50 dark:bg-blue-950/30', textClass: 'text-blue-700 dark:text-blue-400' },
  governance: { label: 'Governance', borderClass: 'border-l-violet-500', bgClass: 'bg-violet-50 dark:bg-violet-950/30', textClass: 'text-violet-700 dark:text-violet-400' },
  uebergreifend: { label: 'Übergreifend', borderClass: 'border-l-amber-500', bgClass: 'bg-amber-50 dark:bg-amber-950/30', textClass: 'text-amber-700 dark:text-amber-400' },
};
const CATEGORY_ORDER = ['environmental', 'social', 'governance', 'uebergreifend'];

const TURNUS_LABELS: Record<string, string> = {
  jaehrlich: 'Jährlich',
  halbjaehrlich: 'Halbjährlich',
  quartalsweise: 'Quartalsweise',
  monatlich: 'Monatlich',
  einmalig: 'Einmalig',
};

function formatDate(dateStr?: string): string {
  if (!dateStr) return '–';
  try {
    const d = new Date(dateStr);
    return `${d.getDate().toString().padStart(2, '0')}.${(d.getMonth() + 1).toString().padStart(2, '0')}.${d.getFullYear()}`;
  } catch {
    return dateStr;
  }
}

// ─── Sub-components ───────────────────────────────────────────────────────────

interface RegCardProps {
  reg: RegulatorienVerwaltung;
  done: boolean;
  onToggleDone: (id: string) => void;
  anmerkung: string;
  onAnmerkungChange: (id: string, val: string) => void;
  onSaveAnmerkung: (id: string) => void;
  saving: boolean;
}

function RegCard({ reg, done, onToggleDone, anmerkung, onAnmerkungChange, onSaveAnmerkung, saving }: RegCardProps) {
  const [expanded, setExpanded] = useState(false);
  const catKey = reg.fields.kategorie?.key ?? 'uebergreifend';
  const cat = CATEGORY_CONFIG[catKey] ?? CATEGORY_CONFIG['uebergreifend'];

  return (
    <div
      className={`rounded-xl border border-l-4 ${cat.borderClass} bg-card overflow-hidden transition-shadow ${done ? 'opacity-70' : ''}`}
    >
      {/* Header row — always visible */}
      <div className="flex items-start gap-3 p-4">
        <div className="mt-0.5 shrink-0">
          <Checkbox
            id={`done-${reg.record_id}`}
            checked={done}
            onCheckedChange={() => onToggleDone(reg.record_id)}
          />
        </div>
        <div className="flex-1 min-w-0" onClick={() => setExpanded(v => !v)} role="button" tabIndex={0} onKeyDown={e => e.key === 'Enter' && setExpanded(v => !v)}>
          <div className="flex flex-wrap items-center gap-2 mb-1">
            <span className={`font-semibold text-sm truncate ${done ? 'line-through text-muted-foreground' : 'text-foreground'}`}>
              {reg.fields.titel ?? '(Kein Titel)'}
            </span>
            {reg.fields.berichtspflicht_turnus && (
              <Badge variant="secondary" className="text-xs shrink-0">
                {TURNUS_LABELS[reg.fields.berichtspflicht_turnus.key] ?? reg.fields.berichtspflicht_turnus.label}
              </Badge>
            )}
            {reg.fields.kategorie && (
              <span className={`text-xs font-medium px-2 py-0.5 rounded-full ${cat.bgClass} ${cat.textClass} shrink-0`}>
                {reg.fields.kategorie.label}
              </span>
            )}
          </div>
          {reg.fields.rechtsgrundlage && (
            <p className="text-xs text-muted-foreground truncate">{reg.fields.rechtsgrundlage}</p>
          )}
          {reg.fields.gueltig_ab && (
            <p className="text-xs text-muted-foreground mt-0.5">Gültig ab: {formatDate(reg.fields.gueltig_ab)}</p>
          )}
        </div>
        <button
          className="shrink-0 text-muted-foreground hover:text-foreground transition-colors p-1"
          onClick={() => setExpanded(v => !v)}
          aria-label={expanded ? 'Einklappen' : 'Aufklappen'}
        >
          {expanded ? <IconChevronDown size={16} /> : <IconChevronRight size={16} />}
        </button>
      </div>

      {/* Expanded details */}
      {expanded && (
        <div className="border-t px-4 pb-4 pt-3 space-y-3">
          {reg.fields.beschreibung && (
            <div>
              <p className="text-xs font-medium text-muted-foreground mb-1">Beschreibung</p>
              <p className="text-sm text-foreground">{reg.fields.beschreibung}</p>
            </div>
          )}
          {reg.fields.geltungsbereich && (
            <div>
              <p className="text-xs font-medium text-muted-foreground mb-1">Geltungsbereich</p>
              <p className="text-sm text-foreground">{reg.fields.geltungsbereich}</p>
            </div>
          )}
          <div>
            <p className="text-xs font-medium text-muted-foreground mb-1">Anmerkungen</p>
            <Textarea
              value={anmerkung}
              onChange={e => onAnmerkungChange(reg.record_id, e.target.value)}
              placeholder="Notizen zur Berichtspflicht…"
              className="text-sm resize-none"
              rows={3}
            />
            <div className="flex justify-end mt-2">
              <Button
                size="sm"
                variant="outline"
                onClick={() => onSaveAnmerkung(reg.record_id)}
                disabled={saving}
              >
                {saving ? 'Wird gespeichert…' : 'Anmerkung speichern'}
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// ─── Main Component ───────────────────────────────────────────────────────────

const WIZARD_STEPS = [
  { label: 'Zeitraum' },
  { label: 'Berichtspflichten' },
  { label: 'Zusammenfassung' },
];

export default function BerichtspflichtTerminplanPage() {
  // ── URL params ──
  const [searchParams] = useSearchParams();
  const initialStep = (() => {
    const s = parseInt(searchParams.get('step') ?? '', 10);
    return s >= 1 && s <= 3 ? s : 1;
  })();

  // ── Data ──
  const { regulatorienVerwaltung, loading, error, fetchAll } = useDashboardData();

  // ── Wizard state ──
  const [currentStep, setCurrentStep] = useState(initialStep);
  const [selectedPeriodKey, setSelectedPeriodKey] = useState<PeriodKey>('quartal');
  const [doneSet, setDoneSet] = useState<Set<string>>(new Set());
  const [anmerkungen, setAnmerkungen] = useState<Map<string, string>>(new Map());
  const [savingIds, setSavingIds] = useState<Set<string>>(new Set());

  // ── Derived data ──
  const today = useMemo(() => new Date(), []);
  const periods = useMemo(() => buildPeriods(today), [today]);
  const selectedPeriod = useMemo(
    () => periods.find(p => p.key === selectedPeriodKey) ?? periods[1],
    [periods, selectedPeriodKey]
  );

  const allRegs = useMemo(() => regulatorienVerwaltung, [regulatorienVerwaltung]);

  const filteredRegs = useMemo(
    () => allRegs.filter(r => isValidForPeriod(r, selectedPeriod)),
    [allRegs, selectedPeriod]
  );

  const periodCounts = useMemo(() => {
    const counts: Record<PeriodKey, number> = { monat: 0, quartal: 0, halbjahr: 0, jahr: 0, einmalig: 0 };
    for (const period of periods) {
      counts[period.key] = allRegs.filter(r => isValidForPeriod(r, period)).length;
    }
    return counts;
  }, [allRegs, periods]);

  // Group filtered regs by category
  const groupedRegs = useMemo(() => {
    const groups: Record<string, RegulatorienVerwaltung[]> = {};
    for (const reg of filteredRegs) {
      const cat = reg.fields.kategorie?.key ?? 'uebergreifend';
      if (!groups[cat]) groups[cat] = [];
      groups[cat].push(reg);
    }
    return groups;
  }, [filteredRegs]);

  const doneCount = useMemo(
    () => filteredRegs.filter(r => doneSet.has(r.record_id)).length,
    [filteredRegs, doneSet]
  );

  // Initialize anmerkungen from loaded data when regs change
  const initAnmerkungen = useCallback(() => {
    setAnmerkungen(prev => {
      const next = new Map(prev);
      for (const reg of allRegs) {
        if (!next.has(reg.record_id) && reg.fields.anmerkungen) {
          next.set(reg.record_id, reg.fields.anmerkungen);
        }
      }
      return next;
    });
  }, [allRegs]);

  // Run init when regs load (using effect-like pattern via useMemo side-effect is wrong, use a flag)
  // We use a stable reference to avoid triggering hooks rules issues — just call it when data arrives
  useMemo(() => { initAnmerkungen(); }, [initAnmerkungen]);

  // ── Handlers ──
  const handleToggleDone = useCallback((id: string) => {
    setDoneSet(prev => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }, []);

  const handleMarkAll = useCallback(() => {
    setDoneSet(new Set(filteredRegs.map(r => r.record_id)));
  }, [filteredRegs]);

  const handleAnmerkungChange = useCallback((id: string, val: string) => {
    setAnmerkungen(prev => new Map(prev).set(id, val));
  }, []);

  const handleSaveAnmerkung = useCallback(async (id: string) => {
    setSavingIds(prev => new Set(prev).add(id));
    try {
      await LivingAppsService.updateRegulatorienVerwaltungEntry(id, {
        anmerkungen: anmerkungen.get(id) ?? '',
      });
      await fetchAll();
    } finally {
      setSavingIds(prev => {
        const next = new Set(prev);
        next.delete(id);
        return next;
      });
    }
  }, [anmerkungen, fetchAll]);

  const handleReset = useCallback(() => {
    setDoneSet(new Set());
    setSelectedPeriodKey('quartal');
    setCurrentStep(1);
  }, []);

  // ── Step 0 — Berichtszeitraum wählen ─────────────────────────────────────

  const step0Content = (
    <div className="space-y-6">
      <div>
        <h2 className="text-lg font-semibold">Berichtszeitraum festlegen</h2>
        <p className="text-sm text-muted-foreground mt-1">
          Wähle den Zeitraum, für den du die Berichtspflichten planen möchtest.
        </p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        {periods.map(period => {
          const isSelected = selectedPeriodKey === period.key;
          const count = periodCounts[period.key];
          return (
            <button
              key={period.key}
              onClick={() => setSelectedPeriodKey(period.key)}
              className={`text-left p-4 rounded-xl border-2 transition-all ${
                isSelected
                  ? 'border-primary bg-primary/5'
                  : 'border-border bg-card hover:border-primary/40 hover:bg-secondary/50'
              }`}
            >
              <div className="flex items-start justify-between gap-2 mb-2">
                <div className="flex items-center gap-2">
                  <IconCalendar size={16} className={isSelected ? 'text-primary' : 'text-muted-foreground'} />
                  <span className="font-semibold text-sm">{period.label}</span>
                </div>
                {isSelected && (
                  <IconCircleCheck size={16} className="text-primary shrink-0 mt-0.5" />
                )}
              </div>
              <p className="text-xs text-muted-foreground mb-3">{period.dateRange}</p>
              <div className="flex flex-wrap gap-1 mb-3">
                {period.turnusKeys.map(k => (
                  <span key={k} className="text-xs bg-secondary text-secondary-foreground px-2 py-0.5 rounded-full">
                    {TURNUS_LABELS[k] ?? k}
                  </span>
                ))}
              </div>
              <p className={`text-xs font-medium ${isSelected ? 'text-primary' : 'text-muted-foreground'}`}>
                {count} {count === 1 ? 'Regulierung' : 'Regulatorien'} mit Berichtspflicht
              </p>
            </button>
          );
        })}
      </div>

      <div className="flex justify-end pt-2">
        <Button onClick={() => setCurrentStep(2)} disabled={filteredRegs.length === 0}>
          Weiter →
        </Button>
      </div>
      {filteredRegs.length === 0 && (
        <p className="text-xs text-muted-foreground text-center">
          Keine aktiven Regulatorien mit Berichtspflicht in diesem Zeitraum gefunden.
        </p>
      )}
    </div>
  );

  // ── Step 1 — Berichtspflichten prüfen ─────────────────────────────────────

  const progressPercent = filteredRegs.length > 0 ? Math.round((doneCount / filteredRegs.length) * 100) : 0;

  const step1Content = (
    <div className="space-y-6">
      <div>
        <h2 className="text-lg font-semibold">Berichtspflichten</h2>
        <p className="text-sm text-muted-foreground mt-1">
          Hake ab, welche Berichtspflichten du bereits erledigt hast.
        </p>
      </div>

      {/* Progress counter */}
      <div className="bg-card rounded-xl border p-4 space-y-3">
        <div className="flex items-center justify-between">
          <span className="text-sm font-medium">
            {doneCount} von {filteredRegs.length} erledigt
          </span>
          <span className="text-sm font-bold text-primary">{progressPercent} %</span>
        </div>
        <div className="w-full bg-secondary rounded-full h-2.5 overflow-hidden">
          <div
            className="bg-primary h-2.5 rounded-full transition-all duration-300"
            style={{ width: `${progressPercent}%` }}
          />
        </div>
        <div className="flex justify-end">
          <Button size="sm" variant="outline" onClick={handleMarkAll}>
            <IconCircleCheck size={14} className="mr-1.5" />
            Alle als erledigt markieren
          </Button>
        </div>
      </div>

      {/* Grouped regulation cards */}
      {CATEGORY_ORDER.filter(cat => groupedRegs[cat]?.length).map(catKey => {
        const cat = CATEGORY_CONFIG[catKey];
        const regs = groupedRegs[catKey];
        return (
          <div key={catKey} className="space-y-3">
            <div className="flex items-center gap-2">
              <span className={`w-3 h-3 rounded-full ${cat.bgClass.replace('bg-', 'bg-').replace('/30', '')} border ${cat.textClass.replace('text-', 'border-')}`} />
              <h3 className={`text-sm font-semibold ${cat.textClass}`}>{cat.label}</h3>
              <span className="text-xs text-muted-foreground">
                ({regs.filter(r => doneSet.has(r.record_id)).length}/{regs.length})
              </span>
            </div>
            <div className="space-y-2">
              {regs.map(reg => (
                <RegCard
                  key={reg.record_id}
                  reg={reg}
                  done={doneSet.has(reg.record_id)}
                  onToggleDone={handleToggleDone}
                  anmerkung={anmerkungen.get(reg.record_id) ?? reg.fields.anmerkungen ?? ''}
                  onAnmerkungChange={handleAnmerkungChange}
                  onSaveAnmerkung={handleSaveAnmerkung}
                  saving={savingIds.has(reg.record_id)}
                />
              ))}
            </div>
          </div>
        );
      })}

      {filteredRegs.length === 0 && (
        <div className="text-center py-12 text-muted-foreground text-sm">
          Keine Berichtspflichten für diesen Zeitraum.
        </div>
      )}

      <div className="flex items-center justify-between pt-2">
        <Button variant="ghost" onClick={() => setCurrentStep(1)}>
          ← Zurück
        </Button>
        <Button onClick={() => setCurrentStep(3)}>
          Weiter →
        </Button>
      </div>
    </div>
  );

  // ── Step 2 — Zusammenfassung ───────────────────────────────────────────────

  const notDoneRegs = useMemo(
    () => filteredRegs.filter(r => !doneSet.has(r.record_id)),
    [filteredRegs, doneSet]
  );

  const catSummary = useMemo(() => {
    return CATEGORY_ORDER.map(catKey => {
      const regs = groupedRegs[catKey] ?? [];
      const done = regs.filter(r => doneSet.has(r.record_id)).length;
      return { catKey, total: regs.length, done };
    }).filter(s => s.total > 0);
  }, [groupedRegs, doneSet]);

  const turnusSummary = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const reg of filteredRegs) {
      const t = reg.fields.berichtspflicht_turnus?.key ?? 'unbekannt';
      counts[t] = (counts[t] ?? 0) + 1;
    }
    return counts;
  }, [filteredRegs]);

  const step2Content = (
    <div className="space-y-6">
      <div>
        <h2 className="text-lg font-semibold">Berichtsplan</h2>
        <p className="text-sm text-muted-foreground mt-1">
          Deine Zusammenfassung für den Berichtszeitraum: <span className="font-medium text-foreground">{selectedPeriod.label}</span>
        </p>
      </div>

      {/* Hero stat */}
      <div className="bg-card rounded-2xl border shadow-sm p-6 text-center space-y-4">
        <div className="text-4xl font-bold text-primary">{doneCount} / {filteredRegs.length}</div>
        <p className="text-sm text-muted-foreground">Berichtspflichten erledigt</p>
        <div className="w-full bg-secondary rounded-full h-4 overflow-hidden">
          <div
            className={`h-4 rounded-full transition-all duration-500 ${
              progressPercent === 100 ? 'bg-emerald-500' : progressPercent >= 50 ? 'bg-primary' : 'bg-amber-500'
            }`}
            style={{ width: `${progressPercent}%` }}
          />
        </div>
        <p className="text-lg font-semibold">{progressPercent} % abgeschlossen</p>
      </div>

      {/* Category breakdown */}
      {catSummary.length > 0 && (
        <div className="bg-card rounded-xl border p-4 space-y-3">
          <h3 className="text-sm font-semibold">Nach ESG-Kategorie</h3>
          <div className="space-y-2">
            {catSummary.map(({ catKey, total, done }) => {
              const cat = CATEGORY_CONFIG[catKey];
              const pct = total > 0 ? Math.round((done / total) * 100) : 0;
              return (
                <div key={catKey} className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className={`font-medium ${cat.textClass}`}>{cat.label}</span>
                    <span className="text-muted-foreground">{done} / {total}</span>
                  </div>
                  <div className="w-full bg-secondary rounded-full h-1.5 overflow-hidden">
                    <div
                      className={`h-1.5 rounded-full ${pct === 100 ? 'bg-emerald-500' : 'bg-primary'}`}
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Turnus breakdown */}
      {Object.keys(turnusSummary).length > 0 && (
        <div className="bg-card rounded-xl border p-4">
          <h3 className="text-sm font-semibold mb-3">Nach Turnus</h3>
          <div className="flex flex-wrap gap-2">
            {Object.entries(turnusSummary).map(([turnus, count]) => (
              <div key={turnus} className="flex items-center gap-1.5 bg-secondary rounded-lg px-3 py-1.5">
                <span className="text-xs font-medium">{TURNUS_LABELS[turnus] ?? turnus}:</span>
                <span className="text-xs text-muted-foreground">{count}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Not-yet-done regulations */}
      {notDoneRegs.length > 0 && (
        <div className="bg-amber-50 dark:bg-amber-950/30 rounded-xl border border-amber-200 dark:border-amber-800 p-4 space-y-3">
          <h3 className="text-sm font-semibold text-amber-800 dark:text-amber-300">
            Noch ausstehend ({notDoneRegs.length})
          </h3>
          <div className="space-y-2">
            {notDoneRegs.map(reg => (
              <div key={reg.record_id} className="flex items-start gap-2">
                <div className="w-1.5 h-1.5 rounded-full bg-amber-500 mt-2 shrink-0" />
                <div className="min-w-0">
                  <p className="text-sm font-medium truncate">{reg.fields.titel ?? '(Kein Titel)'}</p>
                  {reg.fields.rechtsgrundlage && (
                    <p className="text-xs text-muted-foreground truncate">{reg.fields.rechtsgrundlage}</p>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Export hint */}
      <div className="flex items-start gap-3 bg-secondary/50 rounded-xl border p-4">
        <IconInfoCircle size={18} className="text-muted-foreground shrink-0 mt-0.5" />
        <div>
          <p className="text-sm font-medium">Export-Hinweis</p>
          <p className="text-xs text-muted-foreground mt-0.5">
            Drucke diese Seite für deine Compliance-Dokumentation oder mache einen Screenshot als Nachweis.
          </p>
        </div>
      </div>

      {/* Actions */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 pt-2">
        <Button variant="outline" onClick={() => setCurrentStep(2)} className="sm:mr-auto">
          ← Zurück
        </Button>
        <Button variant="outline" onClick={handleReset}>
          <IconRefresh size={16} className="mr-1.5" />
          Neuen Berichtszeitraum planen
        </Button>
        <a href="#/">
          <Button variant="default" className="w-full sm:w-auto">
            <IconClipboardList size={16} className="mr-1.5" />
            Zur Übersicht
          </Button>
        </a>
      </div>
    </div>
  );

  // ── Render ─────────────────────────────────────────────────────────────────

  return (
    <IntentWizardShell
      title="Berichtspflicht-Terminplan"
      subtitle="Plane und verfolge deine ESG-Berichtspflichten für den gewählten Zeitraum"
      steps={WIZARD_STEPS}
      currentStep={currentStep}
      onStepChange={setCurrentStep}
      loading={loading}
      error={error}
      onRetry={fetchAll}
    >
      {currentStep === 1 && step0Content}
      {currentStep === 2 && step1Content}
      {currentStep === 3 && step2Content}
    </IntentWizardShell>
  );
}
