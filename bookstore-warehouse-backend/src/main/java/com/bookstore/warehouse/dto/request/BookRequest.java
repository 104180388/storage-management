package com.bookstore.warehouse.dto.request;

import com.bookstore.warehouse.validation.ValidIsbn13;
import jakarta.validation.constraints.*;

import java.math.BigDecimal;

public record BookRequest(
        @NotBlank(message = "Mã ISBN-13 không được để trống")
        @ValidIsbn13
        String isbn13,

        @NotBlank(message = "Mã SKU không được để trống")
        @Size(max = 50, message = "Mã SKU tối đa 50 ký tự")
        String sku,

        @NotBlank(message = "Tên sách không được để trống")
        @Size(max = 255, message = "Tên sách tối đa 255 ký tự")
        String title,

        @NotBlank(message = "Tác giả không được để trống")
        @Size(max = 160, message = "Tên tác giả tối đa 160 ký tự")
        String author,

        @NotNull(message = "Thể loại không được để trống")
        Long categoryId,

        @NotBlank(message = "Vị trí kệ không được để trống")
        @Size(max = 50, message = "Vị trí kệ tối đa 50 ký tự")
        @Pattern(regexp = "^[A-Za-z0-9\\-_\\s]+$", message = "Vị trí kệ chỉ gồm chữ cái, số, dấu gạch ngang hoặc gạch dưới")
        String shelfLocation,

        @Min(value = 0, message = "Tồn kho ban đầu phải lớn hơn hoặc bằng 0")
        @Max(value = 1_000_000, message = "Số lượng tồn tối đa là 1.000.000")
        Integer stockQuantity,

        @NotNull(message = "Ngưỡng cảnh báo tối thiểu không được để trống")
        @Min(value = 0, message = "Ngưỡng cảnh báo tối thiểu phải >= 0")
        @Max(value = 1_000_000, message = "Số lượng tồn tối đa là 1.000.000")
        Integer minStockLevel,

        @NotNull(message = "Giá vốn đơn vị không được để trống")
        @DecimalMin(value = "0.0", inclusive = true, message = "Giá vốn phải >= 0")
        @Digits(integer = 12, fraction = 2, message = "Giá vốn vượt quá phạm vi cho phép")
        BigDecimal unitPrice
) {}
