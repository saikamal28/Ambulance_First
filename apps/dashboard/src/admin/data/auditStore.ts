// Medicine audits submitted by ambulance crews, kept on the server (af_ops_records,
// kind MEDICINE_AUDIT). Fleet vehicles come from the database. Every figure is counted
// from those records: no audit yet means 0 submitted and every vehicle due.
import { Ambulance, MedicineAudit } from '../types';
import { getCatalogueVersion } from './medicineCatalogue';
import { confirmOpsRecords, opsRecords, saveOpsRecords } from '../../shared/opsRecords';
import { apiAmbulances, toAdminAmbulance } from '../../shared/adminServer';

const DAY = 86400000;
const startOfDay = (d = new Date()) => {
  const x = new Date(d);
  x.setHours(0, 0, 0, 0);
  return x;
};
const submittedTime = (a: MedicineAudit) => {
  const t = Date.parse(a.submittedAt ?? a.startedAt ?? '');
  return Number.isNaN(t) ? 0 : t;
};

class AuditStoreService {
  private audits(): MedicineAudit[] {
    return opsRecords<MedicineAudit>('MEDICINE_AUDIT').map((r) => r.data).sort((a, b) => submittedTime(b) - submittedTime(a));
  }

  private fleet(): Ambulance[] {
    const audits = this.audits();
    const today = startOfDay().getTime();
    return apiAmbulances().map((api) => {
      const amb = toAdminAmbulance(api);
      const latest = audits.find((a) => a.ambulanceId === amb.id && a.status === 'Submitted');
      const inProgress = audits.find((a) => a.ambulanceId === amb.id && a.status === 'In progress');
      const at = latest ? submittedTime(latest) : 0;
      return {
        ...amb,
        lastAuditDate: latest ? new Date(at).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }) : undefined,
        lastAuditStatus: inProgress ? 'In progress' : latest && at >= today ? 'Submitted' : latest && at >= today - DAY ? 'Due' : 'Overdue',
        baselineGapsCount: latest?.baselineAbsentCount ?? 0,
        conditionalGapsCount: latest?.conditionalAbsentCount ?? 0,
        lastAuditId: latest?.id,
      } as Ambulance;
    });
  }

  getOverviewMetrics() {
    const fleet = this.fleet();
    const count = (s: string) => fleet.filter((a) => a.lastAuditStatus === s).length;
    const submittedCount = count('Submitted');
    return {
      totalVehicles: fleet.length,
      submittedCount,
      inProgressCount: count('In progress'),
      dueCount: count('Due'),
      overdueCount: count('Overdue'),
      unitsWithBaselineGaps: fleet.filter((a) => (a.baselineGapsCount ?? 0) > 0).length,
      baselineItemsAbsentTotal: fleet.reduce((sum, a) => sum + (a.baselineGapsCount ?? 0), 0),
      coveragePercent: fleet.length ? Math.round((submittedCount / fleet.length) * 100) : 0,
    };
  }

  getUnitsNeedingAttention() {
    return this.fleet()
      .filter((a) => (a.baselineGapsCount ?? 0) > 0 || a.lastAuditStatus === 'Overdue')
      .sort((a, b) => (b.baselineGapsCount || 0) - (a.baselineGapsCount || 0));
  }

  /** Items marked absent in each vehicle's latest submitted audit. */
  getMostFrequentlyAbsentItems() {
    const latest = new Map<string, MedicineAudit>();
    for (const a of this.audits()) if (a.status === 'Submitted' && !latest.has(a.ambulanceId)) latest.set(a.ambulanceId, a);
    const counts = new Map<string, { id: string; name: string; count: number; levels: Set<string> }>();
    for (const audit of latest.values()) {
      for (const item of audit.items.filter((i) => i.result === 'absent')) {
        const c = counts.get(item.candidateId) ?? { id: item.candidateId, name: item.name, count: 0, levels: new Set<string>() };
        c.count += 1;
        c.levels.add(audit.ambulanceLevel);
        counts.set(item.candidateId, c);
      }
    }
    return [...counts.values()].sort((a, b) => b.count - a.count).slice(0, 8).map((c) => ({ ...c, levels: [...c.levels] }));
  }

  /** How many audits submitted today checked this item, and in how many units it was absent. */
  getItemUsageToday(candidateId: string) {
    const today = startOfDay().getTime();
    const submitted = this.audits().filter((a) => a.status === 'Submitted' && submittedTime(a) >= today);
    const evaluated = submitted.filter((a) => a.items.some((i) => i.candidateId === candidateId));
    const absent = new Set(
      evaluated.filter((a) => a.items.some((i) => i.candidateId === candidateId && i.result === 'absent')).map((a) => a.ambulanceId)
    );
    return { evaluated: evaluated.length, absentUnits: absent.size };
  }

  getTopAbsentItems() {
    return this.getMostFrequentlyAbsentItems().map((item) => ({ name: item.name, absentCount: item.count }));
  }

  getGapsByLevel() {
    const fleet = this.fleet();
    return (['BLS', 'ALS', 'ICU', 'NICU', 'Oxygen-only'] as const).map((level) => {
      const units = fleet.filter((a) => a.level === level);
      return {
        level,
        unitsWithGaps: units.filter((a) => (a.baselineGapsCount ?? 0) > 0).length,
        totalUnits: units.length,
        totalAbsent: units.reduce((s, a) => s + (a.baselineGapsCount ?? 0), 0),
        note: level === 'NICU' ? 'No baseline items defined' : undefined,
      };
    });
  }

  /** Vehicles with a submitted audit on each of the last 7 days. */
  getSevenDayCoverage() {
    const audits = this.audits().filter((a) => a.status === 'Submitted' || a.status === 'Superseded');
    const total = apiAmbulances().length;
    return Array.from({ length: 7 }, (_, i) => {
      const day = startOfDay(new Date(Date.now() - (6 - i) * DAY)).getTime();
      const covered = new Set(audits.filter((a) => submittedTime(a) >= day && submittedTime(a) < day + DAY).map((a) => a.ambulanceId)).size;
      return {
        date: new Date(day).toLocaleDateString('en-GB', { day: '2-digit', month: 'short' }),
        submitted: covered,
        notSubmitted: Math.max(0, total - covered),
      };
    });
  }

  getAmbulances() {
    return this.fleet();
  }

  getAmbulance(id: string) {
    return this.fleet().find((a) => a.id === id) || null;
  }

  getAudits() {
    return this.audits();
  }

  getAudit(id: string) {
    return this.audits().find((a) => a.id === id) || null;
  }

  getAuditsForVehicle(vehicleId: string) {
    return this.audits().filter((a) => a.ambulanceId === vehicleId);
  }

  /** Crew submission: saved on the server for every admin to see. */
  async submitCrewAudit(newAudit: Omit<MedicineAudit, 'id'>): Promise<MedicineAudit> {
    const now = new Date();
    const id = `AUD-${now.getFullYear()}-${now.getTime().toString(36).toUpperCase()}`;
    const audit: MedicineAudit = {
      ...newAudit,
      id,
      submittedAt: now.toISOString(),
      status: 'Submitted',
      catalogueVersion: newAudit.catalogueVersion ?? getCatalogueVersion(),
    };
    const changed: MedicineAudit[] = [audit];
    if (audit.supersedesAuditId) {
      const prev = this.getAudit(audit.supersedesAuditId);
      if (prev) changed.push({ ...prev, status: 'Superseded', supersededByAuditId: id });
    }
    saveOpsRecords('MEDICINE_AUDIT', changed.map((a) => ({ id: a.id, data: a })));
    await confirmOpsRecords();
    return audit;
  }
}

export const auditStore = new AuditStoreService();
