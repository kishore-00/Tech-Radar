export function isAllowedRequestOrigin(origin, host, frontendOrigin) {
  if (!origin) return true;
  try {
    const parsed = new URL(origin);
    return parsed.host === host || parsed.origin === frontendOrigin;
  } catch {
    return false;
  }
}
