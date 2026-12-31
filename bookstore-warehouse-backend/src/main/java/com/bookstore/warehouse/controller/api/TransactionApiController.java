package com.bookstore.warehouse.controller.api;

import com.bookstore.warehouse.dto.request.CancelTransactionRequest;
import com.bookstore.warehouse.dto.request.CreateTransactionRequest;
import com.bookstore.warehouse.dto.response.ApiResponse;
import com.bookstore.warehouse.dto.response.ApprovalSummaryResponse;
import com.bookstore.warehouse.dto.response.PageResponse;
import com.bookstore.warehouse.dto.response.TransactionResponse;
import com.bookstore.warehouse.entity.TransactionStatus;
import com.bookstore.warehouse.entity.TransactionType;
import com.bookstore.warehouse.service.StockTransactionService;
import jakarta.validation.Valid;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

import java.time.Instant;
import java.util.List;

@RestController
@RequestMapping("/api/v1/transactions")
public class TransactionApiController {

    private final StockTransactionService transactionService;

    public TransactionApiController(StockTransactionService transactionService) {
        this.transactionService = transactionService;
    }

    @GetMapping
    @PreAuthorize("hasAnyRole('ADMIN', 'MANAGER', 'STAFF')")
    public ApiResponse<PageResponse<TransactionResponse>> getTransactions(
            @RequestParam(required = false) TransactionType type,
            @RequestParam(required = false) TransactionStatus status,
            @RequestParam(defaultValue = "false") boolean decidedOnly,
            @RequestParam(defaultValue = "false") boolean createdByMe,
            @RequestParam(defaultValue = "false") boolean approvedByMe,
            @RequestParam(required = false) String keyword,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE_TIME) Instant fromDate,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE_TIME) Instant toDate,
            @RequestParam(defaultValue = "createdAt") String sortBy,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "10") int size,
            Authentication authentication) {
        boolean useCompletedDate = "completedAt".equals(sortBy);
        String sortField = useCompletedDate ? "completedAt" : "createdAt";
        Pageable pageable = PageRequest.of(
                Math.max(0, page),
                Math.min(Math.max(1, size), 100),
                Sort.by(Sort.Direction.DESC, sortField).and(Sort.by(Sort.Direction.DESC, "id")));
        String createdByUsername = createdByMe ? authentication.getName() : null;
        String approvedByUsername = approvedByMe ? authentication.getName() : null;
        return ApiResponse.ok(transactionService.searchTransactions(
                type,
                status,
                decidedOnly,
                createdByUsername,
                approvedByUsername,
                keyword,
                fromDate,
                toDate,
                useCompletedDate,
                pageable));
    }

    @GetMapping("/approval-summary")
    @PreAuthorize("hasAnyRole('ADMIN', 'MANAGER', 'STAFF')")
    public ApiResponse<ApprovalSummaryResponse> getApprovalSummary(Authentication authentication) {
        boolean isManagerOrAdmin = authentication.getAuthorities().stream()
                .anyMatch(a -> "ROLE_ADMIN".equals(a.getAuthority()) || "ROLE_MANAGER".equals(a.getAuthority()));
        return ApiResponse.ok(transactionService.getApprovalSummary(authentication.getName(), isManagerOrAdmin));
    }

    @GetMapping("/my-decisions")
    @PreAuthorize("hasAnyRole('ADMIN', 'MANAGER', 'STAFF')")
    public ApiResponse<List<TransactionResponse>> getMyDecisions(
            @RequestParam(defaultValue = "20") int size,
            Authentication authentication) {
        return ApiResponse.ok(transactionService.getMyDecidedTransactions(authentication.getName(), size));
    }

    @GetMapping("/{id}")
    @PreAuthorize("hasAnyRole('ADMIN', 'MANAGER', 'STAFF')")
    public ApiResponse<TransactionResponse> getTransactionDetail(@PathVariable Long id) {
        return ApiResponse.ok(transactionService.getTransactionDetail(id));
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("hasAnyRole('ADMIN', 'MANAGER', 'STAFF')")
    public ApiResponse<TransactionResponse> createTransaction(
            @Valid @RequestBody CreateTransactionRequest request,
            Authentication authentication) {
        return ApiResponse.ok(
                "Tạo phiếu kho thành công (trạng thái PENDING)",
                transactionService.createTransaction(request, authentication.getName()));
    }

    @PutMapping("/{id}/approve")
    @PreAuthorize("hasAnyRole('ADMIN', 'MANAGER')")
    public ApiResponse<TransactionResponse> approveTransaction(
            @PathVariable Long id,
            Authentication authentication) {
        return ApiResponse.ok(
                "Phê duyệt phiếu kho và cập nhật tồn kho thành công",
                transactionService.approveTransaction(id, authentication.getName()));
    }

    @PutMapping("/{id}/cancel")
    @PreAuthorize("hasAnyRole('ADMIN', 'MANAGER')")
    public ApiResponse<TransactionResponse> cancelTransaction(
            @PathVariable Long id,
            @RequestBody(required = false) @Valid CancelTransactionRequest request,
            Authentication authentication) {
        String reason = request != null ? request.rejectionReason() : null;
        return ApiResponse.ok(
                "Đã từ chối / hủy phiếu kho thành công",
                transactionService.cancelTransaction(id, authentication.getName(), reason));
    }
}
