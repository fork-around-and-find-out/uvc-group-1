import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import { errorHandler, notFoundHandler } from './middleware/errorHandling.js';
import { requestLogger } from './middleware/requestLogger.js';
import { ordersRouter } from './routes/orders.js';
import { statusesRouter } from './routes/statuses.js';
import { stockRouter } from './routes/stock.js';

dotenv.config();

const PORT = process.env.PORT || 4002;
const NODE_ENV = process.env.NODE_ENV || 'development';

const app = express();

app.use(express.json());
app.use(cors());
app.use(requestLogger);

app.get('/health', (_req, res) => {
  res.json({ status: 'ok', service: 'hong-kong-service', environment: NODE_ENV });
});

app.use('/orders', ordersRouter);
app.use('/statuses', statusesRouter);
app.use('/stock', stockRouter);

// Unknown routes get a 404, then every error ends in the central error handler
app.use(notFoundHandler);
app.use(errorHandler);

app.listen(PORT, () => {
  console.log(`Hong Kong service running at http://localhost:${PORT}`);
  console.log(`Environment: ${NODE_ENV}`);
});
