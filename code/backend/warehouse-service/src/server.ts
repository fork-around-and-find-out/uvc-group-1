import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import { errorHandler, notFoundHandler } from './middleware/errorHandling.js';
import { ordersRouter } from './routes/orders.js';
import { purchaseOrdersRouter } from './routes/purchaseOrders.js';
import { statusesRouter } from './routes/statuses.js';
import { stockRouter } from './routes/stock.js';

dotenv.config();

const PORT = process.env.PORT || 4003;
const NODE_ENV = process.env.NODE_ENV || 'development';

const app = express();

app.use(express.json());
app.use(cors());

app.get('/health', (_req, res) => {
  res.json({ status: 'ok', service: 'warehouse-service', environment: NODE_ENV });
});

app.use('/orders', ordersRouter);
app.use('/purchase-orders', purchaseOrdersRouter);
app.use('/statuses', statusesRouter);
app.use('/stock', stockRouter);

// Unknown routes get a 404, then every error ends in the central error handler
app.use(notFoundHandler);
app.use(errorHandler);

app.listen(PORT, () => {
  console.log(`Warehouse service running at http://localhost:${PORT}`);
  console.log(`Environment: ${NODE_ENV}`);
});