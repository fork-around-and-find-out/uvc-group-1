import express from 'express';
import cors from 'cors';
import { ordersRouter } from './routes/orders.js';
import { statusChangesRouter } from './routes/statusChanges.js';
import { organizationsRouter } from './routes/organizations.js';
import { tasksRouter } from './routes/tasks.js';
import { delaysRouter } from './routes/delays.js';
import { staffRouter } from './routes/staff.js';
import { purchaseOrdersRouter } from './routes/purchaseOrders.js';
import { stockRouter } from './routes/stock.js';
import { errorHandler } from './middleware/errorHandling.js';
import { requestLogger } from './middleware/requestLogger.js';
import { config } from './config.js';

const app = express();

app.use(express.json());
app.use(cors());
app.use(requestLogger);

app.get('/health', (_req, res) => {
  res.json({ status: 'ok', service: 'control-tower-service', environment: config.nodeEnv });
});

app.use('/orders', ordersRouter);
app.use('/status-changes', statusChangesRouter);
app.use('/organizations', organizationsRouter);
app.use('/tasks', tasksRouter);
app.use('/delays', delaysRouter);
app.use('/staff', staffRouter);
app.use('/purchase-orders', purchaseOrdersRouter);
app.use('/stock', stockRouter);

app.use(errorHandler);

app.listen(config.port, () => {
  console.log(`Server running at http://localhost:${config.port}`);
  console.log(`Environment: ${config.nodeEnv}`);
});
