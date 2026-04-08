# Chronologicon Engine

A Node.js backend service for ArchaeoData Inc. that ingests, manages, and queries historical event data to reconstruct and analyze complete timelines.

## Table of Contents

- [Overview](#overview)
- [Architecture & Design Choices](#architecture--design-choices)
- [Tech Stack](#tech-stack)
- [Project Structure](#project-structure)
- [Prerequisites](#prerequisites)
- [Setup & Installation](#setup--installation)
- [Database Configuration](#database-configuration)
- [Running the Application](#running-the-application)
- [API Documentation](#api-documentation)
  - [POST /api/events/ingest](#1-post-apieventsingest)
  - [GET /api/events/ingestion-status/:jobId](#2-get-apieventsingestion-statusjobid)
  - [GET /api/timeline/:rootEventId](#3-get-apitimelinerooteventid)
  - [GET /api/events/search](#4-get-apieventssearch)
  - [GET /api/insights/overlapping-events](#5-get-apiinsightsoverlapping-events)
  - [GET /api/insights/temporal-gaps](#6-get-apiinsightstemporal-gaps)
  - [GET /api/insights/event-influence](#7-get-apiinsightsevent-influence)
- [Sample Data](#sample-data)
- [Error Handling Strategy](#error-handling-strategy)
- [Performance Considerations](#performance-considerations)

---

## Overview

The Chronologicon Engine is composed of three core modules:

1. **Chronologicon Engine** — Ingests pipe-delimited historical event files, validates and stores them in PostgreSQL, and exposes REST APIs for timeline reconstruction and event search.
2. **Temporal Gap Finder** — Analyzes a date range to identify the largest continuous period with no recorded events, surfacing missing data in the historical record.
3. **Event Influence Spreader** — Uses Dijkstra's algorithm on the parent-child event hierarchy to find the shortest temporal path (minimum cumulative duration) between any two events.

---

## Architecture & Design Choices

### Separation of Concerns

The project follows a layered architecture:

```
Routes → Controllers → Services → Database (Knex)
```

- **Routes** — Define Express endpoints and wire up middleware (validation, file upload).
- **Controllers** — Handle HTTP request/response. Parse params, call services, format responses.
- **Services** — Contain all business logic: file parsing, gap analysis, graph traversal, overlap detection.
- **Database layer (Knex)** — Query builder with migration support. No raw SQL scattered in business logic.

This keeps each layer testable and replaceable independently.

### Asynchronous Ingestion

File ingestion is designed to be non-blocking:

- `POST /api/events/ingest` returns immediately with a `202 Accepted` and a `jobId`.
- The file is processed in the background using an in-memory job tracker.
- The client polls `GET /api/events/ingestion-status/:jobId` to monitor progress.
- Each line is parsed independently — malformed lines are logged as errors but never block valid lines from being inserted.

This pattern is chosen over synchronous processing because historical data files can be very large, and blocking the HTTP response would cause timeouts.

### Validation Strategy

Each line from the input file goes through multi-step validation:

1. **Field count check** — Must have exactly 7 pipe-delimited fields (eventId, eventName, startDate, endDate, parentId, researchValue, description).
2. **UUID format validation** — `event_id` must match the standard UUID v4 pattern (`xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx` with valid hex characters).
3. **ISO 8601 date validation** — `start_date` and `end_date` must parse as valid dates via `new Date()` and must not produce `NaN`.
4. **Research value validation** — Must be a non-negative integer.
5. **Duplicate ID detection** — If an event with the same `event_id` already exists in the database, the line is skipped and logged.

Lines failing any check are recorded in the job's error array with the line number and reason, but processing continues.

### Hierarchical Timeline Reconstruction

`GET /api/timeline/:rootEventId` builds a nested JSON tree:

- First, it fetches the requested event.
- If the event has a `parent_event_id`, it walks up the chain to find the true root of the hierarchy.
- Then it fetches ALL events that belong to that hierarchy using a recursive CTE (`WITH RECURSIVE`).
- Finally, it assembles the flat list into a nested tree structure in application code.

This approach uses a single efficient database query rather than N+1 queries per level.

### Temporal Gap Finder Algorithm

1. Fetch all events within the requested `[startDate, endDate]` range, sorted by `start_date`.
2. Merge overlapping/adjacent event intervals into a consolidated timeline (union of intervals).
3. Walk the merged intervals and measure gaps between consecutive merged intervals.
4. Also consider the gap from `startDate` to the first event, and from the last event to `endDate`.
5. Return the largest gap with its preceding and succeeding events.

Time complexity: O(n log n) for sorting + O(n) for the merge/scan.

### Event Influence Spreader (Shortest Path)

The parent-child relationships form a tree (forest). To find the minimum-duration path:

1. Build an adjacency list treating parent↔child as bidirectional edges (since influence can flow up or down the hierarchy).
2. Each event's "cost" is its `duration_minutes`.
3. Run Dijkstra's algorithm from the source event.
4. If the target is reachable, return the path and total duration. Otherwise, indicate no path exists.

Dijkstra is chosen over BFS because edge weights (durations) vary. A simple min-heap priority queue ensures O((V + E) log V) performance.

### Database Design Rationale

- **UUID primary keys** — Match the input data format and are globally unique.
- **`duration_minutes` as a stored column** — Calculated at insert time from `start_date` and `end_date`. Stored for fast access in queries and sorting without recomputing.
- **`metadata` as JSONB** — Flexible storage for source file name, line number, parsing flags, and any future unstructured data without schema changes.
- **Indexes on `start_date` and `end_date`** — Critical for date range queries, overlap detection, and gap analysis.
- **Index on `parent_event_id`** — Speeds up hierarchy traversal (finding children of a given event).
- **Self-referential foreign key** — `parent_event_id` references `event_id` on the same table, naturally modeling the event hierarchy.

---

## Tech Stack

| Component       | Technology                     |
|-----------------|--------------------------------|
| Runtime         | Node.js (v18+)                 |
| Framework       | Express.js                     |
| Database        | PostgreSQL (v13+)              |
| Query Builder   | Knex.js                        |
| File Upload     | Multer                         |
| UUID Generation | uuid (v4)                      |
| Validation      | Custom validators              |

---

## Project Structure

```
chronologicon-engine/
├── README.md                    # This file
├── package.json                 # Dependencies and scripts
├── knexfile.js                  # Knex database configuration
├── schema.sql                   # DDL script for database setup
├── sample_historical_data.txt   # Sample input data file
├── src/
│   ├── index.js                 # Application entry point
│   ├── config/
│   │   └── database.js          # Knex instance and DB connection
│   ├── routes/
│   │   ├── events.js            # Event ingestion, search, timeline routes
│   │   └── insights.js          # Overlapping events, gaps, influence routes
│   ├── controllers/
│   │   ├── eventController.js   # Handlers for event endpoints
│   │   └── insightController.js # Handlers for insight endpoints
│   ├── services/
│   │   ├── ingestionService.js  # File parsing, validation, DB insertion
│   │   ├── timelineService.js   # Hierarchical timeline reconstruction
│   │   ├── searchService.js     # Event search with filtering/pagination
│   │   ├── overlapService.js    # Overlapping event pair detection
│   │   ├── gapService.js        # Temporal gap analysis
│   │   └── influenceService.js  # Shortest path (Dijkstra) implementation
│   ├── validators/
│   │   └── eventValidator.js    # Line parsing and field validation
│   └── migrations/
│       └── 001_create_historical_events.js  # Knex migration
```

---

## Prerequisites

- **Node.js** v18 or higher
- **PostgreSQL** v13 or higher
- **npm** v9 or higher

---

## Setup & Installation

### 1. Clone and install dependencies

```bash
cd chronologicon-engine
npm install
```

### 2. Create the PostgreSQL database

```bash
# Connect to PostgreSQL
psql -U postgres

# Create the database
CREATE DATABASE chronologicon;

# Exit psql
\q
```

### 3. Configure environment variables

Create a `.env` file in the project root:

```env
DB_HOST=localhost
DB_PORT=5432
DB_USER=postgres
DB_PASSWORD=your_password
DB_NAME=chronologicon
PORT=3000
```

### 4. Run database migrations

```bash
npx knex migrate:latest
```

Or apply the schema directly:

```bash
psql -U postgres -d chronologicon -f schema.sql
```

### 5. Start the server

```bash
# Production
npm start

# Development (with auto-reload)
npm run dev
```

The server starts at `http://localhost:3000`.

---

## Database Configuration

The database connection is managed through Knex.js. Configuration lives in `knexfile.js` and reads from environment variables:

| Variable      | Default     | Description              |
|---------------|-------------|--------------------------|
| `DB_HOST`     | `localhost` | PostgreSQL host          |
| `DB_PORT`     | `5432`      | PostgreSQL port          |
| `DB_USER`     | `postgres`  | Database user            |
| `DB_PASSWORD` | `password`  | Database password        |
| `DB_NAME`     | `chronologicon` | Database name        |
| `PORT`        | `3000`      | Express server port      |

---

## Running the Application

```bash
# Install dependencies
npm install

# Run migrations
npx knex migrate:latest

# Start server
npm start
```

Verify it's running:

```bash
curl http://localhost:3000/health
# → {"status":"ok"}
```

---

## API Documentation

### 1. POST /api/events/ingest

Initiates asynchronous ingestion of a historical event data file.

**Option A: JSON body with server file path**

```bash
curl -X POST http://localhost:3000/api/events/ingest \
  -H "Content-Type: application/json" \
  -d '{"filePath": "./sample_historical_data.txt"}'
```

**Option B: Multipart file upload**

```bash
curl -X POST http://localhost:3000/api/events/ingest \
  -F "file=@./sample_historical_data.txt"
```

**Response (202 Accepted):**

```json
{
  "status": "Ingestion initiated",
  "jobId": "ingest-job-a1b2c3d4-e5f6",
  "message": "Check /api/events/ingestion-status/ingest-job-a1b2c3d4-e5f6 for updates."
}
```

**Input file format** — Pipe-delimited, one event per line:

```
eventId|eventName|startDate|endDate|parentId|researchValue|description
```

The first line (header) is automatically skipped. Lines with invalid data are logged but do not halt processing.

---

### 2. GET /api/events/ingestion-status/:jobId

Retrieves the current status of an ingestion job.

```bash
curl http://localhost:3000/api/events/ingestion-status/ingest-job-a1b2c3d4-e5f6
```

**Response (200 OK — Processing):**

```json
{
  "jobId": "ingest-job-a1b2c3d4-e5f6",
  "status": "PROCESSING",
  "processedLines": 15,
  "errorLines": 3,
  "totalLines": 30,
  "errors": [
    "Line 7: Invalid field count — expected 7 fields, got 6",
    "Line 8: Invalid research value — must be a non-negative integer",
    "Line 21: Invalid date format: '2023/01/03 10:00'"
  ]
}
```

**Response (200 OK — Completed):**

```json
{
  "jobId": "ingest-job-a1b2c3d4-e5f6",
  "status": "COMPLETED",
  "processedLines": 27,
  "errorLines": 5,
  "totalLines": 32,
  "errors": ["..."],
  "startTime": "2023-06-25T10:00:00.000Z",
  "endTime": "2023-06-25T10:00:03.500Z"
}
```

**Possible statuses:** `PENDING`, `PROCESSING`, `COMPLETED`, `FAILED`

---

### 3. GET /api/timeline/:rootEventId

Returns the full hierarchical timeline for an event, including all ancestors and descendants as a nested JSON tree.

```bash
curl http://localhost:3000/api/timeline/a1b2c3d4-e5f6-7890-1234-567890abcdef
```

**Response (200 OK):**

```json
{
  "event_id": "a1b2c3d4-e5f6-7890-1234-567890abcdef",
  "event_name": "Founding of ArchaeoData",
  "description": "Initial establishment of the company, focusing on data salvage.",
  "start_date": "2023-01-01T10:00:00.000Z",
  "end_date": "2023-01-01T11:30:00.000Z",
  "duration_minutes": 90,
  "parent_event_id": null,
  "children": [
    {
      "event_id": "f7e6d5c4-b3a2-1098-7654-3210fedcba98",
      "event_name": "Phase 1 Research",
      "duration_minutes": 30,
      "parent_event_id": "a1b2c3d4-e5f6-7890-1234-567890abcdef",
      "children": [
        {
          "event_id": "11223344-5566-7788-9900-aabbccddeeff",
          "event_name": "Internal Review Meeting",
          "duration_minutes": 30,
          "children": []
        }
      ]
    }
  ]
}
```

**Error (404):** Returned if the event ID does not exist.

---

### 4. GET /api/events/search

Search events with filtering, pagination, and sorting.

**Query Parameters:**

| Parameter          | Type   | Default | Description                                    |
|--------------------|--------|---------|------------------------------------------------|
| `name`             | string | —       | Partial, case-insensitive match on event_name  |
| `start_date_after` | string | —       | ISO 8601 date — events starting after this     |
| `end_date_before`  | string | —       | ISO 8601 date — events ending before this      |
| `sortBy`           | string | `start_date` | Field to sort by (`start_date`, `event_name`, `duration_minutes`) |
| `sortOrder`        | string | `asc`   | `asc` or `desc`                                |
| `page`             | number | `1`     | Page number                                    |
| `limit`            | number | `10`    | Results per page                               |

**Examples:**

```bash
# Search by name
curl "http://localhost:3000/api/events/search?name=phase&sortBy=start_date&sortOrder=asc&page=1&limit=5"

# Search by date range
curl "http://localhost:3000/api/events/search?start_date_after=2023-01-05T00:00:00Z&end_date_before=2023-01-10T23:59:59Z"
```

**Response (200 OK):**

```json
{
  "totalEvents": 2,
  "page": 1,
  "limit": 5,
  "events": [
    {
      "event_id": "f7e6d5c4-b3a2-1098-7654-3210fedcba98",
      "event_name": "Phase 1 Research"
    },
    {
      "event_id": "5f6e7d8c-9a0b-1c2d-3e4f-5a6b7c8d9e0f",
      "event_name": "Analysis Phase Alpha"
    }
  ]
}
```

---

### 5. GET /api/insights/overlapping-events

Returns all distinct pairs of events with overlapping timeframes.

**Query Parameters:**

| Parameter   | Type   | Description                          |
|-------------|--------|--------------------------------------|
| `startDate` | string | (Optional) ISO 8601 — period start   |
| `endDate`   | string | (Optional) ISO 8601 — period end     |

```bash
curl "http://localhost:3000/api/insights/overlapping-events?startDate=2023-01-01T00:00:00Z&endDate=2023-01-07T00:00:00Z"
```

**Response (200 OK):**

```json
[
  {
    "overlappingEventPairs": [
      {
        "event_id": "a1b2c3d4-e5f6-7890-1234-567890abcdef",
        "event_name": "Founding of ArchaeoData",
        "start_date": "2023-01-01T10:00:00.000Z",
        "end_date": "2023-01-01T11:30:00.000Z"
      },
      {
        "event_id": "f7e6d5c4-b3a2-1098-7654-3210fedcba98",
        "event_name": "Phase 1 Research",
        "start_date": "2023-01-01T10:30:00.000Z",
        "end_date": "2023-01-01T11:00:00.000Z"
      }
    ],
    "overlap_duration_minutes": 30
  }
]
```

Two events overlap when: `event_A.start_date < event_B.end_date AND event_B.start_date < event_A.end_date`.

---

### 6. GET /api/insights/temporal-gaps

Finds the largest continuous gap in recorded events within a date range.

**Query Parameters (required):**

| Parameter   | Type   | Description                        |
|-------------|--------|------------------------------------|
| `startDate` | string | ISO 8601 — start of analysis range |
| `endDate`   | string | ISO 8601 — end of analysis range   |

```bash
curl "http://localhost:3000/api/insights/temporal-gaps?startDate=2023-01-01T00:00:00Z&endDate=2023-01-20T00:00:00Z"
```

**Response (200 OK — Gap Found):**

```json
{
  "largestGap": {
    "startOfGap": "2023-01-10T16:00:00.000Z",
    "endOfGap": "2023-01-15T09:00:00.000Z",
    "durationMinutes": 6780,
    "precedingEvent": {
      "event_id": "9b8a7c6d-5e4f-3a2b-1c0d-9e8f7a6b5c4d",
      "event_name": "Marketing Campaign Launch",
      "end_date": "2023-01-10T16:00:00.000Z"
    },
    "succeedingEvent": {
      "event_id": "0d9e8f7a-6b5c-4d3e-2f1a-0b9c8d7e6f5a",
      "event_name": "Customer Onboarding Phase",
      "start_date": "2023-01-15T09:00:00.000Z"
    }
  },
  "message": "Largest temporal gap identified."
}
```

**Response (200 OK — No Gaps):**

```json
{
  "largestGap": null,
  "message": "No significant temporal gaps found within the specified range, or too few events."
}
```

---

### 7. GET /api/insights/event-influence

Calculates the shortest temporal path (minimum total duration) between two events following parent-child relationships. Uses Dijkstra's algorithm.

**Query Parameters (required):**

| Parameter       | Type   | Description                    |
|-----------------|--------|--------------------------------|
| `sourceEventId` | string | UUID of the starting event     |
| `targetEventId` | string | UUID of the destination event  |

```bash
curl "http://localhost:3000/api/insights/event-influence?sourceEventId=d1e2f3a4-b5c6-7d8e-9f0a-1b2c3d4e5f6a&targetEventId=c6d7e8f9-a0b1-c2d3-e4f5-a6b7c8d9e0f1"
```

**Response (200 OK — Path Found):**

```json
{
  "sourceEventId": "d1e2f3a4-b5c6-7d8e-9f0a-1b2c3d4e5f6a",
  "targetEventId": "c6d7e8f9-a0b1-c2d3-e4f5-a6b7c8d9e0f1",
  "shortestPath": [
    {
      "event_id": "d1e2f3a4-b5c6-7d8e-9f0a-1b2c3d4e5f6a",
      "event_name": "Project Gaia Initiation",
      "duration_minutes": 60
    },
    {
      "event_id": "a4b5c6d7-e8f9-a0b1-c2d3-e4f5a6b7c8d9",
      "event_name": "Algorithm Development",
      "duration_minutes": 480
    },
    {
      "event_id": "b5c6d7e8-f9a0-b1c2-d3e4-f5a6b7c8d9e0",
      "event_name": "Model Training",
      "duration_minutes": 960
    },
    {
      "event_id": "c6d7e8f9-a0b1-c2d3-e4f5-a6b7c8d9e0f1",
      "event_name": "Deployment Planning",
      "duration_minutes": 180
    }
  ],
  "totalDurationMinutes": 1680,
  "message": "Shortest temporal path found from source to target event."
}
```

**Response (200 OK — No Path):**

```json
{
  "sourceEventId": "9b8a7c6d-5e4f-3a2b-1c0d-9e8f7a6b5c4d",
  "targetEventId": "c8d7e6f5-a4b3-2109-8765-4321fedcba98",
  "shortestPath": [],
  "totalDurationMinutes": 0,
  "message": "No temporal path found from source to target event."
}
```

---

## Sample Data

The file `sample_historical_data.txt` is included in the project root. It contains 32 lines (1 header + 31 data lines) with:

- **Valid events** — Properly formatted with UUID IDs, ISO dates, and valid hierarchies.
- **Malformed lines** — Missing fields, invalid date formats, non-UUID IDs, negative research values, and duplicate IDs to exercise the validation logic.
- **Hierarchical data** — Multiple parent-child chains (e.g., "Founding of ArchaeoData" → "Phase 1 Research" → "Internal Review Meeting", and "Project Gaia Initiation" → multiple branches).
- **Overlapping events** — Several events with intentionally overlapping timeframes.
- **Temporal gaps** — Periods with no events between certain date ranges.

To ingest it:

```bash
curl -X POST http://localhost:3000/api/events/ingest \
  -H "Content-Type: application/json" \
  -d '{"filePath": "./sample_historical_data.txt"}'
```

---

## Error Handling Strategy

| Scenario                        | HTTP Status | Behavior                                              |
|---------------------------------|-------------|-------------------------------------------------------|
| Malformed line during ingestion | —           | Logged in job errors array, processing continues      |
| Invalid UUID in URL param       | 400         | Returns validation error message                      |
| Event not found                 | 404         | Returns `{ "error": "Event not found" }`              |
| Missing required query params   | 400         | Returns `{ "error": "Missing required parameter: X" }`|
| Database connection failure     | 500         | Returns `{ "error": "Internal server error" }`        |
| Invalid file path               | 400         | Returns `{ "error": "File not found at path: X" }`    |
| Job ID not found                | 404         | Returns `{ "error": "Ingestion job not found" }`      |

All errors include a descriptive message. Internal errors are logged server-side with stack traces but only expose safe messages to the client.

---

## Performance Considerations

- **Streaming file reads** — Files are read line-by-line using Node.js `readline` interface, keeping memory usage constant regardless of file size.
- **Batch inserts** — Events are inserted in configurable batches (default: 100) using Knex's `batchInsert` to reduce database round-trips.
- **Database indexes** — `start_date`, `end_date`, and `parent_event_id` are indexed for fast range queries and hierarchy traversal.
- **Recursive CTE** — Timeline reconstruction uses a single `WITH RECURSIVE` query instead of multiple round-trips.
- **Overlap detection via SQL** — The self-join for overlapping events uses indexed date columns, avoiding loading all events into memory.
- **Dijkstra with min-heap** — The influence spreader uses an efficient priority queue rather than naive O(V²) scanning.
