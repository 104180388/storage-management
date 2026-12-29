package com.bookstore.warehouse.dto.request;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

public record UpdateShelfLocationRequest(
        @NotBlank(message = "Vị trí kệ không được để trống")
        @Size(max = 50, message = "Vị trí kệ tối đa 50 ký tự")
        @Pattern(regexp = "^[A-Za-z0-9\\-_\\s]+$", message = "Vị trí kệ chỉ gồm chữ cái, số, dấu gạch ngang hoặc gạch dưới (ví dụ: A1-02)")
        String shelfLocation
) {}
