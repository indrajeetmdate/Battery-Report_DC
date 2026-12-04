import { supabase } from './supabaseService';

export type BatteryChemistry = 'LFP' | 'NMC';

export interface BatteryComparisonInput {
  customer_name: string;
  phone_number: string;
  company_name: string;
  voltage: number;
  capacity: number;
  buying_cost: number;
  quantity: number;
  their_warranty_years: number | null;
  chemistry: BatteryChemistry;
}

export interface ProRataPeriod {
  period: string;
  duration: string;
  range: string;
  customerPays: string;
}

export interface ComparisonMetrics {
  energyWh: number;
  ratePerWh: number;
  dcUnitCost: number;
  dcTotalCost: number;
  theirUnitCost: number;
  theirTotalCost: number;
  dcWarrantyYears: number;
  dcWarrantyLabel: string;
  dcCostPerYear: number;
  theirCostPerYear: number | null;
  annualSavings: number | null;
  proRataSchedule: ProRataPeriod[];
}

export const PRICING_PER_WH: Record<BatteryChemistry, number> = {
  LFP: 12.5,
  NMC: 13.5,
};

export const WARRANTY_CONFIG: Record<
  BatteryChemistry,
  { totalYears: number; label: string; proRata: ProRataPeriod[] }
> = {
  LFP: {
    totalYears: 6,
    label: '6 Years (3 Full + 3 Pro-Rata)',
    proRata: [
      { period: 'Period I', duration: '12 Months (1st Yr Pro-Rata)', range: 'Months 1–12', customerPays: '70%' },
      { period: 'Period II', duration: '12 Months (2nd Yr Pro-Rata)', range: 'Months 13–24', customerPays: '80%' },
      { period: 'Period III', duration: '12 Months (3rd Yr Pro-Rata)', range: 'Months 25–36', customerPays: '90%' },
    ],
  },
  NMC: {
    totalYears: 4,
    label: '4 Years (2 Full + 2 Pro-Rata)',
    proRata: [
      { period: 'Period I', duration: '12 Months (1st Yr Pro-Rata)', range: 'Months 1–12', customerPays: '70%' },
      { period: 'Period II', duration: '12 Months (2nd Yr Pro-Rata)', range: 'Months 13–24', customerPays: '80%' },
    ],
  },
};

export const calculateComparison = (input: BatteryComparisonInput): ComparisonMetrics => {
  const qty = input.quantity && input.quantity > 0 ? input.quantity : 1;
  const energyWh = input.voltage * input.capacity;
  const ratePerWh = PRICING_PER_WH[input.chemistry];
  const dcUnitCost = Math.round(energyWh * ratePerWh);
  const dcTotalCost = dcUnitCost * qty;

  const theirUnitCost = Math.round(input.buying_cost);
  const theirTotalCost = theirUnitCost * qty;

  const warrantyInfo = WARRANTY_CONFIG[input.chemistry];
  const dcWarrantyYears = warrantyInfo.totalYears;
  const dcCostPerYear = Math.round(dcTotalCost / dcWarrantyYears);

  const theirWarranty = input.their_warranty_years && input.their_warranty_years > 0
    ? input.their_warranty_years
    : null;
  const theirCostPerYear = theirWarranty ? Math.round(theirTotalCost / theirWarranty) : null;
  const annualSavings = theirCostPerYear !== null ? theirCostPerYear - dcCostPerYear : null;

  return {
    energyWh,
    ratePerWh,
    dcUnitCost,
    dcTotalCost,
    theirUnitCost,
    theirTotalCost,
    dcWarrantyYears,
    dcWarrantyLabel: warrantyInfo.label,
    dcCostPerYear,
    theirCostPerYear,
    annualSavings,
    proRataSchedule: warrantyInfo.proRata,
  };
};

/** Save comparison lead to Supabase and notify DC Bot on WhatsApp (non-blocking) */
export const submitComparisonLead = async (
  input: BatteryComparisonInput,
  metrics: ComparisonMetrics
): Promise<void> => {
  const qty = input.quantity && input.quantity > 0 ? input.quantity : 1;

  try {
    const { error } = await supabase.from('battery_comparisons').insert([
      {
        customer_name: input.customer_name.trim() || null,
        phone_number: input.phone_number.trim() || null,
        company_name: input.company_name.trim(),
        voltage: input.voltage,
        capacity: input.capacity,
        buying_cost: input.buying_cost,
        quantity: qty,
        their_warranty_years: input.their_warranty_years,
        chemistry: input.chemistry,
        dc_unit_cost: metrics.dcUnitCost,
        dc_total_cost: metrics.dcTotalCost,
        dc_warranty_years: metrics.dcWarrantyYears,
      },
    ]);
    if (error) {
      console.warn('Supabase comparison insert warning:', error.message);
    }
  } catch (err) {
    console.warn('Failed to save comparison to Supabase:', err);
  }

  try {
    await fetch('/api/notify-whatsapp-comparison', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        customer_name: input.customer_name.trim(),
        phone_number: input.phone_number.trim(),
        company_name: input.company_name.trim(),
        voltage: input.voltage,
        capacity: input.capacity,
        buying_cost: input.buying_cost,
        quantity: qty,
        their_warranty_years: input.their_warranty_years,
        chemistry: input.chemistry,
        dc_total_cost: metrics.dcTotalCost,
        dc_warranty_years: metrics.dcWarrantyYears,
        dc_cost_per_year: metrics.dcCostPerYear,
        their_cost_per_year: metrics.theirCostPerYear,
      }),
    });
  } catch (err) {
    console.warn('WhatsApp DC Bot notification failed:', err);
  }
};
