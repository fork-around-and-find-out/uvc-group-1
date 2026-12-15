// Load .env before the route modules are evaluated: the services read their settings at import time
import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import { errorHandler, notFoundHandler } from './middleware/errorHandling.js';
import { customersRouter } from './routes/customers.js';
import { imagesRouter } from './routes/images.js';
import { orderDefectsRouter } from './routes/orderDefects.js';
import { orderPartsRouter } from './routes/orderParts.js';
import { orderPartTextsRouter } from './routes/orderPartTexts.js';
import { orderReportsRouter } from './routes/orderReports.js';
import { ordersRouter } from './routes/orders.js';
import { orderStatusesRouter } from './routes/orderStatuses.js';
import { productsRouter } from './routes/products.js';
import { reportsRouter } from './routes/reports.js';
import { orderSyncService } from './services/OrderSyncService.js';

const PORT = process.env.PORT || 4008;
const NODE_ENV = process.env.NODE_ENV || 'development';

const app = express();

app.use(express.json());
app.use(cors());

app.get('/health', (_req, res) => {
  res.json({ status: 'ok', service: 'webshop-service', environment: NODE_ENV });
});

app.use('/customers', customersRouter);
app.use('/products', productsRouter);
app.use('/orders', ordersRouter);
app.use('/order-statuses', orderStatusesRouter);
app.use('/order-parts', orderPartsRouter);
app.use('/order-part-texts', orderPartTextsRouter);
// The files of the sample orders' images: /images/02lw00.jpg is public/images/02lw00.jpg. Anything else, such as
// /images/1, goes on to the router
app.use('/images', express.static('public/images', { redirect: false }));
app.use('/images', imagesRouter);
app.use('/order-defects', orderDefectsRouter);
app.use('/order-reports', orderReportsRouter);
app.use('/reports', reportsRouter);

// Anything no route answered gets the JSON 404 error, not Express's HTML page
app.use(notFoundHandler);
app.use(errorHandler);

app.listen(PORT, () => {
  console.log(`Webshop service running at http://localhost:${PORT}`);
  console.log(`Environment: ${NODE_ENV}`);
  orderSyncService.start();
});
