
export interface BatterySpecs {
  chemistry: 'LFP' | 'NMC';
  nominalVoltage: number;
  ratedCapacity: number;
  ratedLifeCycle: number;
  bms: string;
  warrantyPeriod: string;
  // New fields
  cellType: string;
  series: number;
  parallel: number;
  applications: string[];
  terminalType: string;
  dimensions: string;
  weight: string;
  // Dimensions Breakdown
  length?: number;
  width?: number;
  height?: number;
  // Datasheet Cover Image
  productImageUrl?: string;
}

export interface DataPoint {
  duration: number; // in seconds or minutes
  voltage: number;
  current: number;
  capacity: number;
  temperature: number;
}

export interface LogEntry {
  step: string;
  phase: string;
  voltage: string;
  capacity: string;
  exitCondition: string;
  exitPhase: string;
}

export interface LoopSummary {
  metric: string;
  value: string | number;
}

export interface BmsComponentInfo {
  receivedGoodId: string;
  name: string;
  makeModel?: string;
  serials: string[];
  rawTokens?: string[];
  supplier?: string;
  invoiceNumber?: string;
}

export interface CellTestInfo {
  serialNumber: string;
  batchId: string;
  batchName: string;
  makeModel?: string;
  voltage: number | null;
  resistance: number | null;
  capacity: number | null;
  capacityAh: number | null;
  capacityMah: number | null;
  capacityFormatted: string;
  grade?: string;
  location?: string;
}

export interface UnitTraceabilitySummary {
  totalCells: number;
  testedCells: number;
  minCapacityAh: number | null;
  maxCapacityAh: number | null;
  avgCapacityAh: number | null;
  avgResistance: number | null;
  minResistance: number | null;
  maxResistance: number | null;
  avgVoltage: number | null;
  minVoltage: number | null;
  maxVoltage: number | null;
}

export interface UnitTraceabilityData {
  found: boolean;
  unitId?: string;
  finishedGoodId?: string;
  jobRef?: string;
  recipeName?: string;
  mfgTimestamp?: number;
  unitMetadata?: Record<string, any>;
  bms: BmsComponentInfo[];
  cells: CellTestInfo[];
  summary?: UnitTraceabilitySummary;
}

export interface ProcessedData {
  fileName: string;
  timeSeries: DataPoint[];
  logs: LogEntry[];
  loopSummary: LoopSummary[];
  traceability?: UnitTraceabilityData;
}
