import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import { ordersRouter } from './routes/orders.js';
import { statusChangesRouter } from './routes/statusChanges.js';
import { organizationsRouter } from './routes/organizations.js';
import { tasksRouter } from './routes/tasks.js';
import { delaysRouter } from './routes/delays.js';
import { staffRouter } from './routes/staff.js';
import { purchaseOrdersRouter } from './routes/purchaseOrders.js';
import { stockRouter } from './routes/stock.js';
import { stockTasksRouter } from './routes/stockTasks.js';
import { errorHandler } from './middleware/errorHandling.js';
import { requestLogger } from './middleware/requestLogger.js';

dotenv.config();

const PORT = process.env.PORT || 4000;
const NODE_ENV = process.env.NODE_ENV || 'development';

const app = express();

app.use(express.json());
app.use(cors());
app.use(requestLogger);

app.get('/health', (_req, res) => {
  res.json({ status: 'ok', service: 'control-tower-service', environment: NODE_ENV });
});

app.use('/orders', ordersRouter);
app.use('/status-changes', statusChangesRouter);
app.use('/organizations', organizationsRouter);
app.use('/tasks', tasksRouter);
app.use('/delays', delaysRouter);
app.use('/staff', staffRouter);
app.use('/purchase-orders', purchaseOrdersRouter);
app.use('/stock', stockRouter);
app.use('/stock-tasks', stockTasksRouter);

app.use(errorHandler);

app.listen(PORT, () => {
  console.log(`Server running at http://localhost:${PORT}`);
  console.log(`Environment: ${NODE_ENV}`);
});
