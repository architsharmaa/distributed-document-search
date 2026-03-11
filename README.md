# Distributed Document Search Service

A multi-tenant, high-performance distributed search service designed for large-scale document processing and indexing.

## Architecture

![Architecture](architecture.png)

The system is built on a distributed pipeline architecture to ensure scalability and resilience:

### Write Path (Ingestion)
1.  **Document Upload**: Users upload documents via a multipart API.
2.  **Storage**: The raw document is persisted to a "Source of Truth" Document Store.
3.  **PostgreSQL**: Metadata and tenant isolation details are stored in Postgres.
4.  **Kafka Message Queue**: An event is published to Kafka, triggering asynchronous processing.
5.  **Workers**: Dedicated workers handle tokenization, text processing, and indexing.
6.  **Elasticsearch**: The final processed content is indexed for full-text search.

### Read Path (Search)
1.  **Rate Limiter**: Requests are validated against tenant-specific token buckets stored in Redis.
2.  **Cache Layer**: A two-level caching strategy (L1 In-memory + L2 Redis) ensures sub-10ms responses for frequent queries.
3.  **Search Service**: Queries are executed against Elasticsearch with strict tenant-id filtering.
4.  **Retrieval**: Metadata is fetched from Postgres, and the full document body is retrieved directly from the Document Store for accurate results.

## Tech Stack
- **Node.js/Express**: Core API and middleware.
- **PostgreSQL**: Source of truth for metadata (with Row-Level Security).
- **Elasticsearch**: Full-text search engine.
- **Kafka**: Distributed message streaming for pipeline decoupling.
- **Redis**: High-speed caching and rate limiting bucket storage.
- **Multer**: Streaming file processing for large documents.

## Getting Started

### Prerequisites
- Docker & Docker Compose
- Node.js 18+

### Setup
1.  **Clone the repository**:
    ```bash
    git clone https://github.com/architsharmaa/distributed-document-search.git
    cd distributed-document-search
    ```
2.  **Spin up infrastructure**:
    ```bash
    docker-compose up -d
    ```
3.  **Install dependencies**:
    ```bash
    npm install
    ```
4.  **Run the service**:
    ```bash
    npm run dev
    ```

## API Documentation
- **Swagger Hub**: Accessible at [https://app.swaggerhub.com/apis/personal-06e/distributedSearchMs/1.0.0](https://app.swaggerhub.com/apis/personal-06e/distributedSearchMs/1.0.0).
- **Postman Collection**: Included in the repository as `Search_Microservice.postman_collection.json`.

## Multi-Tenancy & Security
- **Tenant Isolation**: Achieved via Postgres RLS and Elasticsearch `tenantId` filtering.
- **Rate Limiting**: Per-tenant limits fetched from Postgres and enforced in Redis.
