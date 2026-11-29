import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

import { initializeDatabase } from './database/db.js';
import { seedDatabase } from './database/seed.js';
import { attachUser } from './middleware/auth.js';
import { fail } from './utils/response.js';

import authRoutes from './routes/authRoutes.js';
import mandiRoutes from './routes/mandiRoutes.js';
import groupRoutes from './routes/groupRoutes.js';
import biddingRoutes from './routes/biddingRoutes.js';
import orderRoutes from './routes/orderRoutes.js';
import reminderRoutes from './routes/reminderRoutes.js';
import impactRoutes from './routes/impactRoutes.js';
import warehouseRoutes from './routes/warehouseRoutes.js';
import dashboardRoutes from './routes/dashboardRoutes.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Initialize SQLite schema, migrations, and idempotent seed data automatically on startup
initializeDatabase();
const seedResult = seedDatabase();
console.log(`[MandiLens DB] ${seedResult.message}`);

const app = express();
const clientOrigin = process.env.CLIENT_ORIGIN || 'http://localhost:5173';
const allowedOrigins = new Set([clientOrigin, 'http://localhost:5173', 'http://127.0.0.1:5173']);

app.use(
  cors({
    origin(origin, callback) {
      if (!origin || allowedOrigins.has(origin) || process.env.VERCEL) {
        return callback(null, true);
      }
      return callback(null, false);
    },
    credentials: true,
  })
);
app.use(express.json({ limit: '1mb' }));
app.use(cookieParser());
app.use(attachUser);

// API Routes
app.use('/api/auth', authRoutes);
app.use('/api', mandiRoutes);
app.use('/api/groups', groupRoutes);
app.use('/api', biddingRoutes);
app.use('/api/orders', orderRoutes);
app.use('/api/reminders', reminderRoutes);
app.use('/api/impact-metrics', impactRoutes);
app.use('/api', warehouseRoutes);
app.use('/api', dashboardRoutes);

// Serve production frontend build if running as standalone Node server
if (!process.env.VERCEL) {
  const clientDist = path.resolve(__dirname, '../client/dist');
  if (fs.existsSync(clientDist)) {
    app.use(express.static(clientDist));
    app.get('*', (req, res, next) => {
      if (req.path.startsWith('/api')) return next();
      res.sendFile(path.join(clientDist, 'index.html'));
    });
  }
}

// 404 for unknown API routes
app.use('/api/*', (_req, res) => {
  return fail(res, 'API endpoint not found.', 404);
});

// Safe global error handler (never expose internal DB errors)
app.use((err, _req, res, _next) => {
  console.error('[MandiLens API Error]', err);
  return fail(res, 'Something went wrong while processing your request.', 500);
});

export default app;
