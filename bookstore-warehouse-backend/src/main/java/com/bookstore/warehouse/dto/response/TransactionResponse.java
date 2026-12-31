package com.bookstore.warehouse.dto.response;

import com.bookstore.warehouse.entity.OutboundReason;
import com.bookstore.warehouse.entity.StockTransaction;
import com.bookstore.warehouse.entity.TransactionStatus;
import com.bookstore.warehouse.entity.TransactionType;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;

public record TransactionResponse(
        Long id,
        String code,
        TransactionType type,
        TransactionStatus status,
        Long supplierId,
        String supplierName,
        OutboundReason outboundReason,
        String auditScope,
        Long createdById,
        String createdByName,
        Long approvedById,
        String approvedByName,
        String note,
        String rejectionReason,
        int totalItems,
        long totalQuantity,
        BigDecimal totalAmount,
        Instant createdAt,
        Instant completedAt,
        List<TransactionItemResponse> items
) {
    public static TransactionResponse summary(
            StockTransaction tx,
            int totalItems,
            long totalQuantity,
            BigDecimal totalAmount) {
        return new TransactionResponse(
                tx.getId(),
                tx.getCode(),
                tx.getType(),
                tx.getStatus(),
                tx.getSupplier() != null ? tx.getSupplier().getId() : null,
                tx.getSupplier() != null ? tx.getSupplier().getName() : null,
                tx.getOutboundReason(),
                tx.getAuditScope(),
                tx.getCreatedBy() != null ? tx.getCreatedBy().getId() : null,
                tx.getCreatedBy() != null ? tx.getCreatedBy().getFullName() : null,
                tx.getApprovedBy() != null ? tx.getApprovedBy().getId() : null,
                tx.getApprovedBy() != null ? tx.getApprovedBy().getFullName() : null,
                tx.getNote(),
                tx.getRejectionReason(),
                totalItems,
                totalQuantity,
                totalAmount,
                tx.getCreatedAt(),
                tx.getCompletedAt(),
                List.of()
        );
    }

    public static TransactionResponse from(StockTransaction tx, boolean includeItems) {
        List<TransactionItemResponse> itemResponses = includeItems
                ? tx.getItems().stream().map(TransactionItemResponse::from).toList()
                : List.of();
        int count = includeItems ? itemResponses.size() : 0;
        long qty = includeItems
                ? itemResponses.stream().mapToLong(i -> Math.abs((long) i.quantity())).sum()
                : 0L;
        BigDecimal amount = includeItems
                ? itemResponses.stream().map(TransactionItemResponse::lineTotal).reduce(BigDecimal.ZERO, BigDecimal::add)
                : BigDecimal.ZERO;
        return new TransactionResponse(
                tx.getId(),
                tx.getCode(),
                tx.getType(),
                tx.getStatus(),
                tx.getSupplier() != null ? tx.getSupplier().getId() : null,
                tx.getSupplier() != null ? tx.getSupplier().getName() : null,
                tx.getOutboundReason(),
                tx.getAuditScope(),
                tx.getCreatedBy() != null ? tx.getCreatedBy().getId() : null,
                tx.getCreatedBy() != null ? tx.getCreatedBy().getFullName() : null,
                tx.getApprovedBy() != null ? tx.getApprovedBy().getId() : null,
                tx.getApprovedBy() != null ? tx.getApprovedBy().getFullName() : null,
                tx.getNote(),
                tx.getRejectionReason(),
                count,
                qty,
                amount,
                tx.getCreatedAt(),
                tx.getCompletedAt(),
                itemResponses
        );
    }
}
