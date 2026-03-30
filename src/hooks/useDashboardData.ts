import { useState, useEffect, useMemo, useCallback } from 'react';
import type { RegulatorienVerwaltung } from '@/types/app';
import { LivingAppsService } from '@/services/livingAppsService';

export function useDashboardData() {
  const [regulatorienVerwaltung, setRegulatorienVerwaltung] = useState<RegulatorienVerwaltung[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<Error | null>(null);

  const fetchAll = useCallback(async () => {
    setError(null);
    try {
      const [regulatorienVerwaltungData] = await Promise.all([
        LivingAppsService.getRegulatorienVerwaltung(),
      ]);
      setRegulatorienVerwaltung(regulatorienVerwaltungData);
    } catch (err) {
      setError(err instanceof Error ? err : new Error('Fehler beim Laden der Daten'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { fetchAll(); }, [fetchAll]);

  // Silent background refresh (no loading state change → no flicker)
  useEffect(() => {
    async function silentRefresh() {
      try {
        const [regulatorienVerwaltungData] = await Promise.all([
          LivingAppsService.getRegulatorienVerwaltung(),
        ]);
        setRegulatorienVerwaltung(regulatorienVerwaltungData);
      } catch {
        // silently ignore — stale data is better than no data
      }
    }
    function handleRefresh() { void silentRefresh(); }
    window.addEventListener('dashboard-refresh', handleRefresh);
    return () => window.removeEventListener('dashboard-refresh', handleRefresh);
  }, []);

  return { regulatorienVerwaltung, setRegulatorienVerwaltung, loading, error, fetchAll };
}