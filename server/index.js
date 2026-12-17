import express from 'express';
import { createServer } from 'http';
import { Server } from 'socket.io';
import cors from 'cors';
import { registerRetroNamespace } from './namespaces/retro.js';
import { registerPlanNamespace } from './namespaces/plan.js';
import { registerDailyNamespace } from './namespaces/daily.js';

const app = express();
const httpServer = createServer(app);

const corsOrigin = process.env.CORS_ORIGIN || process.env.FRONTEND_URL || 'http://localhost:3000';
const allowedOrigins = corsOrigin.split(',').map(o => o.trim());

console.log('🌐 CORS Origins:', allowedOrigins);
console.log('🔧 NODE_ENV:', process.env.NODE_ENV || 'development');

const io = new Server(httpServer, {
  cors: { origin: allowedOrigins, methods: ['GET', 'POST'], credentials: true },
  // tope por mensaje (lo más grande que entra es una imagen de card en base64; ver server/security.js)
  maxHttpBufferSize: 1.1e6,
});

app.disable('x-powered-by');
app.use(cors({ origin: allowedOrigins, credentials: true }));

// Health check
app.get('/health', (req, res) => {
  console.log(`[health] ping desde ${req.headers['x-forwarded-for'] || req.ip}`);
  res.json({ status: 'ok', apps: ['retro', 'plan', 'daily'] });
});

// Register all mini-app namespaces
registerRetroNamespace(io);
registerPlanNamespace(io);
registerDailyNamespace(io);

const PORT = process.env.PORT || 3001;
httpServer.listen(PORT, () => {
  console.log(`🚀 1Scrum server running on http://localhost:${PORT}`);
  console.log(`   Namespaces: /retro  /plan  /daily`);
});
