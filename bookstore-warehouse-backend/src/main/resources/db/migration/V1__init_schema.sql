CREATE TABLE users (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    username VARCHAR(50) NOT NULL UNIQUE,
    password_hash VARCHAR(255) NOT NULL,
    full_name VARCHAR(120) NOT NULL,
    role VARCHAR(30) NOT NULL,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    CONSTRAINT chk_users_role CHECK (role IN ('ROLE_ADMIN', 'ROLE_MANAGER', 'ROLE_STAFF'))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE refresh_tokens (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    user_id BIGINT NOT NULL,
    token VARCHAR(255) NOT NULL UNIQUE,
    expires_at TIMESTAMP NOT NULL,
    revoked BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_refresh_tokens_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    INDEX idx_refresh_tokens_user (user_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE categories (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    name VARCHAR(120) NOT NULL UNIQUE,
    code VARCHAR(40) NOT NULL UNIQUE,
    description TEXT NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE suppliers (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    name VARCHAR(160) NOT NULL,
    phone VARCHAR(30) NULL,
    email VARCHAR(120) NULL,
    address VARCHAR(255) NULL,
    tax_code VARCHAR(40) NULL UNIQUE,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE books (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    isbn_13 VARCHAR(13) NOT NULL UNIQUE,
    sku VARCHAR(50) NOT NULL UNIQUE,
    title VARCHAR(255) NOT NULL,
    author VARCHAR(160) NOT NULL,
    category_id BIGINT NOT NULL,
    shelf_location VARCHAR(50) NOT NULL,
    stock_quantity INT NOT NULL DEFAULT 0,
    min_stock_level INT NOT NULL DEFAULT 10,
    unit_price DECIMAL(14, 2) NOT NULL DEFAULT 0.00,
    version BIGINT NOT NULL DEFAULT 0,
    is_deleted BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    CONSTRAINT fk_books_category FOREIGN KEY (category_id) REFERENCES categories(id),
    CONSTRAINT chk_books_stock_non_negative CHECK (stock_quantity >= 0),
    CONSTRAINT chk_books_min_stock_non_negative CHECK (min_stock_level >= 0),
    CONSTRAINT chk_books_price_non_negative CHECK (unit_price >= 0),
    INDEX idx_books_category (category_id),
    INDEX idx_books_shelf_location (shelf_location),
    INDEX idx_books_deleted_stock (is_deleted, stock_quantity, min_stock_level),
    INDEX idx_books_title (title)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE stock_transactions (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    code VARCHAR(50) NOT NULL UNIQUE,
    type VARCHAR(20) NOT NULL,
    status VARCHAR(20) NOT NULL,
    supplier_id BIGINT NULL,
    outbound_reason VARCHAR(40) NULL,
    audit_scope VARCHAR(100) NULL,
    created_by BIGINT NOT NULL,
    approved_by BIGINT NULL,
    note TEXT NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    completed_at TIMESTAMP NULL,
    CONSTRAINT fk_tx_supplier FOREIGN KEY (supplier_id) REFERENCES suppliers(id),
    CONSTRAINT fk_tx_created_by FOREIGN KEY (created_by) REFERENCES users(id),
    CONSTRAINT fk_tx_approved_by FOREIGN KEY (approved_by) REFERENCES users(id),
    CONSTRAINT chk_tx_type CHECK (type IN ('INBOUND', 'OUTBOUND', 'ADJUSTMENT')),
    CONSTRAINT chk_tx_status CHECK (status IN ('PENDING', 'COMPLETED', 'CANCELLED')),
    INDEX idx_tx_type_status (type, status),
    INDEX idx_tx_created_at (created_at),
    INDEX idx_tx_supplier (supplier_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE stock_transaction_items (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    transaction_id BIGINT NOT NULL,
    book_id BIGINT NOT NULL,
    quantity INT NOT NULL,
    unit_cost DECIMAL(14, 2) NOT NULL DEFAULT 0.00,
    system_quantity INT NULL,
    actual_quantity INT NULL,
    variance_reason VARCHAR(255) NULL,
    CONSTRAINT fk_tx_items_transaction FOREIGN KEY (transaction_id) REFERENCES stock_transactions(id) ON DELETE CASCADE,
    CONSTRAINT fk_tx_items_book FOREIGN KEY (book_id) REFERENCES books(id),
    CONSTRAINT chk_tx_items_cost_non_negative CHECK (unit_cost >= 0),
    INDEX idx_tx_items_transaction (transaction_id),
    INDEX idx_tx_items_book (book_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE inventory_logs (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    book_id BIGINT NOT NULL,
    transaction_id BIGINT NOT NULL,
    change_amount INT NOT NULL,
    quantity_before INT NOT NULL,
    quantity_after INT NOT NULL,
    performed_by BIGINT NOT NULL,
    note VARCHAR(255) NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_inv_logs_book FOREIGN KEY (book_id) REFERENCES books(id),
    CONSTRAINT fk_inv_logs_transaction FOREIGN KEY (transaction_id) REFERENCES stock_transactions(id),
    CONSTRAINT fk_inv_logs_performed_by FOREIGN KEY (performed_by) REFERENCES users(id),
    INDEX idx_inv_logs_book_created (book_id, created_at),
    INDEX idx_inv_logs_tx (transaction_id),
    INDEX idx_inv_logs_created (created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
