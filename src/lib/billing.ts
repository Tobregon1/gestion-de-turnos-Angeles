import type { Appointment, PaymentMethod, Transaction } from '@/types/studio';

export const MANUAL_INCOME_LABEL = 'Caja manual (sin turno)';

export interface ProfessionalBillingSummary {
  professional: string;
  income: number;
  appointmentsCount: number;
  averageTicket: number;
  share: number;
  pct: number;
  byMethod: Record<PaymentMethod, number>;
  isManualBucket: boolean;
}

export function computeProfessionalBilling(
  transactions: Transaction[],
  appointmentById: ReadonlyMap<string, Pick<Appointment, 'id' | 'professional'>>,
  knownProfessionals: string[] = []
): ProfessionalBillingSummary[] {
  const buckets = new Map<
    string,
    {
      professional: string;
      income: number;
      aptIds: Set<string>;
      manualCount: number;
      byMethod: Record<PaymentMethod, number>;
      isManualBucket: boolean;
    }
  >();

  const ensureBucket = (name: string, isManualBucket: boolean) => {
    const key = isManualBucket ? '__manual__' : name.trim().toLowerCase();
    let bucket = buckets.get(key);
    if (!bucket) {
      bucket = {
        professional: name,
        income: 0,
        aptIds: new Set<string>(),
        manualCount: 0,
        byMethod: {
          Efectivo: 0,
          Transferencia: 0,
          'Tarjeta / Mercado Pago': 0,
        },
        isManualBucket,
      };
      buckets.set(key, bucket);
    }
    return bucket;
  };

  for (const prof of knownProfessionals) {
    if (prof.trim()) {
      ensureBucket(prof.trim(), false);
    }
  }

  let totalIncome = 0;

  for (const tx of transactions) {
    if (tx.type !== 'Ingreso') continue;
    const amount = Number(tx.amount) || 0;
    totalIncome += amount;

    const linkedApt = tx.appointmentId
      ? appointmentById.get(tx.appointmentId)
      : undefined;
    const profName = linkedApt?.professional?.trim() || null;

    const bucket = profName
      ? ensureBucket(profName, false)
      : ensureBucket(MANUAL_INCOME_LABEL, true);

    bucket.income += amount;
    bucket.byMethod[tx.method] = (bucket.byMethod[tx.method] ?? 0) + amount;
    if (linkedApt) {
      bucket.aptIds.add(linkedApt.id);
    } else {
      bucket.manualCount += 1;
    }
  }

  const rows: ProfessionalBillingSummary[] = [];
  for (const bucket of buckets.values()) {
    if (bucket.isManualBucket && bucket.income <= 0) continue;
    const appointmentsCount = bucket.isManualBucket
      ? bucket.manualCount
      : bucket.aptIds.size;
    const share = totalIncome > 0 ? bucket.income / totalIncome : 0;
    rows.push({
      professional: bucket.professional,
      income: bucket.income,
      appointmentsCount,
      averageTicket:
        appointmentsCount > 0
          ? Math.round(bucket.income / appointmentsCount)
          : 0,
      share,
      pct: Math.round(share * 100),
      byMethod: bucket.byMethod,
      isManualBucket: bucket.isManualBucket,
    });
  }

  return rows.toSorted((a, b) => {
    if (a.isManualBucket !== b.isManualBucket) {
      return a.isManualBucket ? 1 : -1;
    }
    if (b.income !== a.income) return b.income - a.income;
    return a.professional.localeCompare(b.professional);
  });
}
