export type PfmCalculationMode = 'automatic' | 'historical';

export interface ParticipantInput {
  pfmMemberId: number;
  remuneration: number;
  commission: number;
  manualContribution?: number;
}

export interface ContributionSplitResult {
  totalRevenue: number;
  totalRemunerations: number;
  totalCommissions: number;
  totalExpenses: number;
  cashboxAmount: number;
  participantsCount: number;
  contributorsCount: number; // participantsCount + 1 (PEKDEV)
  memberContribution: number;
  pekdevContribution: number;
  isDeficit: boolean;
  sumCheckOk: boolean;
  participants: Array<{
    pfmMemberId: number;
    remuneration: number;
    commission: number;
    contribution: number;
  }>;
}

function toSafeBigInt(value: number | string | undefined | null): bigint {
  const n = Number(value ?? 0);
  if (!Number.isFinite(n)) return 0n;
  return BigInt(Math.round(n));
}

function fromBigInt(value: bigint): number {
  return Number(value);
}

/**
 * Algorithme exact de contribution PEKDEV FINANCE MANAGER (calculs en BigInt entier exact, zéro virgule flottante) :
 * 1. Montant_caisse = Recette_totale - Total_rémunérations - Total_commissions - Total_dépenses
 * 2. Nombre_parts = Nombre_membres_participants_uniques + 1 (PEKDEV)
 * 3. Mode automatique : Contribution_membre = quotient entier(Montant_caisse / Nombre_parts)
 *    Contribution_PEKDEV = Montant_caisse - (Contribution_membre * Nombre_membres_participants)
 *    -> PEKDEV absorbe toujours les écarts d'arrondi : somme === Montant_caisse garanti.
 * 4. Mode historique : conserve les contributions individuelles validées manuellement sans réécriture silencieuse.
 */
export function computeContributionSplit(params: {
  totalRevenue: number;
  totalExpenses: number;
  participants: ParticipantInput[];
  calculationMode: PfmCalculationMode;
  historicalMemberContribution?: number;
  historicalPekdevContribution?: number;
}): ContributionSplitResult {
  // Garantie absolue : un membre ne peut jamais être compté deux fois
  const seen = new Set<number>();
  const uniqueParticipants: ParticipantInput[] = [];
  for (const p of params.participants) {
    if (!Number.isInteger(p.pfmMemberId) || p.pfmMemberId <= 0) continue;
    if (seen.has(p.pfmMemberId)) continue;
    seen.add(p.pfmMemberId);
    uniqueParticipants.push(p);
  }

  const revenueBI = toSafeBigInt(params.totalRevenue);
  const expensesBI = toSafeBigInt(params.totalExpenses);

  let totalRemBI = 0n;
  let totalComBI = 0n;
  for (const p of uniqueParticipants) {
    const r = toSafeBigInt(p.remuneration);
    const c = toSafeBigInt(p.commission);
    totalRemBI += r > 0n ? r : 0n;
    totalComBI += c > 0n ? c : 0n;
  }

  const cashboxBI = revenueBI - totalRemBI - totalComBI - expensesBI;
  const participantsCount = uniqueParticipants.length;
  const contributorsCount = participantsCount + 1;
  const contributorsBI = BigInt(contributorsCount);

  let memberContribBI = 0n;
  let pekdevContribBI = 0n;
  let participantsOut: ContributionSplitResult['participants'] = [];

  if (params.calculationMode === 'historical' && params.historicalMemberContribution !== undefined) {
    memberContribBI = toSafeBigInt(params.historicalMemberContribution);
    let totalMembersBI = 0n;
    participantsOut = uniqueParticipants.map((p) => {
      const c =
        p.manualContribution !== undefined
          ? toSafeBigInt(p.manualContribution)
          : memberContribBI;
      totalMembersBI += c;
      return {
        pfmMemberId: p.pfmMemberId,
        remuneration: fromBigInt(toSafeBigInt(p.remuneration) > 0n ? toSafeBigInt(p.remuneration) : 0n),
        commission: fromBigInt(toSafeBigInt(p.commission) > 0n ? toSafeBigInt(p.commission) : 0n),
        contribution: fromBigInt(c),
      };
    });
    pekdevContribBI =
      params.historicalPekdevContribution !== undefined
        ? toSafeBigInt(params.historicalPekdevContribution)
        : cashboxBI - totalMembersBI;
  } else {
    // Division entière exacte BigInt (vers zéro pour les déficits, vers le bas pour les positifs)
    memberContribBI = contributorsBI > 0n ? cashboxBI / contributorsBI : 0n;
    const totalMembersBI = memberContribBI * BigInt(participantsCount);
    pekdevContribBI = cashboxBI - totalMembersBI;
    participantsOut = uniqueParticipants.map((p) => ({
      pfmMemberId: p.pfmMemberId,
      remuneration: fromBigInt(toSafeBigInt(p.remuneration) > 0n ? toSafeBigInt(p.remuneration) : 0n),
      commission: fromBigInt(toSafeBigInt(p.commission) > 0n ? toSafeBigInt(p.commission) : 0n),
      contribution: fromBigInt(memberContribBI),
    }));
  }

  const checkSumBI =
    participantsOut.reduce((acc, p) => acc + BigInt(p.contribution), 0n) +
    pekdevContribBI;

  return {
    totalRevenue: fromBigInt(revenueBI),
    totalRemunerations: fromBigInt(totalRemBI),
    totalCommissions: fromBigInt(totalComBI),
    totalExpenses: fromBigInt(expensesBI),
    cashboxAmount: fromBigInt(cashboxBI),
    participantsCount,
    contributorsCount,
    memberContribution: fromBigInt(memberContribBI),
    pekdevContribution: fromBigInt(pekdevContribBI),
    isDeficit: cashboxBI < 0n,
    sumCheckOk: checkSumBI === cashboxBI,
    participants: participantsOut,
  };
}

export function formatFBuExact(amount: number): string {
  const safe = Number.isFinite(amount) ? Math.round(amount) : 0;
  return `${new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 0 })
    .format(safe)
    .replace(/\u202f|\u00a0/g, ' ')} FBu`;
}
