import { User } from '../models/User';
import { AuditLogService } from '../services/AuditLogService';
import { AuditAction, AuditSeverity } from '../interfaces/IAuditLog';

// Claves que estuvieron publicadas en el repositorio: no se aceptan.
const PUBLISHED = ['Factory@SecureP@ss2024!', 'SecurePass2024!', 'Admin12345!', 'Password123!'];

export function isStrongPassword(password: string): boolean {
  return (
    password.length >= 12 &&
    /[A-Z]/.test(password) &&
    /[a-z]/.test(password) &&
    /\d/.test(password) &&
    /[^A-Za-z0-9]/.test(password) &&
    !PUBLISHED.includes(password)
  );
}

/** Crea el primer administrador con ADMIN_EMAIL y ADMIN_PASSWORD. No hay valores por defecto. */
export async function initAdminUser(): Promise<void> {
  try {
    const { ADMIN_EMAIL: email, ADMIN_PASSWORD: password, ADMIN_USERNAME, ADMIN_NAME } = process.env;

    const factory = await User.findOne({ 'auth.email': 'factory@securepass.local' }).select('+auth.password');
    if (factory && (await factory.comparePassword(PUBLISHED[0]))) {
      console.error('✗ PELIGRO: existe factory@securepass.local con la clave publicada. Cámbiala o borra el usuario.');
    }
    if (await User.exists({ role: 'admin' })) return;

    if (!email || !password) {
      console.warn('No hay administrador. Define ADMIN_EMAIL y ADMIN_PASSWORD y reinicia.');
      return;
    }
    if (!isStrongPassword(password)) {
      console.error('✗ ADMIN_PASSWORD no sirve: usa 12 caracteres o más con mayúscula, minúscula, número y símbolo.');
      return;
    }

    const admin = await User.create({
      auth: { email, username: ADMIN_USERNAME || undefined, password },
      name: ADMIN_NAME || 'Administrador',
      role: 'admin',
      lastAccess: new Date(),
    });
    console.log('✓ Administrador creado:', email);
    await AuditLogService.log({
      action: AuditAction.USER_CREATE,
      severity: AuditSeverity.WARNING,
      resource: 'User',
      resourceId: String(admin._id),
      details: { origen: 'arranque' },
      success: true,
    } as Parameters<typeof AuditLogService.log>[0]).catch(() => undefined);
  } catch (error) {
    console.error('✗ No se pudo crear el administrador:', (error as Error).message);
  }
}
