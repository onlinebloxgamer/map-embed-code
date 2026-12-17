-- Additive only. Existing marker maps and rate-limit/geocode tables are unchanged.
CREATE TABLE drawing_maps (
    id TEXT PRIMARY KEY NOT NULL,
    configuration TEXT NOT NULL,
    edit_token_hash TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX idx_drawing_maps_created_at ON drawing_maps(created_at);
