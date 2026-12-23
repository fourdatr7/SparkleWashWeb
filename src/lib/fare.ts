/** Money is in integer minor units. Multipliers are integer basis points (10,000 = 1x). */
export type FareInput = {
  baseFare: number; vehicleBps: number; surgeBps: number; distanceFee: number;
  peakFee: number; adjustment: number; addOns: number[]; taxBps: number;
  discount: number; minFare: number; maxFare: number;
};
const scale = (amount: number, bps: number) => Math.round(amount * bps / 10_000);
export function calculateFare(i: FareInput) {
  for (const [key, value] of Object.entries(i)) {
    for (const n of Array.isArray(value) ? value : [value]) {
      if (!Number.isSafeInteger(n) || (key !== 'adjustment' && n < 0)) throw new Error(`Invalid ${key}`);
    }
  }
  if (i.minFare > i.maxFare) throw new Error('Invalid fare caps');
  const vehicleFare = scale(i.baseFare, i.vehicleBps);
  const surgedFare = scale(vehicleFare, i.surgeBps);
  const addOns = i.addOns.reduce((a, b) => a + b, 0);
  const subtotal = Math.max(0, surgedFare + i.distanceFee + i.peakFee + i.adjustment + addOns);
  const discount = Math.min(i.discount, subtotal);
  const tax = scale(subtotal - discount, i.taxBps);
  const uncappedTotal = subtotal - discount + tax;
  const finalTotal = Math.min(i.maxFare, Math.max(i.minFare, uncappedTotal));
  if (![vehicleFare, surgedFare, subtotal, tax, finalTotal].every(Number.isSafeInteger)) throw new Error('Fare overflow');
  return {base_fare: i.baseFare, vehicle_multiplier_bps: i.vehicleBps, vehicle_fare: vehicleFare,
    surge_multiplier_bps: i.surgeBps, surged_fare: surgedFare, distance_fee: i.distanceFee,
    peak_time_fee: i.peakFee, weather_or_demand_adjustment: i.adjustment, add_ons: i.addOns,
    subtotal, discount, tax, uncapped_total: uncappedTotal, min_fare: i.minFare,
    max_fare: i.maxFare, cap_adjustment: finalTotal - uncappedTotal, final_total: finalTotal};
}
