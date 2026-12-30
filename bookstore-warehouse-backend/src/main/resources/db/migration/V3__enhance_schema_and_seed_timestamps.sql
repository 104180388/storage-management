-- Widen inventory_logs.note so audit variance reasons (up to 255 chars) plus transaction code prefix never truncate
ALTER TABLE inventory_logs MODIFY COLUMN note VARCHAR(500) NULL;

-- Backdate seeded catalog books with staggered realistic creation timestamps (45-56 days ago)
-- so newly added books sort ahead of seed data and only genuinely aged stock triggers slow-moving alerts
UPDATE books
SET created_at = TIMESTAMPADD(DAY, -(45 + id), CURRENT_TIMESTAMP),
    updated_at = TIMESTAMPADD(DAY, -(45 + id), CURRENT_TIMESTAMP)
WHERE sku IN (
    'BK-VH-001', 'BK-VH-002', 'BK-VH-003',
    'BK-KT-001', 'BK-KT-002', 'BK-IT-001',
    'BK-IT-002', 'BK-KNS-001', 'BK-KNS-002',
    'BK-TN-001', 'BK-TN-002', 'BK-KT-003'
);
