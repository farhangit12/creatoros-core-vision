export type AgeAnswer = "ok" | "too-young";

/**
 * May someone born in this month use the app? 16 is the highest age of consent in Europe; India's DPDP Act asks
 * for a parent's verified consent below 18, which we can't take. Without the day, the birthday counts from the
 * month after. `undefined`: first ask whether they live in India.
 */
export function checkAge(
  born: { year: number; month: number },
  inIndia: boolean | undefined,
  today = new Date(),
): AgeAnswer | undefined {
  const months = (today.getUTCFullYear() - born.year) * 12 + today.getUTCMonth() + 1 - born.month;
  if (months > 18 * 12) return "ok";
  if (months <= 16 * 12) return "too-young";
  if (inIndia === undefined) return undefined;
  return inIndia ? "too-young" : "ok";
}
