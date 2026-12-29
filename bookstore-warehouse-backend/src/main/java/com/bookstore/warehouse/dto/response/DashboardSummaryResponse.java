package com.bookstore.warehouse.dto.response;

import java.math.BigDecimal;
import java.util.List;

public record DashboardSummaryResponse(
        long totalTitles,
        long totalUnitsInStock,
        long lowStockCount,
        long pendingTransactionsCount,
        BigDecimal totalInventoryValue,
        List<DailyFlowPoint> dailyFlow,
        List<BookResponse> lowStockBooks,
        List<TransactionResponse> recentTransactions
) {
    public record DailyFlowPoint(
            String date,
            int inboundQty,
            int outboundQty,
            int adjustmentNet
    ) {}
}
