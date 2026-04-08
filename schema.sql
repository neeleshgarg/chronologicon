-- Chronologicon Engine - Database Schema
-- PostgreSQL DDL Script

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

CREATE TABLE IF NOT EXISTS historical_events (
    event_id        UUID PRIMARY KEY,
    event_name      VARCHAR(500) NOT NULL,
    description     TEXT,
    start_date      TIMESTAMPTZ NOT NULL,
    end_date        TIMESTAMPTZ NOT NULL,
    duration_minutes INTEGER NOT NULL,
    parent_event_id UUID REFERENCES historical_events(event_id) ON DELETE SET NULL,
    metadata        JSONB DEFAULT '{}',
    created_at      TIMESTAMPTZ DEFAULT NOW(),
    updated_at      TIMESTAMPTZ DEFAULT NOW()
);

-- Indexes for date range queries, overlap detection, and gap analysis
CREATE INDEX IF NOT EXISTS idx_events_start_date ON historical_events(start_date);
CREATE INDEX IF NOT EXISTS idx_events_end_date ON historical_events(end_date);

-- Index for hierarchy traversal (finding children)
CREATE INDEX IF NOT EXISTS idx_events_parent_id ON historical_events(parent_event_id);

-- Index for name search
CREATE INDEX IF NOT EXISTS idx_events_name_lower ON historical_events(LOWER(event_name));

-- Composite index for date range overlap queries
CREATE INDEX IF NOT EXISTS idx_events_date_range ON historical_events(start_date, end_date);

-- JSONB index for metadata queries
CREATE INDEX IF NOT EXISTS idx_events_metadata ON historical_events USING GIN(metadata);
