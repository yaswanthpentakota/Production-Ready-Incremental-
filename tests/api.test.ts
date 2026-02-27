import request from 'supertest';
import app from '../src/server';
import { Pool } from 'pg';
import * as dotenv from 'dotenv';

dotenv.config();

describe('API Endpoints', () => {
    it('GET /health should return 200', async () => {
        const res = await request(app).get('/health');
        expect(res.status).toBe(200);
        expect(res.body.status).toBe('ok');
    });

    it('GET /exports/watermark should return 400 if X-Consumer-ID is missing', async () => {
        const res = await request(app).get('/exports/watermark');
        expect(res.status).toBe(400);
    });

    it('POST /exports/full should return 202 if X-Consumer-ID is provided', async () => {
        const res = await request(app)
            .post('/exports/full')
            .set('X-Consumer-ID', 'test-consumer');
        expect(res.status).toBe(202);
        expect(res.body.status).toBe('started');
        expect(res.body.exportType).toBe('full');
    });

    it('POST /exports/incremental should return 202', async () => {
        const res = await request(app)
            .post('/exports/incremental')
            .set('X-Consumer-ID', 'test-consumer');
        expect(res.status).toBe(202);
    });

    it('POST /exports/delta should return 202', async () => {
        const res = await request(app)
            .post('/exports/delta')
            .set('X-Consumer-ID', 'test-consumer');
        expect(res.status).toBe(202);
    });
});
