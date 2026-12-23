const PLACEHOLDER = /your-|change_this|jwtsecret|^secret$/i;

/** Clave que firma las sesiones. Nunca hay valor de respaldo: sin clave propia, la API no arranca. */
export function jwtSecret(): string {
  const secret = process.env.JWT_SECRET || '';
  if (!secret) throw new Error('Falta JWT_SECRET');
  if (process.env.NODE_ENV === 'production' && (secret.length < 32 || PLACEHOLDER.test(secret))) {
    throw new Error('JWT_SECRET es débil o de ejemplo. Genera una con: openssl rand -hex 64');
  }
  return secret;
}
