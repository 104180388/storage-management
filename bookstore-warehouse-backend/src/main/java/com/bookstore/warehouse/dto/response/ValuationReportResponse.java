package com.bookstore.warehouse.dto.response;

import java.math.BigDecimal;
import java.util.List;

public record ValuationReportResponse(
        long totalTitles,
        long totalUnits,
        BigDecimal totalInventoryValue,
        List<CategoryValuationItem> categories
) {
    public record CategoryValuationItem(
            Long categoryId,
            String categoryName,
            long bookCount,
            long totalUnits,
            BigDecimal totalValue
    ) {}
}
