CREATE TABLE debt_batches (
    request_id TEXT PRIMARY KEY,
    payload_hash BLOB NOT NULL CHECK (length(payload_hash) = 32),
    customer_id INTEGER NOT NULL,
    first_debt_id INTEGER NOT NULL,
    debt_count INTEGER NOT NULL CHECK (debt_count > 0)
) STRICT;
