import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import { errorHandler, notFoundHandler } from './middleware/errorHandling.js';

dotenv.config();

const PORT = process.env.PORT || 4008;
const NODE_ENV = process.env.NODE_ENV || 'development';

const app = express();

app.use(express.json());
app.use(cors());

app.get('/health', (_req, res) => {
  res.json({ status: 'ok', service: 'webshop-service', environment: NODE_ENV });
});

// Anything no route answered gets the JSON 404 error, not Express's HTML page
app.use(notFoundHandler);
app.use(errorHandler);

app.listen(PORT, () => {
  console.log(`Webshop service running at http://localhost:${PORT}`);
  console.log(`Environment: ${NODE_ENV}`);
});
