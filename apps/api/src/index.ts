import 'dotenv/config';
import express from 'express';
import mongoose from 'mongoose';
import http from 'http';
import visitRoutes from './routes/visitRoutes';
import userRoutes from './routes/userRoutes';
import authRoutes from './routes/authRoutes';
import subscriptionRoutes from './routes/subscriptionRoutes';
import analyticsRoutes from './routes/analyticsRoutes';
import paymentRoutes from './routes/paymentRoutes';
import auditRoutes from './routes/auditRoutes';
import accessListRoutes from './routes/accessListRoutes';
import recurringVisitRoutes from './routes/recurringVisitRoutes';
import parkingRoutes from './routes/parkingRoutes';
import notificationRoutes from './routes/notificationRoutes';
import twoFactorRoutes from './routes/twoFactorRoutes';
import deviceRoutes from './routes/deviceRoutes';
import qrLoginRoutes from './routes/qrLoginRoutes';
import magicLinkRoutes from './routes/magicLinkRoutes';
import apiConfigRoutes from './routes/apiConfigRoutes';
import setupRoutes from './routes/setupRoutes';
import { configureSecurity, configureSanitization } from './middlewares/securityMiddleware';
import { generalLimiter } from './middlewares/rateLimitMiddleware';
import { webSocketService } from './services/WebSocketService';
import { setupSwagger } from './config/swagger';
import { initSentry, setupSentryErrorHandler } from './config/sentry';
import { initAdminUser } from './utils/initAdminUser';
import { apiConfigService } from './services/ApiConfigService';

const app = express();

// Detrás de nginx: sin esto todos los clientes comparten el mismo límite de peticiones
app.set('trust proxy', 1);

// Inicializar Sentry para monitoreo de errores (debe ser lo primero)
initSentry(app);

// Aplicar configuración de seguridad (Helmet, CORS, Sanitización, etc.)
configureSecurity(app);

// Rate limiting general
app.use(generalLimiter);

// Stripe firma el cuerpo tal como llega: debe leerse sin convertir a JSON
app.use('/api/webhooks/stripe', express.raw({ type: 'application/json' }));

// Body parser
app.use(express.json({ limit: '10mb' }));

// Bloquear operadores de MongoDB en lo recibido
configureSanitization(app);

// Swagger Documentation
setupSwagger(app);

const MONGODB_URI = process.env.MONGODB_URI || '';
const PORT = process.env.PORT || 48721;

// Opciones de conexión para MongoDB (soporta tanto local como MongoDB Atlas)
const mongooseOptions = {
  retryWrites: true,
  w: 'majority' as const,
  serverSelectionTimeoutMS: 5000,
  socketTimeoutMS: 45000,
};

mongoose
  .connect(MONGODB_URI, mongooseOptions)
  .then(async () => {
    console.log('✓ Se ha realizado la conexión con MongoDB');
    const isAtlas = MONGODB_URI.includes('mongodb+srv://');
    console.log(`  Tipo de conexión: ${isAtlas ? 'MongoDB Atlas (Externa)' : 'MongoDB Local'}`);

    // Inicializar usuario administrador por defecto
    await initAdminUser();

    // Inicializar proveedores de API en la base de datos
    await apiConfigService.initializeProviders();
    console.log('✓ Proveedores de API inicializados');
  })
  .catch((err: Error) => {
    console.error('✗ Error al conectar a MongoDB:', err.message);
    console.error('  Verifica que MONGODB_URI esté correctamente configurado en el archivo .env');
    process.exit(1);
  });

// Van antes que las rutas de /api: algunas de aquellas exigen sesión a todo lo que les siga
// Nuevas rutas para autenticación avanzada
app.use('/api/2fa', twoFactorRoutes);
app.use('/api/devices', deviceRoutes);
app.use('/api/qr-login', qrLoginRoutes);
app.use('/api/magic-link', magicLinkRoutes);

// Rutas de configuración de APIs (solo admin)
app.use('/api/config/apis', apiConfigRoutes);

// Rutas de setup inicial (configuración de primera vez)
app.use('/api/setup', setupRoutes);

app.use(
  '/api',
  visitRoutes,
  userRoutes,
  authRoutes,
  subscriptionRoutes,
  analyticsRoutes,
  paymentRoutes,
  auditRoutes,
  accessListRoutes,
  recurringVisitRoutes,
  parkingRoutes,
  notificationRoutes
);

// Configurar error handler de Sentry (debe ser después de las rutas)
setupSentryErrorHandler(app);

// Health check endpoint para Docker y monitoreo
// ISO 27001 - A.12.1.3: Gestión de capacidad
app.get('/health', async (req, res) => {
  try {
    // Verificar conexión a MongoDB
    const mongoStatus = mongoose.connection.readyState === 1 ? 'connected' : 'disconnected';

    const healthData = {
      status: mongoStatus === 'connected' ? 'healthy' : 'degraded',
      timestamp: new Date().toISOString(),
      version: process.env.npm_package_version || '1.0.0',
      uptime: process.uptime(),
      services: {
        api: 'running',
        mongodb: mongoStatus,
      },
      environment: process.env.NODE_ENV || 'development',
    };

    const statusCode = mongoStatus === 'connected' ? 200 : 503;
    res.status(statusCode).json(healthData);
  } catch (error) {
    res.status(503).json({
      status: 'unhealthy',
      timestamp: new Date().toISOString(),
      error: 'Health check failed',
    });
  }
});

app.get('/', (req, res) => {
  res.send(
    `<!DOCTYPE html>
<html lang="es">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>SecurePass</title>
    <style>
        body {
            font-family: 'Arial', sans-serif;
            background-color: #f5f5f5;
            display: flex;
            justify-content: center;
            align-items: center;
            height: 100vh;
            margin: 0;
        }

        .securepass-container {
            border: 2px solid #3498db;
            border-radius: 10px;
            padding: 30px;
            text-align: center;
            background-color: white;
            box-shadow: 0 4px 8px rgba(0, 0, 0, 0.1);
            max-width: 300px;
            width: 100%;
        }

        .securepass-title {
            color: #2c3e50;
            font-size: 24px;
            font-weight: bold;
            margin-bottom: 20px;
        }

        .securepass-logo {
            color: #3498db;
            font-size: 36px;
            margin-bottom: 15px;
        }

        .securepass-description {
            color: #7f8c8d;
            font-size: 14px;
            margin-top: 15px;
        }
    </style>
</head>
<body>
    <div class="securepass-container">
        <div class="securepass-logo">🔐</div>
        <div class="securepass-title">SECURE PASS API</div>
        <div class="securepass-description">El servidor está funcionando correctamente</div>
    </div>
</body>
</html>`
  );
});

// Crear servidor HTTP
const server = http.createServer(app);

// Inicializar WebSocket
webSocketService.initialize(server);

// Iniciar servidor
server.listen(PORT, () => {
  console.log('Servidor corriendo en Puerto: ', PORT);
});
