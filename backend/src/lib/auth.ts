import crypto from "node:crypto";
import type { FastifyReply, FastifyRequest } from "fastify";
import { prisma } from "./prisma.js";

const JWT_SECRET =
  process.env.JWT_SECRET || "water_dashboard_jwt_secret_change_me";
const TOKEN_TTL_SECONDS = 12 * 60 * 60; // 12 hours

export interface AuthPayload {
  sub: number;
  username: string;
  displayName: string;
  role: string;
  iat: number;
  exp: number;
}

declare module "fastify" {
  interface FastifyRequest {
    adminUser?: AuthPayload;
  }
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString("hex");
  const hash = crypto.scryptSync(password, salt, 64).toString("hex");
  return `${salt}:${hash}`;
}

export function verifyPassword(password: string, stored: string): boolean {
  const [salt, expectedHex] = stored.split(":");
  if (!salt || !expectedHex) return false;
  const actualBuf = crypto.scryptSync(password, salt, 64);
  const expectedBuf = Buffer.from(expectedHex, "hex");
  if (actualBuf.length !== expectedBuf.length) return false;
  return crypto.timingSafeEqual(actualBuf, expectedBuf);
}

function base64UrlEncode(input: string | Buffer): string {
  return Buffer.from(input)
    .toString("base64")
    .replace(/=/g, "")
    .replace(/\+/g, "-")
    .replace(/\//g, "_");
}

function base64UrlDecode(input: string): string {
  const pad = input.length % 4 === 0 ? "" : "=".repeat(4 - (input.length % 4));
  const b64 = input.replace(/-/g, "+").replace(/_/g, "/") + pad;
  return Buffer.from(b64, "base64").toString("utf8");
}

export function signToken(user: {
  id: number;
  username: string;
  displayName: string;
  role: string;
}): string {
  const now = Math.floor(Date.now() / 1000);
  const header = base64UrlEncode(JSON.stringify({ alg: "HS256", typ: "JWT" }));
  const payload: AuthPayload = {
    sub: user.id,
    username: user.username,
    displayName: user.displayName,
    role: user.role,
    iat: now,
    exp: now + TOKEN_TTL_SECONDS,
  };
  const payloadB64 = base64UrlEncode(JSON.stringify(payload));
  const sig = crypto
    .createHmac("sha256", JWT_SECRET)
    .update(`${header}.${payloadB64}`)
    .digest();
  return `${header}.${payloadB64}.${base64UrlEncode(sig)}`;
}

export function verifyToken(token: string): AuthPayload | null {
  const parts = token.split(".");
  if (parts.length !== 3) return null;
  const [header, payloadB64, sigB64] = parts;
  const expectedSig = base64UrlEncode(
    crypto
      .createHmac("sha256", JWT_SECRET)
      .update(`${header}.${payloadB64}`)
      .digest(),
  );

  const actualBuf = Buffer.from(sigB64);
  const expectedBuf = Buffer.from(expectedSig);
  if (
    actualBuf.length !== expectedBuf.length ||
    !crypto.timingSafeEqual(actualBuf, expectedBuf)
  ) {
    return null;
  }

  try {
    const payload = JSON.parse(base64UrlDecode(payloadB64)) as AuthPayload;
    const now = Math.floor(Date.now() / 1000);
    if (!payload.exp || payload.exp < now) return null;
    return payload;
  } catch {
    return null;
  }
}

export async function requireAdmin(
  req: FastifyRequest,
  reply: FastifyReply,
): Promise<void> {
  const authHeader = req.headers.authorization || "";
  const token = authHeader.startsWith("Bearer ") ? authHeader.slice(7).trim() : "";
  if (!token) {
    reply.status(401).send({ error: "Unauthorized", message: "กรุณาเข้าสู่ระบบผู้ดูแล" });
    return;
  }
  const payload = verifyToken(token);
  if (!payload) {
    reply.status(401).send({ error: "InvalidToken", message: "เซสชันหมดอายุ กรุณาเข้าสู่ระบบใหม่" });
    return;
  }
  req.adminUser = payload;
}

export async function ensureDefaultAdmin(): Promise<void> {
  try {
    const count = await prisma.user.count();
    if (count === 0) {
      const username = (process.env.ADMIN_USERNAME || "admin").trim();
      const password = (process.env.ADMIN_PASSWORD || "water2026!").trim();
      await prisma.user.create({
        data: {
          username,
          displayName: "ผู้ดูแลระบบหลัก",
          role: "ADMIN",
          passwordHash: hashPassword(password),
          isActive: true,
        },
      });
      console.log(`🔐 Seeded default admin account: username="${username}"`);
    }
  } catch (err) {
    console.warn("⚠️  Could not ensure default admin user (table may not exist yet):", err);
  }
}
