export const COUNTRY_CODES = [
  { code: "+91", label: "India (+91)" },
  { code: "+971", label: "UAE (+971)" },
  { code: "+1", label: "USA / CA (+1)" },
  { code: "+44", label: "UK (+44)" },
  { code: "+65", label: "Singapore (+65)" },
  { code: "+61", label: "Australia (+61)" },
  { code: "+966", label: "Saudi (+966)" },
  { code: "+974", label: "Qatar (+974)" },
  { code: "+977", label: "Nepal (+977)" },
  { code: "+94", label: "Sri Lanka (+94)" },
  { code: "+880", label: "Bangladesh (+880)" },
  { code: "+66", label: "Thailand (+66)" },
  { code: "+60", label: "Malaysia (+60)" },
  { code: "+49", label: "Germany (+49)" },
  { code: "+33", label: "France (+33)" },
];

export function formatPhoneWithCode(
  countryCode: string,
  rawPhone: string
): string {
  const trimmed = rawPhone.trim();
  if (!trimmed) return "";
  if (trimmed.startsWith("+")) return trimmed;
  return `${countryCode} ${trimmed}`;
}

export function splitPhoneWithCode(fullPhone?: string | null): {
  countryCode: string;
  phone: string;
} {
  const trimmed = fullPhone?.trim() || "";
  if (!trimmed) {
    return { countryCode: "+91", phone: "" };
  }
  const sorted = [...COUNTRY_CODES].sort(
    (a, b) => b.code.length - a.code.length
  );
  for (const entry of sorted) {
    if (trimmed.startsWith(entry.code)) {
      return {
        countryCode: entry.code,
        phone: trimmed.slice(entry.code.length).trim(),
      };
    }
  }
  return { countryCode: "+91", phone: trimmed };
}
