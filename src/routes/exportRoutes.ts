import { Router } from 'express';
import { ExportController } from '../controllers/exportController';

const router = Router();

router.post('/full', ExportController.fullExport);
router.post('/incremental', ExportController.incrementalExport);
router.post('/delta', ExportController.deltaExport);
router.get('/watermark', ExportController.getWatermark);

export default router;
