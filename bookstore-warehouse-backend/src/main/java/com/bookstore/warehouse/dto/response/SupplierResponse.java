package com.bookstore.warehouse.dto.response;

import com.bookstore.warehouse.entity.Supplier;

import java.time.Instant;

public record SupplierResponse(
        Long id,
        String name,
        String phone,
        String email,
        String address,
        String taxCode,
        Instant createdAt
) {
    public static SupplierResponse from(Supplier s) {
        return new SupplierResponse(
                s.getId(), s.getName(), s.getPhone(), s.getEmail(), s.getAddress(), s.getTaxCode(), s.getCreatedAt());
    }
}
