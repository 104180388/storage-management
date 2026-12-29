package com.bookstore.warehouse.dto.response;

import com.bookstore.warehouse.entity.Book;

import java.math.BigDecimal;
import java.time.Instant;

public record BookResponse(
        Long id,
        String isbn13,
        String sku,
        String title,
        String author,
        Long categoryId,
        String categoryName,
        String categoryCode,
        String shelfLocation,
        int stockQuantity,
        int minStockLevel,
        BigDecimal unitPrice,
        boolean lowStock,
        Long version,
        Instant createdAt,
        Instant updatedAt
) {
    public static BookResponse from(Book b) {
        return new BookResponse(
                b.getId(),
                b.getIsbn13(),
                b.getSku(),
                b.getTitle(),
                b.getAuthor(),
                b.getCategory() != null ? b.getCategory().getId() : null,
                b.getCategory() != null ? b.getCategory().getName() : null,
                b.getCategory() != null ? b.getCategory().getCode() : null,
                b.getShelfLocation(),
                b.getStockQuantity(),
                b.getMinStockLevel(),
                b.getUnitPrice(),
                b.isLowStock(),
                b.getVersion(),
                b.getCreatedAt(),
                b.getUpdatedAt()
        );
    }
}
