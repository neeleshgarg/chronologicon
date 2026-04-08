#!/bin/bash
# ============================================================
# Chronologicon Engine — API Curl Reference
# Base URL: http://localhost:3000
# ============================================================

# ------------------------------------------------------------
# 1. Health Check
# ------------------------------------------------------------
curl -s http://localhost:3000/health | jq

# ------------------------------------------------------------
# 2. POST /api/events/ingest — Ingest via server file path (JSON)
# ------------------------------------------------------------
curl -s -X POST http://localhost:3000/api/events/ingest \
  -H "Content-Type: application/json" \
  -d '{"filePath": "./sample_historical_data.txt"}' | jq

# ------------------------------------------------------------
# 3. POST /api/events/ingest — Ingest via file upload (multipart)
# ------------------------------------------------------------
curl -s -X POST http://localhost:3000/api/events/ingest \
  -F "file=@./sample_historical_data.txt" | jq

# ------------------------------------------------------------
# 4. GET /api/events/ingestion-status/:jobId
#    Replace <jobId> with the jobId returned from ingest
# ------------------------------------------------------------
curl -s http://localhost:3000/api/events/ingestion-status/ingest-job-49fc7f95-9b5e | jq

# ------------------------------------------------------------
# 5. GET /api/timeline/:rootEventId
#    Returns the full hierarchical timeline for a root event
# ------------------------------------------------------------

# Founding of ArchaeoData (root with nested children)
curl -s http://localhost:3000/api/timeline/a1b2c3d4-e5f6-7890-1234-567890abcdef | jq

# Project Gaia Initiation (root of the Gaia branch)
curl -s http://localhost:3000/api/timeline/d1e2f3a4-b5c6-7d8e-9f0a-1b2c3d4e5f6a | jq

# Pilot Project Alpha (child of Founding)
curl -s http://localhost:3000/api/timeline/c8d7e6f5-a4b3-2109-8765-4321fedcba98 | jq

# ------------------------------------------------------------
# 6. GET /api/events/search — Search events
# ------------------------------------------------------------

# Search by name (partial, case-insensitive)
curl -s "http://localhost:3000/api/events/search?name=phase&sortBy=start_date&sortOrder=asc&page=1&limit=5" | jq

# Search by date range
curl -s "http://localhost:3000/api/events/search?start_date_after=2023-01-05T00:00:00Z&end_date_before=2023-01-10T23:59:59Z" | jq

# Search with pagination
curl -s "http://localhost:3000/api/events/search?page=1&limit=10&sortBy=event_name&sortOrder=desc" | jq

# Search combining name + date range
curl -s "http://localhost:3000/api/events/search?name=data&start_date_after=2023-01-01T00:00:00Z&end_date_before=2023-03-01T00:00:00Z" | jq

# ------------------------------------------------------------
# 7. GET /api/insights/overlapping-events
#    Returns all distinct event pairs with overlapping timeframes
# ------------------------------------------------------------
curl -s "http://localhost:3000/api/insights/overlapping-events?startDate=2023-01-01T00:00:00Z&endDate=2023-12-31T23:59:59Z" | jq

# Narrower range — Jan 6 overlaps (Brainstorm / System Upgrade / Security Audit)
curl -s "http://localhost:3000/api/insights/overlapping-events?startDate=2023-01-06T00:00:00Z&endDate=2023-01-06T23:59:59Z" | jq

# ------------------------------------------------------------
# 8. GET /api/insights/temporal-gaps
#    Finds the largest continuous gap in recorded events
# ------------------------------------------------------------

# Wide range — should find the gap between Marketing Campaign Launch and Customer Onboarding
curl -s "http://localhost:3000/api/insights/temporal-gaps?startDate=2023-01-01T00:00:00Z&endDate=2023-01-20T00:00:00Z" | jq

# Narrow range — no significant gaps expected
curl -s "http://localhost:3000/api/insights/temporal-gaps?startDate=2023-01-01T10:00:00Z&endDate=2023-01-01T12:00:00Z" | jq

# ------------------------------------------------------------
# 9. GET /api/insights/event-influence
#    Shortest temporal path (min total duration) between two events
# ------------------------------------------------------------

# Path found: Project Gaia Initiation -> ... -> Deployment Planning
curl -s "http://localhost:3000/api/insights/event-influence?sourceEventId=d1e2f3a4-b5c6-7d8e-9f0a-1b2c3d4e5f6a&targetEventId=c6d7e8f9-a0b1-c2d3-e4f5-a6b7c8d9e0f1" | jq

# No path: Marketing Campaign Launch -> Pilot Project Alpha (unrelated branches)
curl -s "http://localhost:3000/api/insights/event-influence?sourceEventId=9b8a7c6d-5e4f-3a2b-1c0d-9e8f7a6b5c4d&targetEventId=c8d7e6f5-a4b3-2109-8765-4321fedcba98" | jq
