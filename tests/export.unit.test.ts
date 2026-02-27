import { ExportService } from '../src/services/exportService';
import { ExportController } from '../src/controllers/exportController';
import * as db from '../src/models/db';
import { Request, Response } from 'express';
import fs from 'fs';
import { stringify } from 'csv-stringify';

jest.mock('../src/models/db');
jest.mock('fs');
jest.mock('csv-stringify');
jest.mock('pg-query-stream');

describe('Final Unit Tests', () => {
    let mockRequest: Partial<Request>;
    let mockResponse: Partial<Response>;

    beforeEach(() => {
        jest.clearAllMocks();
        mockRequest = {
            headers: { 'x-consumer-id': 'test-consumer' }
        };
        mockResponse = {
            status: jest.fn().mockReturnThis(),
            json: jest.fn()
        };
    });

    describe('ExportController', () => {
        it('fullExport should succeed with 202', async () => {
            await ExportController.fullExport(mockRequest as Request, mockResponse as Response);
            expect(mockResponse.status).toHaveBeenCalledWith(202);
            expect(mockResponse.json).toHaveBeenCalledWith(expect.objectContaining({
                exportType: 'full',
                status: 'started'
            }));
        });

        it('incrementalExport should succeed with 202', async () => {
            await ExportController.incrementalExport(mockRequest as Request, mockResponse as Response);
            expect(mockResponse.status).toHaveBeenCalledWith(202);
        });

        it('deltaExport should succeed with 202', async () => {
            await ExportController.deltaExport(mockRequest as Request, mockResponse as Response);
            expect(mockResponse.status).toHaveBeenCalledWith(202);
        });

        it('getWatermark should return 200 when found', async () => {
            (db.query as jest.Mock).mockResolvedValue({ rows: [{ last_exported_at: '2023-01-01T00:00:00Z' }] });
            await ExportController.getWatermark(mockRequest as Request, mockResponse as Response);
            expect(mockResponse.status).toHaveBeenCalledWith(200);
            expect(mockResponse.json).toHaveBeenCalledWith({
                consumerId: 'test-consumer',
                lastExportedAt: '2023-01-01T00:00:00Z'
            });
        });

        it('getWatermark should return 400 if header missing', async () => {
            mockRequest.headers = {};
            await ExportController.getWatermark(mockRequest as Request, mockResponse as Response);
            expect(mockResponse.status).toHaveBeenCalledWith(400);
        });

        it('getWatermark should return 404 if not found', async () => {
            (db.query as jest.Mock).mockResolvedValue({ rows: [] });
            await ExportController.getWatermark(mockRequest as Request, mockResponse as Response);
            expect(mockResponse.status).toHaveBeenCalledWith(404);
        });
    });

    describe('ExportService', () => {
        it('getWatermark should call query', async () => {
            (db.query as jest.Mock).mockResolvedValue({ rows: [1] });
            await ExportService.getWatermark('c1');
            expect(db.query).toHaveBeenCalled();
        });

        it('initiateExport should trigger background task', async () => {
            const job = await ExportService.initiateExport('c1', 'delta');
            expect(job.jobId).toBeDefined();
            expect(job.exportType).toBe('delta');
        });
    });
});
