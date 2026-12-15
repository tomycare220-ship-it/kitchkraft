/**
 * Strict Google Maps Platform (GMP) quota / key error classifier.
 * Prevents false-positive console.error interceptions from non-Maps application or API errors.
 */

const UNAMBIGUOUS_GMP_ERROR_PATTERN =
  /\b(OverQuotaMapError|ApiTargetBlockedMapError|ApiNotActivatedMapError|BillingNotEnabledMapError|InvalidKeyMapError|RefererNotAllowedMapError|ExpiredKeyMapError|ProjectDeniedMapError)\b|Google Maps JavaScript API (error|warning)/i;

const GENERIC_QUOTA_OR_DENIED_PATTERN =
  /\b(REQUEST_DENIED|OVER_QUERY_LIMIT|OVER_DAILY_LIMIT|QuotaExceeded)\b/i;

const GMP_CONTEXT_PATTERN =
  /maps\.googleapis\.com|google\s+maps|google\.maps|mapsjs|gm_authFailure|gmp[-_]|maps\s+api|geocoder|places\s*service|directions\s*service|streetview/i;

/**
 * Safely serializes console.error arguments into a diagnostic string without throwing on circular objects.
 */
export function formatConsoleErrorArgs(args: unknown[]): string {
  if (!Array.isArray(args) || args.length === 0) return '';
  return args
    .map((arg) => {
      if (typeof arg === 'string') return arg;
      if (arg instanceof Error) {
        return [arg.name, arg.message, arg.stack].filter(Boolean).join(' ');
      }
      if (arg && typeof arg === 'object') {
        try {
          return JSON.stringify(arg);
        } catch {
          return String(arg);
        }
      }
      return String(arg);
    })
    .join(' ')
    .trim();
}

/**
 * Returns true ONLY when the console error message genuinely originates from a
 * Google Maps Platform quota, billing, or API key failure.
 */
export function isGmpQuotaErrorArgs(args: unknown[]): boolean {
  const joined = formatConsoleErrorArgs(args);
  if (!joined) return false;

  // 1. Unambiguous Google Maps JavaScript API error codes always qualify
  if (UNAMBIGUOUS_GMP_ERROR_PATTERN.test(joined)) {
    return true;
  }

  // 2. Generic status codes (REQUEST_DENIED, OVER_QUERY_LIMIT, QuotaExceeded)
  //    MUST also contain explicit Google Maps Platform context so unrelated
  //    backend, auth, payment, or React errors never trigger the Maps banner.
  if (GENERIC_QUOTA_OR_DENIED_PATTERN.test(joined) && GMP_CONTEXT_PATTERN.test(joined)) {
    return true;
  }

  return false;
}
