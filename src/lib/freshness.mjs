// Review dates are inclusive UTC boundaries. A review is not an enrollment decision.
export const day = 86400000;
export function calendar(value) {
  if (typeof value !== "string" || !/^\d{4}-\d\d-\d\d$/.test(value)) return NaN;
  const ms = Date.parse(value);
  return Number.isFinite(ms) && new Date(ms).toISOString().startsWith(value) ? ms : NaN;
}

export function deadlineMs(value) {
  if (typeof value !== "string" || !/^\d{4}-\d\d-\d\dT(?:[01]\d|2[0-3]):[0-5]\d(?::[0-5]\d(?:\.\d+)?)?(?:Z|[+-](?:[01]\d|2[0-3]):[0-5]\d)$/.test(value)
      || !Number.isFinite(calendar(value.slice(0,10)))) return NaN;
  return Date.parse(value);
}

export function freshness(row, now = Date.now()) {
  const checked = calendar(row.checkedAt);
  const fields = [row.registrationDeadline, row.deadline].filter(v=>v!=null);
  const end = Math.min(...fields.map(deadlineMs));
  const f = row.facets ?? {};
  const interval = row.stage==="closed" || f.enrollment==="CLOSED" ? 60
    : f.enrollment==="UPCOMING" || ["planned","announced","funding","procurement"].includes(row.stage) ? 7
    : ["retraining","mobility"].includes(f.kind) || f.fundedPublished ? 14
    : f.kind==="materials" || f.enrollment==="ONGOING" ? 30 : 14;
  const explicit = [row.nextCheckAt,row.reviewBy].filter(v=>v!==undefined).map(calendar);
  const scheduled = explicit.length ? Math.min(...explicit) : checked + interval*day;
  const invalid = !Number.isFinite(checked) || checked>now || !Number.isFinite(scheduled) ||
    scheduled<checked || Number.isNaN(end);
  // A dated deadline takes precedence over a longer editorial cadence.
  const due = Math.min(scheduled, end-day);
  const reason = invalid ? "invalid-date" : row.reviewRequired ? "conflict"
    : end<=now ? "deadline-passed" : now>=due ? (due===end-day ? "deadline-near" : "review-due") : null;
  return {reason, dueAt:invalid ? null : new Date(due).toISOString(),
    ageDays:checked<=now ? Math.floor((now-checked)/day) : null,
    overdueDays:invalid ? null : Math.max(0,Math.floor((now-due)/day)),
    intervalDays:invalid ? null : (scheduled-checked)/day};
}
