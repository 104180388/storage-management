-- Add rejection reason for cancelled/rejected stock transactions
ALTER TABLE stock_transactions
    ADD COLUMN rejection_reason VARCHAR(500) NULL AFTER note;

-- Speed up role-aware approval & request history filtering
CREATE INDEX idx_tx_created_by_status ON stock_transactions (created_by, status, created_at);
CREATE INDEX idx_tx_approved_by_status ON stock_transactions (approved_by, status, completed_at);
