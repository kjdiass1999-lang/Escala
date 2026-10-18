import { createHash, randomBytes, randomInt, randomUUID, timingSafeEqual } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';

export const DISPLAY_COOKIE = 'ctv_tela';

const sha256 = (value) => createHash('sha256').update(value).digest();

// Comparação em tempo constante (os hashes têm sempre o mesmo tamanho).
export function safeEqual(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string') return false;
  return timingSafeEqual(sha256(a), sha256(b));
}

export function bearerToken(request) {
  const header = request.headers.authorization;
  if (typeof header !== 'string') return null;
  const match = /^Bearer\s+(.+)$/i.exec(header.trim());
  return match ? match[1].trim() : null;
}

export function parseCookies(header) {
  const cookies = {};
  if (typeof header !== 'string') return cookies;
  for (const part of header.split(';')) {
    const index = part.indexOf('=');
    if (index < 1) continue;
    const name = part.slice(0, index).trim();
    const value = part.slice(index + 1).trim();
    try {
      cookies[name] = decodeURIComponent(value);
    } catch {
      cookies[name] = value;
    }
  }
  return cookies;
}

export function displayCookieHeader(token, { secure }) {
  const parts = [`${DISPLAY_COOKIE}=${token}`, 'Path=/', 'HttpOnly', 'SameSite=Strict', 'Max-Age=31536000'];
  if (secure) parts.push('Secure');
  return parts.join('; ');
}

// Telas (TVs) pareadas. Guarda só o hash de cada token, em disco, para sobreviver a reinícios.
export function createDisplayRegistry({ file }) {
  let hashes = new Set();
  try {
    if (existsSync(file)) hashes = new Set(JSON.parse(readFileSync(file, 'utf8')).tokens ?? []);
  } catch {
    hashes = new Set();
  }

  function save() {
    mkdirSync(dirname(file), { recursive: true });
    const temp = `${file}.tmp`;
    writeFileSync(temp, JSON.stringify({ tokens: [...hashes] }, null, 2));
    renameSync(temp, file);
  }

  return {
    issue() {
      const token = randomBytes(32).toString('base64url');
      hashes.add(sha256(token).toString('hex'));
      save();
      return token;
    },
    verify(token) {
      if (typeof token !== 'string' || token.length < 20) return false;
      return hashes.has(sha256(token).toString('hex'));
    },
    revokeAll() {
      const count = hashes.size;
      hashes = new Set();
      save();
      return count;
    },
    get count() {
      return hashes.size;
    },
  };
}

// Pareamento: a TV pede um código de 6 dígitos, o celular (já autenticado) aprova o código
// e a TV recebe um cookie próprio. O id do pareamento é aleatório e só a TV o conhece.
export function createPairingStore({ ttlMs = 5 * 60_000, maxPending = 20, clock = Date.now } = {}) {
  const byId = new Map();

  function prune() {
    const now = clock();
    for (const [id, item] of byId) if (item.expiresAt <= now) byId.delete(id);
  }

  function newCode() {
    const used = new Set([...byId.values()].map((item) => item.code));
    for (;;) {
      const code = String(randomInt(0, 1_000_000)).padStart(6, '0');
      if (!used.has(code)) return code;
    }
  }

  return {
    start() {
      prune();
      if (byId.size >= maxPending) {
        // Descarta o pedido mais antigo em vez de recusar a TV.
        const oldest = [...byId.values()].sort((a, b) => a.expiresAt - b.expiresAt)[0];
        byId.delete(oldest.id);
      }
      const item = { id: randomUUID(), code: newCode(), approved: false, expiresAt: clock() + ttlMs };
      byId.set(item.id, item);
      return { pairingId: item.id, code: item.code, expiresInSeconds: Math.round(ttlMs / 1000) };
    },
    approve(code) {
      prune();
      const normalized = String(code ?? '').replace(/\D/g, '');
      for (const item of byId.values()) {
        if (!item.approved && item.code === normalized) {
          item.approved = true;
          return true;
        }
      }
      return false;
    },
    // Devolve 'pending', 'approved' (e consome o pedido) ou 'expired'.
    consume(pairingId) {
      prune();
      const item = byId.get(pairingId);
      if (!item) return 'expired';
      if (!item.approved) return 'pending';
      byId.delete(pairingId);
      return 'approved';
    },
  };
}
