export const shifts = ["Morning", "Evening"];

// The anchor is the centre's calendar day. Use UTC only for calendar arithmetic.
export function periodDates(today, days) {
  const end = Date.parse(today + "T00:00:00Z");
  return Array.from({ length: days }, (_, index) =>
    new Date(end - index * 86400000).toISOString().slice(0, 10),
  );
}

export function periodCollections(entries, dates) {
  const first = dates.at(-1),
    last = dates[0];
  return entries.filter((row) => {
    const day = row.occurred_at.slice(0, 10);
    return (
      row.kind === "Collection" &&
      !row.reversed_by &&
      day >= first &&
      day <= last
    );
  });
}

export function attendance(farmers, rows, dates, pauses = [], types = []) {
  const delivered = new Set(
    rows
      .filter((r) => !r.reversed_by && (!r.kind || r.kind === "Collection"))
      .map((r) =>
        [
          r.farmer_id,
          r.occurred_at.slice(0, 10),
          r.shift_name,
          r.milk_type,
        ].join("/"),
      ),
  );
  function index(records) {
    const groups = new Map();
    for (const record of records) {
      if (!groups.has(record.farmer_id)) groups.set(record.farmer_id, []);
      groups.get(record.farmer_id).push(record);
    }
    return groups;
  }
  const breaks = index(pauses),
    changes = index(types);
  const counts = {
    Morning: { Collected: 0, Pending: 0 },
    Evening: { Collected: 0, Pending: 0 },
  };
  const registered = new Set();
  function requirement(farmer, date, shift) {
    if (date < farmer.registered_on) return null;
    const periods = breaks.get(farmer.id) || [];
    if (!farmer.active && !periods.some((p) => !p.end_day)) return null;
    if (
      periods.some(
        (p) => date >= p.start_day && (!p.end_day || date < p.end_day),
      )
    )
      return null;
    const type =
      changes.get(farmer.id)?.find((change) => change.until_day > date)
        ?.milk_type ?? farmer.milk_type;
    const expected = type === "Both" ? ["Cow", "Buffalo"] : [type];
    const completed = [],
      pending = [];
    for (const milk of expected) {
      const done = delivered.has([farmer.id, date, shift, milk].join("/"));
      (done ? completed : pending).push(milk);
    }
    const status = !completed.length
      ? "Pending"
      : pending.length
        ? "Partially completed"
        : "Completed";
    return { farmer, date, shift, expected, completed, pending, status };
  }
  for (const date of dates)
    for (const farmer of farmers)
      for (const shift of shifts) {
        const entry = requirement(farmer, date, shift);
        if (!entry) continue;
        registered.add(farmer.id);
        counts[shift].Collected += entry.completed.length;
        counts[shift].Pending += entry.pending.length;
      }
  function list(shift, status) {
    const result = [];
    for (const date of dates)
      for (const farmer of farmers) {
        const item = requirement(farmer, date, shift);
        if (
          item &&
          (status === "Collected" ? item.completed : item.pending).length
        )
          result.push(item);
      }
    return result;
  }
  return { counts, list, requirement, registered: registered.size };
}
