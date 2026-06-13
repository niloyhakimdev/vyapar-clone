export type ValidationResult = { ok: true } | { ok: false; message: string };

export const ok = (): ValidationResult => ({ ok: true });
export const fail = (message: string): ValidationResult => ({ ok: false, message });

export function required(value: unknown, label: string): ValidationResult {
  return String(value ?? '').trim() ? ok() : fail(`${label} is required.`);
}

export function nonNegativeNumber(value: number, label: string): ValidationResult {
  return Number.isFinite(value) && value >= 0 ? ok() : fail(`${label} must be zero or more.`);
}

export function percentage(value: number, label: string): ValidationResult {
  return Number.isFinite(value) && value >= 0 && value <= 100 ? ok() : fail(`${label} must be between 0 and 100.`);
}

export function combineValidations(...results: ValidationResult[]): ValidationResult {
  return results.find((result) => !result.ok) ?? ok();
}
