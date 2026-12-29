package com.bookstore.warehouse.dto.response;

import com.bookstore.warehouse.entity.Category;

import java.time.Instant;

public record CategoryResponse(
        Long id,
        String name,
        String code,
        String description,
        Instant createdAt
) {
    public static CategoryResponse from(Category c) {
        return new CategoryResponse(c.getId(), c.getName(), c.getCode(), c.getDescription(), c.getCreatedAt());
    }
}
