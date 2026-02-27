import { Client } from 'pg';
import { faker } from '@faker-js/faker';
import * as dotenv from 'dotenv';

dotenv.config();

const DATABASE_URL = process.env.DATABASE_URL || 'postgresql://user:password@localhost:5432/mydatabase';
const BATCH_SIZE = 5000;
const TOTAL_USERS = 100000;

export async function seed() {
    const client = new Client({
        connectionString: DATABASE_URL,
    });

    try {
        await client.connect();
        console.log('Connected to database for seeding...');

        // Check if data already exists (idempotency)
        const countRes = await client.query('SELECT COUNT(*) FROM users');
        const count = parseInt(countRes.rows[0].count, 10);

        if (count >= TOTAL_USERS) {
            console.log(`Database already has ${count} users. Skipping seeding.`);
            return;
        }

        console.log(`Seeding ${TOTAL_USERS - count} users...`);

        const sevenDaysAgo = new Date();
        sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7);

        for (let i = count; i < TOTAL_USERS; i += BATCH_SIZE) {
            const currentBatchSize = Math.min(BATCH_SIZE, TOTAL_USERS - i);
            const values: any[] = [];
            let paramIndex = 1;
            let queryText = 'INSERT INTO users (name, email, created_at, updated_at, is_deleted) VALUES ';

            for (let j = 0; j < currentBatchSize; j++) {
                const createdAt = faker.date.between({ from: sevenDaysAgo, to: new Date() });
                const updatedAt = faker.date.between({ from: createdAt, to: new Date() });
                const isDeleted = Math.random() < 0.01; // 1% soft deleted

                values.push(
                    faker.person.fullName(),
                    faker.internet.email().toLowerCase() + i + j, // Ensure uniqueness
                    createdAt,
                    updatedAt,
                    isDeleted,
                );

                queryText += `($${paramIndex}, $${paramIndex + 1}, $${paramIndex + 2}, $${paramIndex + 3}, $${paramIndex + 4})${j === currentBatchSize - 1 ? '' : ','}`;
                paramIndex += 5;
            }

            await client.query(queryText, values);
            console.log(`Inserted ${i + currentBatchSize} users...`);
        }

        console.log('Seeding completed successfully.');
    } catch (error) {
        console.error('Error seeding database:', error);
        throw error;
    } finally {
        await client.end();
    }
}

if (require.main === module) {
    seed().catch((err) => {
        console.error(err);
        process.exit(1);
    });
}
