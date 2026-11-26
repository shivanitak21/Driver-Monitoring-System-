let readToken: () => string | null = () => null;

/** Session store registers this so the HTTP client can attach the bearer token. */
export function setAuthTokenReader(read: () => string | null) {
  readToken = read;
}

export function currentAuthToken(): string | null {
  const token = readToken();
  return token && token.trim() ? token.trim() : null;
}
