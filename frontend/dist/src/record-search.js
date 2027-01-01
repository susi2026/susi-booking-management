// Search partial phone numbers, including Sri Lankan local and international formats.
export function phoneVariants(value) {
  const digits = String(value ?? '').replace(/\D/g, '');
  if (!digits) return [];
  const normalized = digits.startsWith('0094') ? digits.slice(2) : digits;
  const variants = [digits, normalized];
  if (normalized.startsWith('94') && normalized.length >= 11)
    variants.push('0' + normalized.slice(2), normalized.slice(2));
  if (normalized.startsWith('0') && normalized.length === 10)
    variants.push('94' + normalized.slice(1), normalized.slice(1));
  return [...new Set(variants)];
}
export function matchesRecord(query, record, ...fields) {
  const q = String(query ?? '')
    .trim()
    .toLowerCase();
  if (!q) return true;
  if (
    [record.name, record.ref, record.email, record.phone, record.whatsapp, record.address, ...fields]
      .map((v) => String(v ?? ''))
      .join(' ')
      .toLowerCase()
      .includes(q)
  )
    return true;
  if (!/^[+\d\s().-]+$/.test(q) || !/\d/.test(q)) return false;
  const digits = q.replace(/\D/g, '');
  return [record.phone, record.whatsapp].some((v) =>
    phoneVariants(v).some(
      (n) => n.includes(digits) || (digits.startsWith('0094') && n.includes(digits.slice(2))),
    ),
  );
}
