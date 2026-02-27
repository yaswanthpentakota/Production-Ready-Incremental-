import express from 'express';
import * as dotenv from 'dotenv';
import healthRoutes from './routes/health';
import exportRoutes from './routes/exportRoutes';
import { logger } from './models/db';
import { seed } from './seeds/seed';

dotenv.config();

const app = express();
const port = process.env.PORT || 8080;

app.use(express.json());

// Logger middleware
app.use((req, res, next) => {
    const start = Date.now();
    res.on('finish', () => {
        const duration = Date.now() - start;
        logger.info(
            {
                method: req.method,
                url: req.url,
                status: res.statusCode,
                duration: `${duration}ms`,
                consumerId: req.headers['x-consumer-id'],
            },
            'Request completed',
        );
    });
    next();
});

// Routes
app.use('/', healthRoutes);
app.use('/exports', exportRoutes);

// Error handling middleware
app.use((err: any, req: express.Request, res: express.Response, next: express.NextFunction) => {
    logger.error(err, 'Unhandled error');
    res.status(500).json({ error: 'Internal Server Error' });
});

if (process.env.NODE_ENV !== 'test') {
    app.listen(port, async () => {
        logger.info(`Server running on port ${port}`);

        // Automatic seeding on startup (Requirement 3)
        try {
            logger.info('Starting automatic seeding check...');
            await seed();
            logger.info('Seeding check/process completed.');
        } catch (error) {
            logger.error(error, 'Seeding failed during startup');
        }
    });
}

export default app;
