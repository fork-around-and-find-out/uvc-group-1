import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import { errorHandler, notFoundHandler } from './middleware/errorHandling.js';

dotenv.config();

const PORT = process.env.PORT || 4003;
const NODE_ENV = process.env.NODE_ENV || 'development';

const app = express();

app.use(express.json());
app.use(cors());

app.get('/health', (_req, res) => {
  res.json({ status: 'ok', service: 'warehouse-service', environment: NODE_ENV });
});

app.use(notFoundHandler);
app.use(errorHandler);

app.listen(PORT, () => {
  console.log(`Warehouse service running at http://localhost:${PORT}`);
  console.log(`Environment: ${NODE_ENV}`);
});
