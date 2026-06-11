import express from 'express';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import { errorHandler } from './middleware/errorHandler.js';
import authRoutes from './modules/auth/routes.js';
import employeeRoutes from './modules/employees/routes.js';
import assetRoutes from './modules/assets/routes.js';
import ticketRoutes from './modules/tickets/routes.js';
import toolRoutes from './modules/tools/routes.js';
import m365Routes from './modules/m365/routes.js';
import lifecycleRoutes from './modules/lifecycle/routes.js';
import dashboardRoutes from './modules/dashboard/routes.js';
import auditRoutes from './modules/audit/routes.js';
import publicRoutes from './modules/public/routes.js';
import meRoutes from './modules/me/routes.js';
import equipmentRequestRoutes from './modules/equipment-requests/routes.js';
import accessControlRoutes from './modules/access-control/routes.js';
import { auditTrail } from './middleware/auditTrail.js';

const app = express();

// Public routes need wider CORS (scanned from any device)
app.use('/api/public', cors({ origin: '*' }), publicRoutes);

app.use(cors({ origin: process.env.CLIENT_URL, credentials: true }));
app.use(express.json());
app.use(cookieParser());

// Audit every successful create/update/delete across all modules
app.use(auditTrail);

app.use('/api/auth', authRoutes);
app.use('/api/employees', employeeRoutes);
app.use('/api/assets', assetRoutes);
app.use('/api/tickets', ticketRoutes);
app.use('/api/tools', toolRoutes);
app.use('/api/m365', m365Routes);
app.use('/api/lifecycle', lifecycleRoutes);
app.use('/api/dashboard', dashboardRoutes);
app.use('/api/audit', auditRoutes);
app.use('/api/me', meRoutes);
app.use('/api/equipment-requests', equipmentRequestRoutes);
app.use('/api/access-control', accessControlRoutes);

app.use(errorHandler);

export default app;
