package com.bookstore.warehouse.dto.request;

import jakarta.validation.constraints.NotNull;

public record ToggleUserStatusRequest(
        @NotNull(message = "Trạng thái kích hoạt không được để trống")
        Boolean active
) {}
