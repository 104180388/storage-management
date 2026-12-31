package com.bookstore.warehouse.dto.request;

import jakarta.validation.constraints.Size;

public record CancelTransactionRequest(
        @Size(max = 500, message = "Lý do từ chối tối đa 500 ký tự")
        String rejectionReason
) {
}
