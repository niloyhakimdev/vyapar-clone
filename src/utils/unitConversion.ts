export type UnitKey =
  | 'bag'
  | 'bottle'
  | 'box'
  | 'bundle'
  | 'can'
  | 'carton'
  | 'cubic_meter'
  | 'day'
  | 'dozen'
  | 'feet'
  | 'gram'
  | 'hour'
  | 'kg'
  | 'kilometer'
  | 'litre'
  | 'meter'
  | 'millilitre'
  | 'numbers'
  | 'pack'
  | 'pair'
  | 'piece'
  | 'quintal'
  | 'roll'
  | 'service'
  | 'set'
  | 'sqft'
  | 'sqm'
  | 'tablet'
  | 'ton'
  | 'unit';

export interface UnitDefinition {
  key: UnitKey;
  code: string;
  name: string;
  display: string;
}

export const STANDARD_UNITS: UnitDefinition[] = [
  { key: 'bag', code: 'BAG', name: 'Bags', display: 'BAGS ( Bag )' },
  { key: 'bottle', code: 'BTL', name: 'Bottles', display: 'BOTTLES ( Btl )' },
  { key: 'box', code: 'BOX', name: 'Box', display: 'BOX ( Box )' },
  { key: 'bundle', code: 'BDL', name: 'Bundles', display: 'BUNDLES ( Bdl )' },
  { key: 'can', code: 'CAN', name: 'Cans', display: 'CANS ( Can )' },
  { key: 'carton', code: 'CTN', name: 'Cartons', display: 'CARTONS ( Ctn )' },
  { key: 'cubic_meter', code: 'MTQ', name: 'Cubic Meter', display: 'CUBIC METER ( Mtq )' },
  { key: 'day', code: 'DAY', name: 'Day', display: 'DAY ( Day )' },
  { key: 'dozen', code: 'DZN', name: 'Dozens', display: 'DOZENS ( Dzn )' },
  { key: 'feet', code: 'FT', name: 'Feet', display: 'FEET ( Ft )' },
  { key: 'gram', code: 'GM', name: 'Grammes', display: 'GRAMMES ( Gm )' },
  { key: 'hour', code: 'HUR', name: 'Hour', display: 'HOUR ( Hur )' },
  { key: 'kg', code: 'KG', name: 'Kilograms', display: 'KILOGRAMS ( Kg )' },
  { key: 'kilometer', code: 'KMT', name: 'Kilometer', display: 'KILOMETER ( Kmt )' },
  { key: 'litre', code: 'LTR', name: 'Litre', display: 'LITRE ( Ltr )' },
  { key: 'meter', code: 'MTR', name: 'Meters', display: 'METERS ( Mtr )' },
  { key: 'millilitre', code: 'ML', name: 'Mililitre', display: 'MILILITRE ( Ml )' },
  { key: 'numbers', code: 'NOS', name: 'Numbers', display: 'NUMBERS ( Nos )' },
  { key: 'pack', code: 'PAC', name: 'Packs', display: 'PACKS ( Pac )' },
  { key: 'pair', code: 'PRS', name: 'Pairs', display: 'PAIRS ( Prs )' },
  { key: 'piece', code: 'PCS', name: 'Pieces', display: 'PIECES ( Pcs )' },
  { key: 'quintal', code: 'QTL', name: 'Quintal', display: 'QUINTAL ( Qtl )' },
  { key: 'roll', code: 'ROL', name: 'Rolls', display: 'ROLLS ( Rol )' },
  { key: 'service', code: 'SER', name: 'Service', display: 'SERVICE ( Ser )' },
  { key: 'set', code: 'SET', name: 'Set', display: 'SET ( Set )' },
  { key: 'sqft', code: 'SQF', name: 'Square Feet', display: 'SQUARE FEET ( Sqf )' },
  { key: 'sqm', code: 'SQM', name: 'Square Meters', display: 'SQUARE METERS ( Sqm )' },
  { key: 'tablet', code: 'TBS', name: 'Tablets', display: 'TABLETS ( Tbs )' },
  { key: 'ton', code: 'TON', name: 'Ton / Metric Ton', display: 'TON / METRIC TON ( Ton )' },
  { key: 'unit', code: 'UNT', name: 'Unit', display: 'UNIT ( Unit )' },
];

export const ALL_UNIT_KEYS: UnitKey[] = STANDARD_UNITS.map((u) => u.key);

export const UNIT_KEY_TO_CODE: Record<UnitKey, string> = STANDARD_UNITS.reduce(
  (acc, u) => {
    acc[u.key] = u.code;
    return acc;
  },
  {} as Record<UnitKey, string>,
);

export const UNIT_CODE_TO_KEY: Record<string, UnitKey> = {
  // Bags
  bag: 'bag',
  bags: 'bag',
  // Bottles
  btl: 'bottle',
  bottle: 'bottle',
  bottles: 'bottle',
  // Box
  box: 'box',
  boxes: 'box',
  // Bundles
  bdl: 'bundle',
  bundle: 'bundle',
  bundles: 'bundle',
  // Cans
  can: 'can',
  cans: 'can',
  // Cartons
  ctn: 'carton',
  carton: 'carton',
  cartons: 'carton',
  // Cubic Meter
  mtq: 'cubic_meter',
  'cubic meter': 'cubic_meter',
  'cubic meters': 'cubic_meter',
  // Day
  day: 'day',
  days: 'day',
  // Dozens
  dzn: 'dozen',
  dozen: 'dozen',
  dozens: 'dozen',
  // Feet
  ft: 'feet',
  feet: 'feet',
  foot: 'feet',
  // Grammes
  gm: 'gram',
  g: 'gram',
  gram: 'gram',
  grams: 'gram',
  grammes: 'gram',
  // Hour
  hur: 'hour',
  hr: 'hour',
  hour: 'hour',
  hours: 'hour',
  hourly: 'hour',
  // Kilograms
  kg: 'kg',
  kgs: 'kg',
  kilogram: 'kg',
  kilograms: 'kg',
  // Kilometer
  kmt: 'kilometer',
  km: 'kilometer',
  kilometer: 'kilometer',
  kilometers: 'kilometer',
  // Litre
  ltr: 'litre',
  liter: 'litre',
  litres: 'litre',
  liters: 'litre',
  // Meters
  mtr: 'meter',
  m: 'meter',
  meter: 'meter',
  meters: 'meter',
  metre: 'meter',
  metres: 'meter',
  // Mililitre
  ml: 'millilitre',
  mililitre: 'millilitre',
  millilitre: 'millilitre',
  milliliter: 'millilitre',
  // Numbers
  nos: 'numbers',
  no: 'numbers',
  number: 'numbers',
  numbers: 'numbers',
  // Packs
  pac: 'pack',
  pk: 'pack',
  pack: 'pack',
  packs: 'pack',
  packet: 'pack',
  packets: 'pack',
  // Pairs
  prs: 'pair',
  pr: 'pair',
  pair: 'pair',
  pairs: 'pair',
  // Pieces
  pcs: 'piece',
  pc: 'piece',
  piece: 'piece',
  pieces: 'piece',
  // Quintal
  qtl: 'quintal',
  quintal: 'quintal',
  quintals: 'quintal',
  // Rolls
  rol: 'roll',
  roll: 'roll',
  rolls: 'roll',
  // Service
  ser: 'service',
  service: 'service',
  services: 'service',
  // Set
  set: 'set',
  sets: 'set',
  // Square Feet
  sqf: 'sqft',
  sft: 'sqft',
  sqft: 'sqft',
  'square feet': 'sqft',
  'square foot': 'sqft',
  // Square Meters
  sqm: 'sqm',
  'square meter': 'sqm',
  'square meters': 'sqm',
  // Tablets
  tbs: 'tablet',
  tab: 'tablet',
  tablet: 'tablet',
  tablets: 'tablet',
  // Ton / Metric Ton
  ton: 'ton',
  tons: 'ton',
  'metric ton': 'ton',
  // Unit
  unt: 'unit',
  unit: 'unit',
  units: 'unit',
};

/**
 * Returns the standardized uppercase unit code (e.g., 'PCS', 'BOX', 'CTN', 'KG')
 */
export function getUnitCode(keyOrCode: string | null | undefined, fallback = 'PCS'): string {
  if (!keyOrCode || !keyOrCode.trim()) return fallback;
  const clean = keyOrCode.trim().toLowerCase();
  const matchedKey = UNIT_CODE_TO_KEY[clean];
  if (matchedKey && UNIT_KEY_TO_CODE[matchedKey]) {
    return UNIT_KEY_TO_CODE[matchedKey];
  }
  return keyOrCode.trim().toUpperCase();
}

/**
 * Returns the canonical UnitKey (e.g., 'piece', 'box', 'carton') for translation lookups
 */
export function getUnitKey(keyOrCode: string | null | undefined): UnitKey {
  if (!keyOrCode || !keyOrCode.trim()) return 'piece';
  const clean = keyOrCode.trim().toLowerCase();
  return UNIT_CODE_TO_KEY[clean] ?? 'piece';
}

/**
 * Formats conversion summary string: e.g. "1 CTN = 10 PCS"
 */
export function formatUnitConversion(
  primaryUnit: string | null | undefined,
  secondaryUnit: string | null | undefined,
  conversionRate: number | string | null | undefined,
): string {
  const pCode = getUnitCode(primaryUnit);
  const sCode = secondaryUnit ? getUnitCode(secondaryUnit) : null;
  const rate = Number(conversionRate);

  if (!sCode || sCode === pCode || !rate || rate <= 0 || rate === 1) {
    return pCode;
  }

  return `1 ${pCode} = ${rate} ${sCode}`;
}

/**
 * Converts a quantity in `selectedUnit` to primary (base) unit.
 * E.g., if 1 CTN = 10 PCS, selling 5 PCS converts to 0.5 CTN.
 */
export function convertToBaseQuantity(
  quantity: number,
  selectedUnit: string,
  baseUnit: string,
  secondaryUnit?: string | null,
  conversionRate?: number | null,
): number {
  if (!quantity || !Number.isFinite(quantity)) return 0;
  const selCode = getUnitCode(selectedUnit);
  const baseCode = getUnitCode(baseUnit);
  const secCode = secondaryUnit ? getUnitCode(secondaryUnit) : null;
  const rate = Number(conversionRate);

  if (secCode && selCode === secCode && rate > 0 && selCode !== baseCode) {
    return quantity / rate;
  }
  return quantity;
}

/**
 * Converts a quantity from primary (base) unit to `targetUnit`.
 * E.g., 5 CTN with rate 10 converts to 50 PCS.
 */
export function convertFromBaseQuantity(
  baseQuantity: number,
  targetUnit: string,
  baseUnit: string,
  secondaryUnit?: string | null,
  conversionRate?: number | null,
): number {
  if (!baseQuantity || !Number.isFinite(baseQuantity)) return 0;
  const targetCode = getUnitCode(targetUnit);
  const baseCode = getUnitCode(baseUnit);
  const secCode = secondaryUnit ? getUnitCode(secondaryUnit) : null;
  const rate = Number(conversionRate);

  if (secCode && targetCode === secCode && rate > 0 && targetCode !== baseCode) {
    return baseQuantity * rate;
  }
  return baseQuantity;
}

/**
 * Converts a unit price when switching between primary and secondary units.
 * Supports:
 * - convertUnitPrice(currentPrice, fromUnit, toUnit, secondaryUnit, conversionRate)
 * - convertUnitPrice(basePrice, targetUnit, baseUnit, secondaryUnit, conversionRate)
 * - convertUnitPrice(currentPrice, fromUnit, toUnit, conversionRate)
 */
export function convertUnitPrice(
  price: number,
  unitA: string,
  unitB: string,
  secondaryUnitOrRate?: string | number | null,
  conversionRate?: number | null,
): number {
  if (!price || !Number.isFinite(price)) return 0;
  const codeA = getUnitCode(unitA);
  const codeB = getUnitCode(unitB);
  if (codeA === codeB) return price;

  let secondaryCode: string | null = null;
  let rate = 0;

  if (typeof secondaryUnitOrRate === 'number') {
    rate = secondaryUnitOrRate;
  } else {
    secondaryCode = secondaryUnitOrRate ? getUnitCode(secondaryUnitOrRate) : null;
    rate = Number(conversionRate);
  }

  if (rate <= 0) return price;

  if (secondaryCode) {
    // If unitB is secondaryUnit, converting TO secondary unit -> price / rate
    if (codeB === secondaryCode) {
      return Math.round((price / rate) * 100) / 100;
    }
    // If unitA is secondaryUnit, converting FROM secondary unit -> price * rate
    if (codeA === secondaryCode) {
      return Math.round(price * rate * 100) / 100;
    }
  }

  return Math.round((price / rate) * 100) / 100;
}

/**
 * Returns available units array for picker / invoice chips
 */
export function getAvailableProductUnits(
  primaryUnit?: string | null,
  secondaryUnit?: string | null,
): string[] {
  const pCode = getUnitCode(primaryUnit || 'PCS');
  const sCode = secondaryUnit ? getUnitCode(secondaryUnit) : null;
  if (sCode && sCode !== pCode) {
    return [pCode, sCode];
  }
  return [pCode];
}
