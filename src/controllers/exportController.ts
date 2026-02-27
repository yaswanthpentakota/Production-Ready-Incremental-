import { Request, Response } from 'express';
import { ExportService } from '../services/exportService';

export class ExportController {
    static async fullExport(req: Request, res: Response) {
        const consumerId = req.headers['x-consumer-id'] as string;
        if (!consumerId) {
            return res.status(400).json({ error: 'X-Consumer-ID header is required' });
        }

        const job = await ExportService.initiateExport(consumerId, 'full');
        res.status(202).json(job);
    }

    static async incrementalExport(req: Request, res: Response) {
        const consumerId = req.headers['x-consumer-id'] as string;
        if (!consumerId) {
            return res.status(400).json({ error: 'X-Consumer-ID header is required' });
        }

        const job = await ExportService.initiateExport(consumerId, 'incremental');
        res.status(202).json(job);
    }

    static async deltaExport(req: Request, res: Response) {
        const consumerId = req.headers['x-consumer-id'] as string;
        if (!consumerId) {
            return res.status(400).json({ error: 'X-Consumer-ID header is required' });
        }

        const job = await ExportService.initiateExport(consumerId, 'delta');
        res.status(202).json(job);
    }

    static async getWatermark(req: Request, res: Response) {
        const consumerId = req.headers['x-consumer-id'] as string;
        if (!consumerId) {
            return res.status(400).json({ error: 'X-Consumer-ID header is required' });
        }

        try {
            const watermark = await ExportService.getWatermark(consumerId);
            if (!watermark) {
                return res.status(404).json({ error: 'Watermark not found' });
            }
            res.status(200).json({
                consumerId,
                lastExportedAt: watermark.last_exported_at,
            });
        } catch (error) {
            res.status(500).json({ error: 'Fallback error' });
        }
    }
}
