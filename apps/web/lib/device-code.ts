// Device codes are 8 characters from A-Z and 2-9, without I and O (the API alphabet), shown as XXXX-XXXX.
const CODE_SHAPE = /^[A-HJ-NP-Z2-9]{8}$/;

// Typed or pasted codes may have dashes, spaces or lowercase letters. The API normalises the same way.
export function normalizeDeviceCode(raw: string): string {
  return raw.replace(/[\s-]/g, '').toUpperCase();
}

export function isDeviceCode(normalized: string): boolean {
  return CODE_SHAPE.test(normalized);
}
