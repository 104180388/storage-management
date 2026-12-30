package com.bookstore.warehouse.controller.api;

import com.bookstore.warehouse.dto.response.*;
import com.bookstore.warehouse.service.ReportService;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.time.Instant;
import java.util.List;

@RestController
@RequestMapping("/api/v1/reports")
public class ReportApiController {

    private final ReportService reportService;

    public ReportApiController(ReportService reportService) {
        this.reportService = reportService;
    }

    @GetMapping("/low-stock")
    @PreAuthorize("hasAnyRole('ADMIN', 'MANAGER', 'STAFF')")
    public ApiResponse<List<BookResponse>> getLowStockBooks() {
        return ApiResponse.ok(reportService.getLowStockBooks());
    }

    @GetMapping("/dashboard")
    @PreAuthorize("hasAnyRole('ADMIN', 'MANAGER', 'STAFF')")
    public ApiResponse<DashboardSummaryResponse> getDashboardSummary(
            @RequestParam(defaultValue = "14") int days,
            Authentication authentication) {
        boolean includeValuation = authentication != null && authentication.getAuthorities().stream()
                .anyMatch(a -> "ROLE_ADMIN".equals(a.getAuthority()) || "ROLE_MANAGER".equals(a.getAuthority()));
        return ApiResponse.ok(reportService.getDashboardSummary(days, includeValuation));
    }

    @GetMapping("/slow-moving")
    @PreAuthorize("hasAnyRole('ADMIN', 'MANAGER')")
    public ApiResponse<List<BookResponse>> getSlowMovingBooks(
            @RequestParam(defaultValue = "30") int days) {
        return ApiResponse.ok(reportService.getSlowMovingBooks(days));
    }

    @GetMapping("/valuation")
    @PreAuthorize("hasAnyRole('ADMIN', 'MANAGER')")
    public ApiResponse<ValuationReportResponse> getValuationReport() {
        return ApiResponse.ok(reportService.getValuationReport());
    }

    @GetMapping("/logs")
    @PreAuthorize("hasAnyRole('ADMIN', 'MANAGER')")
    public ApiResponse<PageResponse<InventoryLogResponse>> getInventoryLogs(
            @RequestParam(required = false) Long bookId,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE_TIME) Instant fromDate,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE_TIME) Instant toDate,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "20") int size) {
        Pageable pageable = PageRequest.of(Math.max(0, page), Math.min(Math.max(1, size), 100));
        return ApiResponse.ok(reportService.getInventoryLogs(bookId, fromDate, toDate, pageable));
    }
}
