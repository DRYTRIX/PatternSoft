/**
 * Parametric / measurement table types for formula-based drafting.
 */

export interface NamedMeasurement {
  name: string
  valueMm: number
  /** Optional unit label for display */
  unit?: 'mm' | 'cm' | 'in'
}

export interface DerivedMeasurement {
  name: string
  /** Formula expression (e.g. "bust / 10", "armholeDepth = bust / 4 + 2") */
  formula: string
}

export interface MeasurementTable {
  /** Named base measurements (user or size chart) */
  named: Record<string, number>
  /** Derived measurements: name -> formula string */
  derived: Record<string, string>
}
