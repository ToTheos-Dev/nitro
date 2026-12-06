export const ISR_URL_PARAM = "__isr_route";

export function isrRouteRewrite(
  reqUrl: string,
  xNowRouteMatches: string | null
): [pathname: string, search: string] | undefined {
  const queryIndex = reqUrl.indexOf("?");
  const reqParams =
    queryIndex === -1 ? new URLSearchParams() : new URLSearchParams(reqUrl.slice(queryIndex + 1));

  // The header is the normal carrier; the query covers `passQuery` (#3539) and
  // a header without the param (#4446). `URLSearchParams` already decodes once;
  // decoding again would over-decode slugs and throw on a literal `%`.
  const isrURL =
    (xNowRouteMatches ? new URLSearchParams(xNowRouteMatches).get(ISR_URL_PARAM) : null) ??
    reqParams.get(ISR_URL_PARAM);
  const pathname = normalizeInternalPath(isrURL);
  if (!pathname) return;

  // Preserve `allowQuery` params, which Vercel forwards onto the rewritten
  // request URL. `x-now-route-matches` is intentionally not merged in: it
  // carries the route regex capture groups (named like `slug`, numeric like
  // `0`), not user query, and merging them would pollute the render and the
  // shared ISR cache entry.
  reqParams.delete(ISR_URL_PARAM);
  return [pathname, reqParams.toString()];
}

// Return the path the URL parser will actually use, but only when it is the
// same path (modulo percent-encoding) and stays on this origin.
function normalizeInternalPath(value: string | null): string | undefined {
  if (!value?.startsWith("/") || /\p{Cc}/u.test(value)) return;
  try {
    const url = new URL(value, "http://localhost");
    if (url.origin !== "http://localhost") return;
    if (url.pathname === value) return url.pathname;
    return decodePath(url.pathname) === value ? url.pathname : undefined;
  } catch {
    return;
  }
}

function decodePath(pathname: string): string | undefined {
  try {
    return decodeURIComponent(pathname);
  } catch {
    return;
  }
}
