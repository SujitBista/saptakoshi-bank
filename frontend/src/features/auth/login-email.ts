export function loginPathWithEmail(
  loginPath: string,
  email?: string | null
): string {
  const value = email?.trim() ?? "";
  if (!value) {
    return loginPath;
  }

  return `${loginPath}?${new URLSearchParams({ email: value }).toString()}`;
}

export function emailFromSearchParam(
  value: string | string[] | undefined
): string {
  const email = Array.isArray(value) ? value[0] ?? "" : value ?? "";
  return email.trim();
}
