import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import { ordersRouter } from './routes/orders.js';
import { statusesRouter } from './routes/statuses.js';
import { purchaseOrderUpdatesRouter } from './routes/purchaseOrderUpdates.js';
import { purchaseOrderExceptionsRouter } from './routes/purchaseOrderExceptions.js';
import { notFoundHandler, errorHandler } from './middleware/errorHandling.js';
import { requestLogger } from './middleware/requestLogger.js';

dotenv.config();

const PORT = process.env.PORT || 4004;
const NODE_ENV = process.env.NODE_ENV || 'development';

const app = express();

app.use(express.json());
app.use(cors());
app.use(requestLogger);

app.get('/health', (_req, res) => {
  res.json({ status: 'ok', service: 'dhl-service', environment: NODE_ENV });
});

app.use('/orders', ordersRouter);
app.use('/statuses', statusesRouter);
app.use('/purchase-order-updates', purchaseOrderUpdatesRouter);
app.use('/purchase-order-exceptions', purchaseOrderExceptionsRouter);

// Unknown routes get a 404, then every error ends in the central error handler
app.use(notFoundHandler);
app.use(errorHandler);

app.listen(PORT, () => {
  console.log(`Server running at http://localhost:${PORT}`);
  console.log(`Environment: ${NODE_ENV}`);
});
