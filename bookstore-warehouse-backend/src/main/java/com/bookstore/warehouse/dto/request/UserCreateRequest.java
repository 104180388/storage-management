package com.bookstore.warehouse.dto.request;

import com.bookstore.warehouse.entity.Role;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

public record UserCreateRequest(
        @NotBlank(message = "Tên đăng nhập không được để trống")
        @Size(min = 3, max = 50, message = "Tên đăng nhập từ 3 đến 50 ký tự")
        @Pattern(
                regexp = "^[a-zA-Z0-9._-]{3,50}$",
                message = "Tên đăng nhập gồm 3–50 ký tự chữ, số hoặc '.', '_', '-' (không khoảng trắng)"
        )
        String username,

        @NotBlank(message = "Mật khẩu không được để trống")
        @Size(min = 6, max = 100, message = "Mật khẩu tối thiểu 6 ký tự")
        String password,

        @NotBlank(message = "Họ tên không được để trống")
        @Size(max = 120, message = "Họ tên tối đa 120 ký tự")
        String fullName,

        @NotNull(message = "Vai trò không được để trống")
        Role role,

        Boolean active
) {}
