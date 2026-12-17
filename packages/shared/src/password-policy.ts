export const PASSWORD_MIN_LENGTH = 8;
export const PASSWORD_MAX_LENGTH = 72;
export const PASSWORD_MAX_BYTES = 72;

export const PASSWORD_POLICY_HINT =
  "Use 8 to 72 characters with an uppercase letter, a lowercase letter, a number, and a symbol. Avoid common passwords and your username or email.";

export interface PasswordPolicyContext {
  label?: string;
  username?: string;
  email?: string;
}

const COMMON_PASSWORDS = new Set([
  "password",
  "password1",
  "password12",
  "password123",
  "password1234",
  "passw0rd",
  "admin",
  "admin123",
  "admin1234",
  "administrator",
  "qwerty",
  "qwerty123",
  "qwertyuiop",
  "asdfghjkl",
  "zxcvbnm",
  "12345678",
  "123456789",
  "1234567890",
  "11111111",
  "00000000",
  "welcome",
  "welcome1",
  "welcome123",
  "letmein",
  "letmein1",
  "changeme",
  "changeme1",
  "iloveyou",
  "abc123",
  "abc12345",
  "saptakoshi",
  "saptakoshi123",
  "trustno1",
  "sunshine",
  "princess",
  "football",
  "baseball",
  "dragon",
  "monkey",
  "master",
  "login",
  "starwars",
  "whatever",
  "shadow",
  "1qaz2wsx",
]);

const COMMON_BASES = [
  "password",
  "passw0rd",
  "qwertyuiop",
  "qwerty",
  "asdfgh",
  "admin",
  "administrator",
  "welcome",
  "letmein",
  "changeme",
  "iloveyou",
  "saptakoshi",
  "trustno1",
  "sunshine",
  "princess",
  "football",
  "baseball",
  "dragon",
  "monkey",
  "master",
  "login",
  "shadow",
  "starwars",
];

export function getPasswordPolicyError(
  password: string,
  context: PasswordPolicyContext = {}
): string | null {
  const label = context.label?.trim() || "Password";
  const value = password.trim();

  if (!value) {
    return `${label} is required`;
  }

  if (value.length < PASSWORD_MIN_LENGTH) {
    return `${label} must be at least ${PASSWORD_MIN_LENGTH} characters`;
  }

  if (value.length > PASSWORD_MAX_LENGTH || utf8ByteLength(value) > PASSWORD_MAX_BYTES) {
    return `${label} must be ${PASSWORD_MAX_LENGTH} characters or fewer`;
  }

  const missing = missingCharacterClasses(value);
  if (missing.length > 0) {
    return `${label} must include ${formatList(missing)}`;
  }

  if (isPredictablePassword(value)) {
    return `${label} is too easy to guess. Choose a password that is harder to predict.`;
  }

  if (containsIdentity(value, context.username, context.email)) {
    return `${label} must not contain the username or email`;
  }

  return null;
}

function missingCharacterClasses(password: string): string[] {
  const missing: string[] = [];

  if (!/[A-Z]/.test(password)) {
    missing.push("an uppercase letter");
  }

  if (!/[a-z]/.test(password)) {
    missing.push("a lowercase letter");
  }

  if (!/[0-9]/.test(password)) {
    missing.push("a number");
  }

  if (!/[^A-Za-z0-9]/.test(password)) {
    missing.push("a symbol");
  }

  return missing;
}

function isPredictablePassword(password: string): boolean {
  const lower = password.toLowerCase();
  const compact = lower.replace(/[^a-z0-9]/g, "");

  if (COMMON_PASSWORDS.has(lower) || COMMON_PASSWORDS.has(compact)) {
    return true;
  }

  const letters = compact.replace(/[0-9]/g, "");
  if (COMMON_BASES.includes(letters)) {
    return true;
  }

  if (
    COMMON_BASES.some(
      (base) => base.length >= 6 && compact.includes(base)
    )
  ) {
    return true;
  }

  if (/(.)\1{5,}/.test(lower)) {
    return true;
  }

  return hasSequentialRun(lower);
}

function hasSequentialRun(password: string): boolean {
  const runs = password.match(/[a-z0-9]{6,}/g) ?? [];

  return runs.some((run) => {
    for (let index = 0; index <= run.length - 6; index += 1) {
      if (isSequential(run.slice(index, index + 6))) {
        return true;
      }
    }

    return false;
  });
}

function isSequential(value: string): boolean {
  const codes = [...value].map((char) => char.charCodeAt(0));
  let ascending = true;
  let descending = true;

  for (let index = 1; index < codes.length; index += 1) {
    if (codes[index] !== codes[index - 1] + 1) {
      ascending = false;
    }

    if (codes[index] !== codes[index - 1] - 1) {
      descending = false;
    }
  }

  return ascending || descending;
}

function containsIdentity(
  password: string,
  username: string | undefined,
  email: string | undefined
): boolean {
  const compactPassword = compact(password);
  const identities = [username, emailLocalPart(email)];

  return identities.some((identity) => {
    const compactIdentity = compact(identity ?? "");

    if (compactIdentity.length < 3) {
      return false;
    }

    if (compactIdentity.length >= 5 && compactPassword.includes(compactIdentity)) {
      return true;
    }

    return (
      compactPassword.startsWith(compactIdentity) ||
      compactPassword.endsWith(compactIdentity)
    );
  });
}

function emailLocalPart(email: string | undefined): string {
  return email?.split("@")[0]?.trim() ?? "";
}

function compact(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9]/g, "");
}

function formatList(items: string[]): string {
  if (items.length === 1) {
    return items[0];
  }

  if (items.length === 2) {
    return `${items[0]} and ${items[1]}`;
  }

  return `${items.slice(0, -1).join(", ")}, and ${items[items.length - 1]}`;
}

function utf8ByteLength(value: string): number {
  let bytes = 0;

  for (const char of value) {
    const code = char.codePointAt(0) ?? 0;

    if (code <= 0x7f) {
      bytes += 1;
    } else if (code <= 0x7ff) {
      bytes += 2;
    } else if (code <= 0xffff) {
      bytes += 3;
    } else {
      bytes += 4;
    }
  }

  return bytes;
}
