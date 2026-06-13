export function nowIso() {
  return new Date().toISOString();
}

export function toSqlDate(value: Date | string | number) {
  return new Date(value).toISOString();
}

export function startOfDayIso(value: Date | string | number) {
  const date = new Date(value);
  date.setHours(0, 0, 0, 0);
  return date.toISOString();
}

export function endOfDayIso(value: Date | string | number) {
  const date = new Date(value);
  date.setHours(23, 59, 59, 999);
  return date.toISOString();
}
