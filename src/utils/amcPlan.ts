import dayjs, { type Dayjs } from 'dayjs';
import { tx } from './tx';

/** One planned payment of a maintenance contract. The period is the service it covers; moving the invoice date never changes it. */
export interface AmcPlanLine { label: string; dueDate: string; amount: number; periodStart: string; periodEnd: string }

/** A remainder shorter than this (e.g. an end date of exactly start + 1 year) belongs to the last period. */
const MIN_PERIOD_DAYS = 15;
const DAY = 'YYYY-MM-DD';
const daysIn = (from: Dayjs, to: Dayjs) => to.startOf('day').diff(from.startOf('day'), 'day') + 1;

function periodStarts(start: Dayjs, end: Dayjs, stepMonths: number): Dayjs[] {
  const list = [start];
  for (let k = 1; ; k++) {
    const d = start.add(k * stepMonths, 'month');
    if (daysIn(d, end) < MIN_PERIOD_DAYS) return list;
    list.push(d);
  }
}

/** Payments of every contract year (the annual value is per year). Same rules as the API (Services/AmcPlan.cs). */
export function amcPlan(start: Dayjs, end: Dayjs, annual: number, perYear: number): AmcPlanLine[] {
  if (!annual || !end.isAfter(start, 'day')) return [];
  const step = 12 / perYear;
  const each = Math.round(annual / perYear);
  const starts = periodStarts(start, end, step);
  return starts.map((s, i) => {
    const full = start.add((i + 1) * step, 'month').subtract(1, 'day');
    const last = i === starts.length - 1;
    let amount = i % perYear === perYear - 1 ? annual - each * (perYear - 1) : each;
    // a shorter last period is charged by months when it is whole months, else by days
    if (last && daysIn(end, full) - 1 >= MIN_PERIOD_DAYS) {
      const whole = Array.from({ length: step }, (_, m) => m).find(m => start.add(i * step + m, 'month').subtract(1, 'day').isSame(end, 'day'));
      amount = whole ? amount * whole / step : amount * daysIn(s, end) / daysIn(s, full);
    }
    return {
      label: starts.length === 1 ? tx("الدفعة الكاملة") : tx("دفعة {0}", [i + 1]),
      dueDate: s.format(DAY), amount: Math.round(amount * 100) / 100, periodStart: s.format(DAY), periodEnd: (last ? end : full).format(DAY),
    };
  });
}

/** Visits over all the contract years. */
export const amcVisitDates = (start: Dayjs, end: Dayjs, perYear: number) => periodStarts(start, end, 12 / perYear).map(d => d.format(DAY));

/** Problem of a plan the user edited, or null. Later years may have another price; the first year must match the annual value. */
export function amcPlanProblem(plan: AmcPlanLine[], start: Dayjs, end: Dayjs, annual: number): string | null {
  const bad = plan.find((p, i) => dayjs(p.dueDate).isBefore(start, 'day') || dayjs(p.dueDate).isAfter(end, 'day') || (i > 0 && p.dueDate < plan[i - 1].dueDate));
  if (bad) return tx("تاريخ {0} يجب أن يكون داخل مدة العقد وبعد تاريخ الدفعة السابقة", [bad.label]);
  const empty = plan.find(p => !(p.amount > 0));
  if (empty) return tx("أدخل مبلغ {0}", [empty.label]);
  if (end.isBefore(start.add(1, 'year').subtract(MIN_PERIOD_DAYS, 'day'), 'day')) return null;
  const year2 = start.add(1, 'year').format(DAY);
  const first = Math.round(plan.filter(p => p.periodStart < year2).reduce((s, p) => s + p.amount, 0) * 100) / 100;
  return first === Number(annual) ? null : tx("مجموع دفعات السنة الأولى ({0}) يجب أن يساوي القيمة السنوية ({1})", [first.toLocaleString(), Number(annual).toLocaleString()]);
}
