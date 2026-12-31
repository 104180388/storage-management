package com.bookstore.warehouse.dto.request;

import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Digits;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

import java.math.BigDecimal;

public record TransactionItemRequest(
        @NotNull(message = "Mã sách không được để trống")
        Long bookId,

        @Min(value = 1, message = "Số lượng nhập/xuất phải lớn hơn 0")
        @Max(value = 1_000_000, message = "Số lượng tối đa là 1.000.000")
        Integer quantity,

        @DecimalMin(value = "0.0", inclusive = true, message = "Đơn giá phải >= 0")
        @Digits(integer = 12, fraction = 2, message = "Đơn giá vượt quá phạm vi cho phép")
        BigDecimal unitCost,

        @Min(value = 0, message = "Số lượng thực tế kiểm kê phải >= 0")
        @Max(value = 1_000_000, message = "Số lượng tối đa là 1.000.000")
        Integer actualQuantity,

        @Size(max = 255, message = "Lý do chênh lệch tối đa 255 ký tự")
        String varianceReason
) {}
