export const STAFF_AVATAR_BUCKET = "staff-avatars";
export const MAX_AVATAR_BYTES = 5 * 1024 * 1024;
export const avatarFormats = ["image/jpeg", "image/png", "image/webp"];

export function employeeAvatarUrl(version: string | null) {
  return version ? `/api/staff/avatar?v=${encodeURIComponent(version)}` : null;
}

export function validateEmployeeDetails(input: { firstName: string; lastName: string; phone: string }) {
  const firstName = input.firstName.trim();
  const lastName = input.lastName.trim();
  const phone = input.phone.trim();
  if (!firstName || !lastName || firstName.length > 80 || lastName.length > 80) return "Completează numele și prenumele, cu maximum 80 de caractere fiecare.";
  if (phone && (!/^\+?[\d\s().-]{5,32}$/.test(phone) || phone.replace(/\D/g, "").length < 5)) return "Introdu un număr de telefon valid sau lasă câmpul liber.";
  return null;
}
