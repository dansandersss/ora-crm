export function normalizeClientPhone(value: string) {
  const trimmed = value.trim();
  const digits = trimmed.replace(/\D/g, "");
  if (!digits) return "";
  if (trimmed.startsWith("+")) return `+${digits}`;
  if (digits.startsWith("00")) return `+${digits.slice(2)}`;
  if (digits.length === 9 && digits.startsWith("0")) return `+373${digits.slice(1)}`;
  return `+${digits}`;
}

export function validateClient(values: { fullName: string; phone: string }) {
  const errors: Partial<Record<"fullName" | "phone", string>> = {};
  if (!values.fullName.trim()) errors.fullName = "Introdu numele complet.";
  else if (values.fullName.trim().length > 120) errors.fullName = "Numele este prea lung.";
  if (!/^\+[1-9][0-9]{7,14}$/.test(normalizeClientPhone(values.phone))) errors.phone = "Introdu un număr de telefon valid.";
  return errors;
}
