import { describe, expect, it } from "vitest";
import { getPasswordPolicyError } from "@saptakoshi/shared";

const identity = {
  username: "ram",
  email: "ram.sharma@saptakoshi.com",
};

describe("getPasswordPolicyError", () => {
  it("accepts a password that meets the policy", () => {
    expect(getPasswordPolicyError("Winter#Lake92", identity)).toBeNull();
  });

  it("rejects an empty password", () => {
    expect(getPasswordPolicyError("   ", { label: "Temporary password" })).toBe(
      "Temporary password is required"
    );
  });

  it("rejects a short password", () => {
    expect(getPasswordPolicyError("Ab1!xyz")).toBe(
      "Password must be at least 8 characters"
    );
  });

  it("rejects a password longer than 72 characters", () => {
    const password = `Kp9#${"mzxq".repeat(18)}`;

    expect(password.length).toBeGreaterThan(72);
    expect(getPasswordPolicyError(password)).toBe(
      "Password must be 72 characters or fewer"
    );
  });

  it("rejects a password that is longer than bcrypt can store", () => {
    const password = `${"😀".repeat(20)}Aa1!`;

    expect(password.length).toBeLessThanOrEqual(72);
    expect(getPasswordPolicyError(password)).toBe(
      "Password must be 72 characters or fewer"
    );
  });

  it("rejects a password that is missing a character class", () => {
    expect(getPasswordPolicyError("password")).toBe(
      "Password must include an uppercase letter, a number, and a symbol"
    );
  });

  it("rejects common and predictable passwords", () => {
    expect(getPasswordPolicyError("Password1!")).toBe(
      "Password is too easy to guess. Choose a password that is harder to predict."
    );
    expect(getPasswordPolicyError("Admin#99")).toBe(
      "Password is too easy to guess. Choose a password that is harder to predict."
    );
    expect(getPasswordPolicyError("Abcdef1!")).toBe(
      "Password is too easy to guess. Choose a password that is harder to predict."
    );
    expect(getPasswordPolicyError("Saptakoshi#2026")).toBe(
      "Password is too easy to guess. Choose a password that is harder to predict."
    );
  });

  it("rejects a password that contains the username or email", () => {
    expect(getPasswordPolicyError("Ram#2026a", identity)).toBe(
      "Password must not contain the username or email"
    );
    expect(getPasswordPolicyError("Ramsharma#9", identity)).toBe(
      "Password must not contain the username or email"
    );
  });

  it("allows a short username to appear inside an unrelated word", () => {
    expect(getPasswordPolicyError("Framework#9", identity)).toBeNull();
  });
});
