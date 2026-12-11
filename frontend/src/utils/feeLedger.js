const MONTH_NAMES = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

export const DEFAULT_FEE_DUE_DAY = 28;

export const normalizeFeeDueDay = (val) => {
  const n = parseInt(val, 10);
  if (!Number.isFinite(n) || n < 1 || n > 31) return DEFAULT_FEE_DUE_DAY;
  return n;
};

export const formatOrdinalDay = (day) => {
  const n = normalizeFeeDueDay(day);
  const mod100 = n % 100;
  if (mod100 >= 11 && mod100 <= 13) return `${n}th`;
  switch (n % 10) {
    case 1: return `${n}st`;
    case 2: return `${n}nd`;
    case 3: return `${n}rd`;
    default: return `${n}th`;
  }
};

export const getEffectiveDueDayForMonth = (year, monthIndex, dueDay = DEFAULT_FEE_DUE_DAY) => {
  const target = normalizeFeeDueDay(dueDay);
  const daysInMonth = new Date(year, monthIndex + 1, 0).getDate();
  return Math.min(target, daysInMonth);
};

/**
 * Determines whether a billing period (month or term starting month) is due as of `referenceDate`.
 * Past months are always due. The current month only becomes due once `referenceDate.getDate()`
 * reaches the configured `feeDueDay` (default: 28th of the month, capped at month length for Feb).
 */
export function isBillingPeriodDue(
  periodYear,
  periodMonthIndex,
  referenceDate = new Date(),
  feeDueDay = DEFAULT_FEE_DUE_DAY
) {
  const curYear = referenceDate.getFullYear();
  const curMonthIdx = referenceDate.getMonth();
  const curDay = referenceDate.getDate();

  const curGlobalIdx = curYear * 12 + curMonthIdx;
  const periodGlobalIdx = periodYear * 12 + periodMonthIndex;

  if (periodGlobalIdx < curGlobalIdx) return true;
  if (periodGlobalIdx > curGlobalIdx) return false;

  const effectiveDueDay = getEffectiveDueDayForMonth(periodYear, periodMonthIndex, feeDueDay);
  return curDay >= effectiveDueDay;
}

const toNumber = (value, fallback = 0) => {
  const num = parseFloat(value);
  return Number.isFinite(num) ? num : fallback;
};

const normalizeMonthsList = (student) => {
  const raw = Array.isArray(student?.paid_months)
    ? student.paid_months
    : Array.isArray(student?.paidMonths)
      ? student.paidMonths
      : [];
  return raw.map((item) => String(item || '').trim()).filter(Boolean);
};

const parseJoiningDate = (student, fallbackDate) => {
  const raw = student?.joiningDate || student?.joining_date || student?.created_at;
  if (raw) {
    const parsed = new Date(raw);
    if (!Number.isNaN(parsed.getTime())) {
      return { year: parsed.getFullYear(), monthIndex: parsed.getMonth(), iso: parsed.toISOString().split('T')[0] };
    }
  }
  return { year: fallbackDate.getFullYear(), monthIndex: fallbackDate.getMonth(), iso: null };
};

export const matchesPaidMonthLabel = (paidList, monthName, year) => {
  const fullLabel = `${monthName} ${year}`.toLowerCase();
  const shortMonth = monthName.toLowerCase();
  return paidList.some((entry) => {
    const clean = String(entry || '').toLowerCase().trim();
    return clean === fullLabel || clean.includes(fullLabel) || clean === shortMonth;
  });
};

/**
 * Resolves the billing plan, fee rates, and admission fee status for a cadet.
 */
export function resolveStudentFeePlan(student = {}, globalFeeSettings = {}) {
  const freq = String(student?.fee_frequency || student?.feeFrequency || '').toUpperCase();
  const shiftLow = String(student?.shift || '').toLowerCase();
  const isQuarterly = (
    freq === 'QUARTERLY' ||
    freq === '3_MONTHS' ||
    freq === 'SCHOOL_BATCH' ||
    student?.billingPlan === 'SCHOOL_BATCH' ||
    student?.billing_plan === 'SCHOOL_BATCH' ||
    student?.feeCycleMonths === 3 ||
    shiftLow.includes('school')
  );

  const defaultMonthly = toNumber(globalFeeSettings?.defaultMonthlyFee, 500) || 500;
  const defaultSchool = toNumber(globalFeeSettings?.defaultSchoolBatchFee, 500) || 500;
  const rawCustomRate = toNumber(student?.fee_amount ?? student?.feeAmount, 0);
  const feeRate = rawCustomRate > 0 ? rawCustomRate : (isQuarterly ? defaultSchool : defaultMonthly);

  const admissionFee = Math.max(0, toNumber(student?.admission_fee ?? student?.admissionFee, 1000));
  const rawAdmPaid = toNumber(student?.admission_fee_paid_amount ?? student?.admissionFeePaidAmount, 0);
  const admFlagPaid = student?.admission_fee_paid === true || student?.admissionFeePaid === true;
  const isAdmissionWaived = admissionFee === 0;
  const admissionPaid = isAdmissionWaived
    ? 0
    : admFlagPaid
      ? Math.max(rawAdmPaid, admissionFee)
      : Math.min(admissionFee, Math.max(0, rawAdmPaid));
  const admissionPending = isAdmissionWaived || admFlagPaid
    ? 0
    : Math.max(0, admissionFee - admissionPaid);

  return {
    isQuarterly,
    planLabel: isQuarterly ? 'School Batch (3-Month Term Plan)' : 'Regular Dojo (Monthly Plan)',
    feeRate,
    admissionFee,
    admissionPaid,
    admissionPending,
    isAdmissionWaived,
  };
}

/**
 * Builds a complete, itemized tuition & admission fee ledger for a cadet.
 * Monthly/Term dues only trigger once the billing period reaches `feeDueDay` (default 28th of month).
 */
export function buildCadetFeeSummary(student = {}, globalFeeSettings = {}, referenceDate = new Date()) {
  const plan = resolveStudentFeePlan(student, globalFeeSettings);
  const paidMonthsList = normalizeMonthsList(student);
  const rawInitialTuition = Math.max(0, toNumber(student?.initial_paid_amount ?? student?.initialPaidAmount, 0));
  const rawAdmPaidAmt = Math.max(0, toNumber(student?.admission_fee_paid_amount ?? student?.admissionFeePaidAmount, 0));
  const admPaidFlag = student?.admission_fee_paid === true || student?.admissionFeePaid === true;
  const approxPaidTermsAmt = paidMonthsList.length > 0 ? Math.max(1, Math.ceil(paidMonthsList.length / 3)) * plan.feeRate : 0;
  const unbundledQuarterlyTuition = (
    admPaidFlag &&
    rawAdmPaidAmt === 0 &&
    plan.admissionFee > 0 &&
    approxPaidTermsAmt > 0 &&
    rawInitialTuition >= approxPaidTermsAmt + plan.admissionFee
  )
    ? (rawInitialTuition - plan.admissionFee)
    : rawInitialTuition;
  const explicitPending = Math.max(0, toNumber(student?.pending_amount ?? student?.pendingAmount, 0));
  const explicitStatusLow = String(student?.fee_status || student?.feeStatus || '').trim().toLowerCase();
  const feeDueDay = normalizeFeeDueDay(globalFeeSettings?.feeDueDay ?? globalFeeSettings?.fee_due_day ?? DEFAULT_FEE_DUE_DAY);

  const curYear = referenceDate.getFullYear();
  const curMonthIdx = referenceDate.getMonth();
  const curGlobalIdx = curYear * 12 + curMonthIdx;

  const joining = parseJoiningDate(student, referenceDate);
  const joinGlobalIdx = joining.year * 12 + joining.monthIndex;

  if (plan.isQuarterly) {
    const terms = [];
    for (let t = 0; t < 4; t++) {
      const termMonths = [];
      const termStartGlobalIdx = joinGlobalIdx + (t * 3);
      for (let i = 0; i < 3; i++) {
        const gIdx = termStartGlobalIdx + i;
        const mIdx = gIdx % 12;
        const yr = Math.floor(gIdx / 12);
        termMonths.push(`${MONTH_NAMES[mIdx]} ${yr}`);
      }

      const startYear = Math.floor(termStartGlobalIdx / 12);
      const startMonthIdx = termStartGlobalIdx % 12;
      const startM = termMonths[0].split(' ')[0];
      const endM = termMonths[2].split(' ')[0];
      const yr1 = termMonths[0].split(' ')[1];
      const yr2 = termMonths[2].split(' ')[1];
      const yrLabel = yr1 === yr2 ? yr1 : `${yr1}–${yr2}`;
      const effectiveDueDay = getEffectiveDueDayForMonth(startYear, startMonthIdx, feeDueDay);
      const dueDateLabel = `${effectiveDueDay} ${startM.slice(0, 3)} ${startYear}`;

      const anyMonthInList = termMonths.some((m) => {
        const [mn, my] = m.split(' ');
        return matchesPaidMonthLabel(paidMonthsList, mn, Number(my));
      });
      const coveredByTotal = unbundledQuarterlyTuition >= (t + 1) * plan.feeRate;
      const isPartialTerm = (
        anyMonthInList &&
        explicitStatusLow === 'partial' &&
        explicitPending > 0 &&
        unbundledQuarterlyTuition < (t + 1) * plan.feeRate &&
        unbundledQuarterlyTuition > t * plan.feeRate
      );
      const isPaid = (anyMonthInList && !isPartialTerm) || coveredByTotal;
      const isDueNow = isBillingPeriodDue(startYear, startMonthIdx, referenceDate, feeDueDay);

      const paidForTerm = isPaid
        ? plan.feeRate
        : isPartialTerm
          ? Math.max(0, plan.feeRate - explicitPending)
          : 0;
      const dueForTerm = isPaid
        ? 0
        : isPartialTerm
          ? explicitPending
          : isDueNow
            ? plan.feeRate
            : 0;

      terms.push({
        id: `term-${t + 1}`,
        label: `Term ${t + 1}`,
        period: `${startM} – ${endM} ${yrLabel}`,
        months: termMonths,
        rate: plan.feeRate,
        paidAmount: paidForTerm,
        pendingAmount: dueForTerm,
        dueDateLabel,
        isCurrentMonthCycle: termStartGlobalIdx === curGlobalIdx,
        status: isPaid ? 'PAID' : isPartialTerm ? 'PARTIAL' : isDueNow ? 'DUE' : 'UPCOMING',
      });
    }

    const duePeriods = terms.filter((t) => t.status === 'DUE' || t.status === 'PARTIAL');
    const paidPeriods = terms.filter((t) => t.status === 'PAID');
    const upcomingPeriods = terms.filter((t) => t.status === 'UPCOMING');
    const ledgerPaidSum = terms.reduce((sum, t) => sum + (t.status === 'PAID' || t.status === 'PARTIAL' ? t.paidAmount : 0), 0);
    const tuitionPaidTotal = ledgerPaidSum > 0 ? Math.max(unbundledQuarterlyTuition, ledgerPaidSum) : unbundledQuarterlyTuition;
    const tuitionPendingTotal = duePeriods.reduce((sum, t) => sum + t.pendingAmount, 0);
    const totalPaid = plan.admissionPaid + tuitionPaidTotal;
    const totalPending = plan.admissionPending + tuitionPendingTotal;

    return {
      ...plan,
      feeDueDay,
      joiningDate: joining.iso,
      paidMonthsList,
      periods: terms,
      paidPeriods,
      duePeriods,
      upcomingPeriods,
      nextDuePeriod: upcomingPeriods[0] || null,
      tuitionPaidTotal,
      tuitionPendingTotal,
      totalPaid,
      totalPending,
      overallStatus: totalPending === 0 ? 'PAID' : totalPaid > 0 ? 'PARTIAL' : 'PENDING',
    };
  }

  // Regular Dojo Monthly Ledger
  // Include any trailing unpaid months from the prior calendar year (e.g., Dec 2026 checked in Jan 2027)
  const displayYear = curYear;
  const lastPaidLabel = paidMonthsList.length > 0 ? paidMonthsList[paidMonthsList.length - 1].toLowerCase() : '';
  const hasPartialLatestMonth = (
    explicitStatusLow === 'partial' &&
    explicitPending > 0 &&
    explicitPending < plan.feeRate &&
    paidMonthsList.length > 0
  );

  const buildMonthEntry = (yr, idx, isPriorCarryover = false) => {
    const mName = MONTH_NAMES[idx];
    const periodGlobalIdx = yr * 12 + idx;
    const isBeforeJoining = periodGlobalIdx < joinGlobalIdx;
    const label = `${mName} ${yr}`;
    const inPaidList = matchesPaidMonthLabel(paidMonthsList, mName, yr);
    const isThisPartialMonth = (
      hasPartialLatestMonth &&
      inPaidList &&
      (lastPaidLabel === label.toLowerCase() || lastPaidLabel.includes(mName.toLowerCase()))
    );
    const isPaid = !isBeforeJoining && inPaidList && !isThisPartialMonth;
    const isDueNow = !isBeforeJoining && isBillingPeriodDue(yr, idx, referenceDate, feeDueDay);
    const effectiveDueDay = getEffectiveDueDayForMonth(yr, idx, feeDueDay);
    const dueDateLabel = `${effectiveDueDay} ${mName.slice(0, 3)} ${yr}`;

    let status = 'UPCOMING';
    let paidAmount = 0;
    let pendingAmount = 0;

    if (isBeforeJoining) {
      status = 'BEFORE_JOINING';
    } else if (isThisPartialMonth) {
      status = 'PARTIAL';
      pendingAmount = explicitPending;
      paidAmount = Math.max(0, plan.feeRate - explicitPending);
    } else if (isPaid) {
      status = 'PAID';
      paidAmount = plan.feeRate;
    } else if (isDueNow) {
      status = 'DUE';
      pendingAmount = plan.feeRate;
    } else {
      status = 'UPCOMING';
    }

    return {
      id: `${mName.toLowerCase()}-${yr}`,
      label,
      shortLabel: mName.slice(0, 3),
      year: yr,
      monthIndex: idx,
      rate: plan.feeRate,
      paidAmount,
      pendingAmount,
      dueDateLabel,
      isCurrentMonthCycle: periodGlobalIdx === curGlobalIdx,
      isPriorCarryover,
      status,
    };
  };

  // Check prior year unpaid months since joining (capped at 12 months back)
  const priorUnpaidPeriods = [];
  const startCarryIdx = Math.max(joinGlobalIdx, curGlobalIdx - 12);
  const yearStartGlobalIdx = displayYear * 12;
  for (let gIdx = startCarryIdx; gIdx < yearStartGlobalIdx; gIdx++) {
    const yr = Math.floor(gIdx / 12);
    const idx = gIdx % 12;
    const entry = buildMonthEntry(yr, idx, true);
    if (entry.status === 'DUE' || entry.status === 'PARTIAL') {
      priorUnpaidPeriods.push(entry);
    }
  }

  const currentYearPeriods = MONTH_NAMES.map((_, idx) => buildMonthEntry(displayYear, idx, false));
  const periods = [...priorUnpaidPeriods, ...currentYearPeriods];

  const paidPeriods = periods.filter((p) => p.status === 'PAID');
  const duePeriods = periods.filter((p) => p.status === 'DUE' || p.status === 'PARTIAL');
  const upcomingPeriods = periods.filter((p) => p.status === 'UPCOMING');

  // Do NOT fall back to raw explicitPending if the only open month is upcoming (before the 28th due date)
  let tuitionPendingTotal = duePeriods.reduce((sum, p) => sum + p.pendingAmount, 0);
  if (
    duePeriods.length === 0 &&
    upcomingPeriods.length === 0 &&
    explicitStatusLow !== 'paid' &&
    explicitPending > 0 &&
    paidPeriods.length === 0
  ) {
    tuitionPendingTotal = explicitPending;
  }

  const ledgerPaidSum = periods.reduce((sum, p) => sum + (p.status === 'PAID' || p.status === 'PARTIAL' ? p.paidAmount : 0), 0);
  // Avoid double-counting Admission Fee when old records bundled admission inside initial_paid_amount
  const unbundledMonthlyTuition = (
    admPaidFlag &&
    rawAdmPaidAmt === 0 &&
    plan.admissionFee > 0 &&
    ledgerPaidSum > 0 &&
    rawInitialTuition >= ledgerPaidSum + plan.admissionFee
  )
    ? (rawInitialTuition - plan.admissionFee)
    : rawInitialTuition;
  const tuitionPaidTotal = ledgerPaidSum > 0
    ? Math.max(unbundledMonthlyTuition, ledgerPaidSum)
    : unbundledMonthlyTuition;

  const totalPaid = plan.admissionPaid + tuitionPaidTotal;
  const totalPending = plan.admissionPending + tuitionPendingTotal;

  return {
    ...plan,
    feeDueDay,
    displayYear,
    joiningDate: joining.iso,
    paidMonthsList,
    periods,
    paidPeriods,
    duePeriods,
    upcomingPeriods,
    nextDuePeriod: upcomingPeriods.find((p) => p.isCurrentMonthCycle) || upcomingPeriods[0] || null,
    tuitionPaidTotal,
    tuitionPendingTotal,
    totalPaid,
    totalPending,
    overallStatus: totalPending === 0 ? 'PAID' : totalPaid > 0 ? 'PARTIAL' : 'PENDING',
  };
}
