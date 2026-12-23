import mongoose, { Connection } from 'mongoose';
import crypto from 'crypto';
import { SetupConfig } from '../models/SetupConfig';
import { SetupStatus, IDatabaseConfig, ISetupInput } from '../interfaces/ISetupConfig';
import { ApiConfig } from '../models/ApiConfig';
import { ApiProvider } from '../interfaces/IApiConfig';
import { User } from '../models/User';

class SetupService {
  /**
   * Obtiene el estado actual del setup
   */
  async getStatus() {
    try {
      const config = await SetupConfig.getOrCreate();
      return {
        status: config.status,
        databaseConfigured: config.databaseConfigured,
        apisConfigured: config.apisConfigured,
        adminCreated: config.adminCreated,
        temporaryAdminActive: config.temporaryAdminActive,
        installedAt: config.installedAt,
        completedAt: config.completedAt,
      };
    } catch (error) {
      // Si no hay conexión a la base de datos, retornamos estado pendiente
      return {
        status: SetupStatus.PENDING,
        databaseConfigured: false,
        apisConfigured: false,
        adminCreated: false,
        temporaryAdminActive: false,
        installedAt: null,
        completedAt: null,
        needsSetup: true,
      };
    }
  }

  /**
   * Prueba la conexión a la base de datos
   */
  async testDatabaseConnection(dbConfig: IDatabaseConfig): Promise<{ success: boolean; message: string }> {
    let testConnection: Connection | null = null;

    try {
      const uri = this.buildMongoURI(dbConfig);

      // Crear conexión temporal para probar
      testConnection = mongoose.createConnection(uri, {
        serverSelectionTimeoutMS: 5000,
        socketTimeoutMS: 10000,
      });

      await testConnection.asPromise();
      await testConnection.close();

      return {
        success: true,
        message: 'Conexión exitosa a la base de datos',
      };
    } catch (error: any) {
      if (testConnection) {
        await testConnection.close().catch(() => {});
      }

      let message = 'Error al conectar con la base de datos';

      if (error.message.includes('ECONNREFUSED')) {
        message = 'No se pudo conectar al servidor de MongoDB. Verifica que esté ejecutándose.';
      } else if (error.message.includes('Authentication failed')) {
        message = 'Credenciales incorrectas. Verifica el usuario y contraseña.';
      } else if (error.message.includes('ETIMEDOUT')) {
        message = 'Tiempo de espera agotado. Verifica la dirección del servidor.';
      }

      return {
        success: false,
        message,
      };
    }
  }

  /**
   * Construye la URI de MongoDB
   */
  private buildMongoURI(dbConfig: IDatabaseConfig): string {
    const { host, port, database, username, password } = dbConfig;

    if (username && password) {
      return `mongodb://${encodeURIComponent(username)}:${encodeURIComponent(password)}@${host}:${port}/${database}?authSource=admin`;
    }
    return `mongodb://${host}:${port}/${database}`;
  }

  /**
   * Completa la configuración inicial
   */
  async completeSetup(input: ISetupInput): Promise<{ success: boolean; message: string; temporaryCredentials?: { email: string; password: string } }> {
    try {
      // Probar conexión a la base de datos
      const dbTest = await this.testDatabaseConnection(input.database);
      if (!dbTest.success) {
        return {
          success: false,
          message: dbTest.message,
        };
      }

      // Obtener o crear configuración
      const config = await SetupConfig.getOrCreate();

      // Guardar configuración de base de datos
      config.databaseConfig = input.database;
      config.databaseConfigured = true;

      // Configurar APIs si se proporcionaron
      if (input.apis && input.apis.length > 0) {
        for (const apiInput of input.apis) {
          const apiConfig = await ApiConfig.findOne({ provider: apiInput.provider as ApiProvider });
          if (apiConfig) {
            apiConfig.isEnabled = apiInput.isEnabled;
            for (const field of apiInput.fields) {
              const existingField = apiConfig.fields.find((f) => f.key === field.key);
              if (existingField) {
                existingField.value = field.value;
              }
            }
            await apiConfig.save();
          }
        }
        config.apisConfigured = true;
      }

      // Crear usuario administrador temporal
      const tempPassword = crypto.randomBytes(18).toString('base64url');
      const tempEmail = 'admin@securepass.local';

      // Verificar si ya existe un admin
      const existingAdmin = await User.findOne({ role: 'admin' });
      if (!existingAdmin) {
        const tempAdmin = new User({
          auth: {
            email: tempEmail,
            password: tempPassword,
            twoFactorEnabled: false,
          },
          name: 'Administrador Temporal',
          role: 'admin',
          registerDate: new Date(),
          updateDate: new Date(),
          lastAccess: new Date(),
        });

        await tempAdmin.save();
      }

      config.status = SetupStatus.COMPLETED;
      config.temporaryAdminActive = !existingAdmin;
      config.adminCreated = !!existingAdmin;
      config.installedAt = new Date();

      await config.save();

      return {
        success: true,
        message: 'Configuración inicial completada exitosamente',
        ...(!existingAdmin && { temporaryCredentials: { email: tempEmail, password: tempPassword } }),
      };
    } catch (error: any) {
      return {
        success: false,
        message: `Error al completar la configuración: ${error.message}`,
      };
    }
  }

  /**
   * Crea el usuario administrador definitivo
   */
  async createPermanentAdmin(adminData: {
    email: string;
    password: string;
    name: string;
    username?: string;
  }): Promise<{ success: boolean; message: string }> {
    try {
      const config = await SetupConfig.getOrCreate();

      // Verificar que el setup esté completado
      if (config.status !== SetupStatus.COMPLETED) {
        return {
          success: false,
          message: 'Debe completar la configuración inicial primero',
        };
      }

      // Verificar que el admin temporal esté activo
      if (!config.temporaryAdminActive) {
        return {
          success: false,
          message: 'El administrador ya fue creado',
        };
      }

      // Eliminar el admin temporal
      await User.deleteOne({ 'auth.email': 'admin@securepass.local' });

      // Crear el nuevo administrador
      const newAdmin = new User({
        auth: {
          email: adminData.email,
          username: adminData.username || undefined,
          password: adminData.password,
          twoFactorEnabled: false,
        },
        name: adminData.name,
        role: 'admin',
        registerDate: new Date(),
        updateDate: new Date(),
        lastAccess: new Date(),
      });

      await newAdmin.save();

      // Actualizar configuración
      config.adminCreated = true;
      config.temporaryAdminActive = false;
      config.completedAt = new Date();

      await config.save();

      return {
        success: true,
        message: 'Administrador creado exitosamente',
      };
    } catch (error: any) {
      if (error.code === 11000) {
        return {
          success: false,
          message: 'El email o nombre de usuario ya está en uso',
        };
      }
      return {
        success: false,
        message: `Error al crear el administrador: ${error.message}`,
      };
    }
  }

  /**
   * Obtiene los proveedores de API disponibles para configurar
   */
  async getAvailableApis() {
    try {
      const apis = await ApiConfig.find();
      return apis.map((api) => ({
        provider: api.provider,
        displayName: api.displayName,
        description: api.description,
        isEnabled: api.isEnabled,
        isConfigured: api.isConfigured,
        fields: api.fields.map((field) => ({
          key: field.key,
          label: field.label,
          description: field.description,
          required: field.required,
          isSecret: field.isSecret,
          hasValue: !!field.value,
        })),
      }));
    } catch {
      return [];
    }
  }

  /**
   * Verifica si necesita mostrar el wizard de setup
   */
  async needsSetupWizard(): Promise<boolean> {
    try {
      if (await User.exists({ role: 'admin' })) return false;
      const config = await SetupConfig.findOne();
      if (!config) return true;
      return config.status === SetupStatus.PENDING;
    } catch {
      return true;
    }
  }

  /**
   * Verifica si el usuario temporal está activo
   */
  async isTemporaryAdminActive(): Promise<boolean> {
    try {
      const config = await SetupConfig.findOne();
      return config?.temporaryAdminActive || false;
    } catch {
      return false;
    }
  }
}

export const setupService = new SetupService();
export default setupService;
