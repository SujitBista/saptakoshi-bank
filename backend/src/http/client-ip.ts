import { isIP } from "node:net";
import type { Request } from "express";

export function normalizeIpAddress(value: string | null | undefined): string | null {
  if (!value) {
    return null;
  }

  let ip = value.trim();

  if (!ip || ip.toLowerCase() === "unknown") {
    return null;
  }

  if (ip.startsWith("[")) {
    const end = ip.indexOf("]");
    if (end !== -1) {
      ip = ip.slice(1, end);
    }
  }

  const zoneIndex = ip.indexOf("%");
  if (zoneIndex !== -1) {
    ip = ip.slice(0, zoneIndex);
  }

  const v4WithPort = ip.match(/^(\d{1,3}(?:\.\d{1,3}){3}):\d+$/);
  if (v4WithPort) {
    ip = v4WithPort[1];
  }

  if (ip.toLowerCase().startsWith("::ffff:")) {
    const mapped = ip.slice("::ffff:".length);
    if (isIP(mapped) === 4) {
      ip = mapped;
    }
  }

  if (isIP(ip) === 0) {
    return null;
  }

  return ip;
}

export function isLoopbackIp(ip: string): boolean {
  return ip === "::1" || ip.startsWith("127.");
}

function headerText(req: Request, name: string): string | undefined {
  const value = req.headers[name];

  if (Array.isArray(value)) {
    return value.join(",");
  }

  return value;
}

function firstValidIp(value: string | undefined): string | null {
  if (!value) {
    return null;
  }

  for (const part of value.split(",")) {
    const ip = normalizeIpAddress(part);
    if (ip) {
      return ip;
    }
  }

  return null;
}

export function clientIpAddress(req: Request): string | null {
  const socketIp = normalizeIpAddress(req.socket?.remoteAddress);

  // The API is reached through the local Next.js rewrite, so the socket
  // address is the proxy. The browser address is on the forwarded headers.
  if (socketIp && !isLoopbackIp(socketIp)) {
    return socketIp;
  }

  return (
    firstValidIp(headerText(req, "x-real-ip")) ??
    firstValidIp(headerText(req, "x-forwarded-for")) ??
    socketIp
  );
}
