import fs from 'fs';
import path from 'path';
import { stringify } from 'csv-stringify';
import { v4 as uuidv4 } from 'uuid';
import QueryStream from 'pg-query-stream';
import { query, getClient, logger } from '../models/db';

export interface ExportJob {
    jobId: string;
    consumerId: string;
    exportType: 'full' | 'incremental' | 'delta';
    status: 'started' | 'completed' | 'failed';
    outputFilename: string;
    rowsExported?: number;
    error?: string;
}

const EXPORT_PATH = process.env.EXPORT_PATH || path.join(process.cwd(), 'output');

export class ExportService {
    static async getWatermark(consumerId: string) {
        const res = await query('SELECT last_exported_at FROM watermarks WHERE consumer_id = $1', [
            consumerId,
        ]);
        return res.rows[0];
    }

    static async initiateExport(
        consumerId: string,
        type: 'full' | 'incremental' | 'delta',
    ): Promise<ExportJob> {
        const jobId = uuidv4();
        const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
        const outputFilename = `${type}_${consumerId}_${timestamp}.csv`;
        const filePath = path.join(EXPORT_PATH, outputFilename);

        const job: ExportJob = {
            jobId,
            consumerId,
            exportType: type,
            status: 'started',
            outputFilename,
        };

        // Requirement 10: Log Export job started
        logger.info({ jobId, consumerId, exportType: type }, 'Export job started');

        // Run in background
        this.runExportTask(job, filePath).catch((err) => {
            logger.error({ jobId, err }, 'Export background task failed');
        });

        return job;
    }

    private static async runExportTask(job: ExportJob, filePath: string) {
        const startTime = Date.now();
        const client = await getClient();
        let rowsExported = 0;

        try {
            await client.query('BEGIN');

            let lastWatermark: Date | null = null;
            if (job.exportType !== 'full') {
                const watermarkRes = await client.query(
                    'SELECT last_exported_at FROM watermarks WHERE consumer_id = $1 FOR UPDATE',
                    [job.consumerId],
                );
                if (watermarkRes.rows.length > 0) {
                    lastWatermark = watermarkRes.rows[0].last_exported_at;
                }
            }

            const writableStream = fs.createWriteStream(filePath);
            const stringifier = stringify({
                header: true,
                columns:
                    job.exportType === 'delta'
                        ? ['operation', 'id', 'name', 'email', 'created_at', 'updated_at', 'is_deleted']
                        : ['id', 'name', 'email', 'created_at', 'updated_at', 'is_deleted'],
            });

            stringifier.pipe(writableStream);

            let sql = '';
            const params: any[] = [];

            if (job.exportType === 'full') {
                sql = 'SELECT * FROM users WHERE is_deleted = FALSE ORDER BY updated_at ASC';
            } else if (job.exportType === 'incremental') {
                if (lastWatermark) {
                    sql = 'SELECT * FROM users WHERE updated_at > $1 AND is_deleted = FALSE ORDER BY updated_at ASC';
                    params.push(lastWatermark);
                } else {
                    sql = 'SELECT * FROM users WHERE is_deleted = FALSE ORDER BY updated_at ASC';
                }
            } else {
                // delta includes deleted for operation reporting
                if (lastWatermark) {
                    sql = 'SELECT * FROM users WHERE updated_at > $1 ORDER BY updated_at ASC';
                    params.push(lastWatermark);
                } else {
                    sql = 'SELECT * FROM users ORDER BY updated_at ASC';
                }
            }

            const queryStream = new QueryStream(sql, params);
            const stream = client.query(queryStream);

            let maxUpdatedAt: Date | null = lastWatermark;

            for await (const row of stream) {
                if (job.exportType === 'delta') {
                    let operation = 'UPDATE';
                    if (row.is_deleted) {
                        operation = 'DELETE';
                    } else if (Math.abs(row.created_at.getTime() - row.updated_at.getTime()) < 1000) {
                        operation = 'INSERT';
                    }
                    stringifier.write({ operation, ...row });
                } else {
                    // incremental and full only include non-deleted
                    if (!row.is_deleted) {
                        stringifier.write(row);
                    } else if (job.exportType === 'incremental') {
                        // skip deleted for incremental as per requirement 6
                        continue;
                    }
                }

                rowsExported++;
                if (!maxUpdatedAt || row.updated_at > maxUpdatedAt) {
                    maxUpdatedAt = row.updated_at;
                }
            }

            stringifier.end();

            await new Promise((resolve, reject) => {
                writableStream.on('finish', resolve);
                writableStream.on('error', reject);
            });

            // Update Watermark only after successful file write
            if (maxUpdatedAt) {
                await client.query(
                    'INSERT INTO watermarks (consumer_id, last_exported_at, updated_at) VALUES ($1, $2, NOW()) ON CONFLICT (consumer_id) DO UPDATE SET last_exported_at = EXCLUDED.last_exported_at, updated_at = NOW()',
                    [job.consumerId, maxUpdatedAt],
                );
            }

            await client.query('COMMIT');

            const duration = Date.now() - startTime;
            // Requirement 10: Log Export job completed
            logger.info(
                {
                    jobId: job.jobId,
                    rowsExported,
                    duration: `${duration}ms`,
                },
                'Export job completed',
            );
        } catch (error: any) {
            await client.query('ROLLBACK');
            // Requirement 10: Log Export job failed
            logger.error({ jobId: job.jobId, error: error.message }, 'Export job failed');
            job.status = 'failed';
            job.error = error.message;
        } finally {
            client.release();
        }
    }
}
