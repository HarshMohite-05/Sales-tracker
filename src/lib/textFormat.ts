// Capitalisation applied as people type, so names and notes are saved consistently.
// Only lowercase letters are raised: anything typed in capitals (e.g. "NGPL", "MIDC") stays as it is.

/** First letter of every word in capitals, e.g. "cipla labs, pune" -> "Cipla Labs, Pune". For names, cities, addresses. */
export function capitalizeWords(value: string): string {
  return value.replace(/(^|[\s(/,.-])(\p{Ll})/gu, (_, before: string, letter: string) => before + letter.toUpperCase());
}

/** First letter of the text in capitals, e.g. "client wants a demo" -> "Client wants a demo". For longer text. */
export function capitalizeFirst(value: string): string {
  return value.replace(/^(\s*)(\p{Ll})/u, (_, space: string, letter: string) => space + letter.toUpperCase());
}

/** Indian mobile number as typed or pasted: digits only, at most 10, without a +91 or 0 in front. */
export function mobileInput(value: string): string {
  let digits = value.replace(/\D/g, '');
  if (digits.length > 10 && digits.startsWith('91')) digits = digits.slice(2);
  else if (digits.length > 10 && digits.startsWith('0')) digits = digits.slice(1);
  return digits.slice(0, 10);
}

/** A mobile number must be exactly 10 digits. Returns the error to show, or null. */
export function mobileError(value: unknown, label = 'Mobile number'): string | null {
  return typeof value === 'string' && /^\d{10}$/.test(value.trim()) ? null : `${label} must be exactly 10 digits`;
}
