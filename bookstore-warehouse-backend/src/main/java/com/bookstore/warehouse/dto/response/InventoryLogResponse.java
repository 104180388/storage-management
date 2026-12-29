package com.bookstore.warehouse.dto.response;

import com.bookstore.warehouse.entity.InventoryLog;
import com.bookstore.warehouse.entity.TransactionType;

import java.time.Instant;

public record InventoryLogResponse(
        Long id,
        Long bookId,
        String isbn13,
        String sku,
        String bookTitle,
        Long transactionId,
        String transactionCode,
        TransactionType transactionType,
        int changeAmount,
        int quantityBefore,
        int quantityAfter,
        String performedByName,
        String note,
        Instant createdAt
) {
    public static InventoryLogResponse from(InventoryLog log) {
        return new InventoryLogResponse(
                log.getId(),
                log.getBook().getId(),
                log.getBook().getIsbn13(),
                log.getBook().getSku(),
                log.getBook().getTitle(),
                log.getTransaction().getId(),
                log.getTransaction().getCode(),
                log.getTransaction().getType(),
                log.getChangeAmount(),
                log.getQuantityBefore(),
                log.getQuantityAfter(),
                log.getPerformedBy().getFullName(),
                log.getNote(),
                log.getCreatedAt()
        );
    }
}
