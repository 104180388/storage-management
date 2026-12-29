package com.bookstore.warehouse.dto.request;

import com.bookstore.warehouse.entity.OutboundReason;
import com.bookstore.warehouse.entity.TransactionType;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

import java.util.List;

public record CreateTransactionRequest(
        @NotNull(message = "Loại phiếu không được để trống")
        TransactionType type,

        Long supplierId,

        OutboundReason outboundReason,

        @Size(max = 100, message = "Phạm vi kiểm kê tối đa 100 ký tự")
        String auditScope,

        @Size(max = 1000, message = "Ghi chú tối đa 1000 ký tự")
        String note,

        @NotEmpty(message = "Phiếu phải có ít nhất một đầu sách")
        @Valid
        List<TransactionItemRequest> items
) {}
