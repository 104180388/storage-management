package com.bookstore.warehouse.dto.request;

import com.bookstore.warehouse.entity.Role;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

public record UserUpdateRequest(
        @NotBlank(message = "Họ tên không được để trống")
        @Size(max = 120, message = "Họ tên tối đa 120 ký tự")
        String fullName,

        @NotNull(message = "Vai trò không được để trống")
        Role role,

        @NotNull(message = "Trạng thái không được để trống")
        Boolean active,

        @Size(min = 6, max = 100, message = "Mật khẩu mới tối thiểu 6 ký tự")
        String newPassword
) {}
