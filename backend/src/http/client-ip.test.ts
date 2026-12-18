import type { Request } from "express";
import { describe, expect, it } from "vitest";
import { clientIpAddress, normalizeIpAddress } from "./client-ip";

function request(options: {
  remoteAddress?: string;
  headers?: Record<string, string | string[]>;
}): Request {
  return {
    headers: options.headers ?? {},
    socket: { remoteAddress: options.remoteAddress },
  } as Request;
}

describe("normalizeIpAddress", () => {
  it("accepts IPv4 and IPv6 addresses", () => {
    expect(normalizeIpAddress(" 203.0.113.10 ")).toBe("203.0.113.10");
    expect(normalizeIpAddress("2001:db8::1")).toBe("2001:db8::1");
  });

  it("unwraps mapped and bracketed addresses", () => {
    expect(normalizeIpAddress("::ffff:203.0.113.10")).toBe("203.0.113.10");
    expect(normalizeIpAddress("[2001:db8::1]:443")).toBe("2001:db8::1");
    expect(normalizeIpAddress("203.0.113.10:54432")).toBe("203.0.113.10");
  });

  it("rejects values that are not IP addresses", () => {
    expect(normalizeIpAddress("")).toBeNull();
    expect(normalizeIpAddress("unknown")).toBeNull();
    expect(normalizeIpAddress("not-an-ip")).toBeNull();
    expect(normalizeIpAddress("203.0.113.10; DROP TABLE users")).toBeNull();
  });
});

describe("clientIpAddress", () => {
  it("uses the socket address for a direct connection", () => {
    expect(
      clientIpAddress(
        request({
          remoteAddress: "203.0.113.10",
          headers: { "x-forwarded-for": "198.51.100.8" },
        })
      )
    ).toBe("203.0.113.10");
  });

  it("uses the forwarded address when the request comes from the local proxy", () => {
    expect(
      clientIpAddress(
        request({
          remoteAddress: "127.0.0.1",
          headers: { "x-forwarded-for": "203.0.113.10, 10.0.0.4" },
        })
      )
    ).toBe("203.0.113.10");
  });

  it("prefers x-real-ip from the reverse proxy", () => {
    expect(
      clientIpAddress(
        request({
          remoteAddress: "::1",
          headers: {
            "x-real-ip": "203.0.113.10",
            "x-forwarded-for": "198.51.100.8",
          },
        })
      )
    ).toBe("203.0.113.10");
  });

  it("falls back to the loopback socket when no forwarded address is valid", () => {
    expect(
      clientIpAddress(
        request({
          remoteAddress: "127.0.0.1",
          headers: { "x-forwarded-for": "not-an-ip" },
        })
      )
    ).toBe("127.0.0.1");
  });
});
