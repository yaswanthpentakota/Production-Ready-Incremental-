# Production-Ready Incremental Export System with CDC

This project implements a containerized backend service that provides data exports for downstream consumers using Change Data Capture (CDC) principles. It supports Full, Incremental, and Delta exports with watermark tracking.

## Architecture

- **Backend**: Node.js with TypeScript and Express.
- **Database**: PostgreSQL with indexing on `updated_at`.
- **CDC Mechanism**: Application-level CDC using `updated_at` timestamps and `is_deleted` flags (soft deletes).
- **Watermarking**: Tracks the `high-water mark` for each consumer to ensure efficient incremental updates.
- **Asynchronous Processing**: Exports are handled as background jobs to prevent API timeouts.

## Key Features

- **Health Check**: `GET /health`
- **Watermark Tracking**: `GET /exports/watermark`
- **Full Export**: `POST /exports/full` - Dumps all non-deleted records.
- **Incremental Export**: `POST /exports/incremental` - Dumps records changed since the last watermark (excluding deleted).
- **Delta Export**: `POST /exports/delta` - Dumps all changes (INSERT, UPDATE, DELETE) since the last watermark.
- **Structured Logging**: JSON/Structured logs for job lifecycle events.
- **Idempotent Seeding**: Automatically seeds 100,000+ users on startup.

## Getting Started

### Prerequisites

- Docker and Docker Compose

### Setup

1.  **Clone the repository**.
2.  **Create `.env` file** (optional, defaults provided in `docker-compose.yml`):
    ```bash
    cp .env.example .env
    ```
3.  **Start the system**:
    ```bash
    docker-compose up --build
    ```
    The application will be available at `http://localhost:8080`.

### Database Seeding

The database is automatically seeded with 100,000 users when the container starts for the first time. To manually run the seeder:
```bash
docker-compose exec app npm run seed
```

## API Usage

All export requests require an `X-Consumer-ID` header.

### 1. Full Export
```bash
curl -X POST http://localhost:8080/exports/full -H "X-Consumer-ID: my-consumer"
```

### 2. Incremental Export
```bash
curl -X POST http://localhost:8080/exports/incremental -H "X-Consumer-ID: my-consumer"
```

### 3. Delta Export
```bash
curl -X POST http://localhost:8080/exports/delta -H "X-Consumer-ID: my-consumer"
```

### 4. Check Watermark
```bash
curl -X GET http://localhost:8080/exports/watermark -H "X-Consumer-ID: my-consumer"
```

## Testing

To run the tests and view coverage:
```bash
# Inside the container
docker-compose exec app npm test
docker-compose exec app npm run test:coverage
```

## Implementation Details

- **Concurrency**: Multiple consumers can request exports simultaneously; watermarks are tracked per `consumer_id`.
- **Atomicity**: Watermarks are updated only after the CSV file is successfully written, wrapped in a database transaction.
- **Error Handling**: Failed jobs are logged with reasons, and watermarks remain unchanged to allow for retry.
