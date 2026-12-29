package com.bookstore.warehouse.dto.request;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public record CategoryRequest(
        @NotBlank(message = "Tên thể loại không được để trống")
        @Size(max = 120, message = "Tên thể loại tối đa 120 ký tự")
        String name,

        @NotBlank(message = "Mã thể loại không được để trống")
        @Size(max = 40, message = "Mã thể loại tối đa 40 ký tự")
        String code,

        @Size(max = 1000, message = "Mô tả tối đa 1000 ký tự")
        String description
) {}
