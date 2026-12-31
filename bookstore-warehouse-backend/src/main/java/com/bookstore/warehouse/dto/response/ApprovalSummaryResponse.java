package com.bookstore.warehouse.dto.response;

public record ApprovalSummaryResponse(
        long pendingTotal,
        long pendingInbound,
        long pendingOutbound,
        long pendingAdjustment,
        long completedTotal,
        long cancelledTotal,
        long myPending,
        long myCompleted,
        long myCancelled,
        long decidedByMeCompleted,
        long decidedByMeCancelled
) {
}
