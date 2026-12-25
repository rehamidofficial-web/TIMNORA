import { useEffect, useState } from 'react';
import type { ActivityDto, DashboardSummaryDto } from '../../contracts/domain';
import { getDashboardSummary, listActivities, listOffices, listWorkspaces } from '../api';

export interface LiveBoardData {
  summary: DashboardSummaryDto | null;
  activities: ActivityDto[];
  officeName: string | null;
  workspaceName: string | null;
  failed: boolean;
  updatedAt: Date | null;
}

const EMPTY: LiveBoardData = {
  summary: null,
  activities: [],
  officeName: null,
  workspaceName: null,
  failed: false,
  updatedAt: null,
};

/** Data asli untuk Mission Board dan judul kantor. Hanya jalan saat mode live aktif. */
export function useLiveBoard(
  enabled: boolean,
  workspaceId: string,
  officeId: string,
  intervalMs = 10000,
): LiveBoardData {
  const [data, setData] = useState<LiveBoardData>(EMPTY);

  useEffect(() => {
    if (!enabled) {
      setData(EMPTY);
      return undefined;
    }
    let cancelled = false;
    let timer: number | null = null;

    // Nama kantor dan workspace cukup dimuat sekali.
    Promise.all([listOffices(workspaceId), listWorkspaces()])
      .then(([offices, workspaces]) => {
        if (cancelled) return;
        const officeName = offices.data.find((office) => office.id === officeId)?.name ?? null;
        const workspaceName = workspaces.data.find((ws) => ws.id === workspaceId)?.name ?? null;
        setData((current) => ({ ...current, officeName, workspaceName }));
      })
      .catch(() => undefined);

    const tick = async () => {
      if (document.hidden) return;
      try {
        const [summary, activities] = await Promise.all([
          getDashboardSummary(workspaceId, { officeId }),
          listActivities(workspaceId, { officeId, limit: 30 }),
        ]);
        if (cancelled) return;
        setData((current) => ({
          ...current,
          summary: summary.data,
          activities: activities.data.items,
          failed: false,
          updatedAt: new Date(),
        }));
      } catch {
        if (!cancelled) setData((current) => ({ ...current, failed: true }));
      }
    };

    void tick();
    timer = window.setInterval(() => void tick(), Math.max(3000, intervalMs));
    return () => {
      cancelled = true;
      if (timer !== null) window.clearInterval(timer);
    };
  }, [enabled, workspaceId, officeId, intervalMs]);

  return data;
}
