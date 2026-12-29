package com.bookstore.warehouse.dto.response;

import com.bookstore.warehouse.entity.StockTransactionItem;

import java.math.BigDecimal;

public record TransactionItemResponse(
        Long id,
        Long bookId,
        String isbn13,
        String sku,
        String bookTitle,
        String shelfLocation,
        int quantity,
        BigDecimal unitCost,
        BigDecimal lineTotal,
        Integer systemQuantity,
        Integer actualQuantity,
        String varianceReason
) {
    public static TransactionItemResponse from(StockTransactionItem item) {
        BigDecimal cost = item.getUnitCost() != null ? item.getUnitCost() : BigDecimal.ZERO;
        BigDecimal total = cost.multiply(BigDecimal.valueOf(Math.abs(item.getQuantity())));
        return new TransactionItemResponse(
                item.getId(),
                item.getBook().getId(),
                item.getBook().getIsbn13(),
                item.getBook().getSku(),
                item.getBook().getTitle(),
                item.getBook().getShelfLocation(),
                item.getQuantity(),
                cost,
                total,
                item.getSystemQuantity(),
                item.getActualQuantity(),
                item.getVarianceReason()
        );
    }
}
