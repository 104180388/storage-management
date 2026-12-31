package com.bookstore.warehouse.service;

import com.bookstore.warehouse.dto.response.*;
import com.bookstore.warehouse.entity.InventoryLog;
import com.bookstore.warehouse.entity.StockTransaction;
import com.bookstore.warehouse.entity.TransactionStatus;
import com.bookstore.warehouse.entity.TransactionType;
import com.bookstore.warehouse.repository.BookRepository;
import com.bookstore.warehouse.repository.InventoryLogRepository;
import com.bookstore.warehouse.repository.StockTransactionItemRepository;
import com.bookstore.warehouse.repository.StockTransactionRepository;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.time.temporal.ChronoUnit;
import java.util.*;

@Service
public class ReportService {

    private static final ZoneId VN_ZONE = ZoneId.of("Asia/Ho_Chi_Minh");
    private static final DateTimeFormatter DAY_FMT = DateTimeFormatter.ofPattern("dd/MM");

    private final BookRepository bookRepository;
    private final StockTransactionRepository transactionRepository;
    private final StockTransactionItemRepository transactionItemRepository;
    private final InventoryLogRepository inventoryLogRepository;

    public ReportService(
            BookRepository bookRepository,
            StockTransactionRepository transactionRepository,
            StockTransactionItemRepository transactionItemRepository,
            InventoryLogRepository inventoryLogRepository) {
        this.bookRepository = bookRepository;
        this.transactionRepository = transactionRepository;
        this.transactionItemRepository = transactionItemRepository;
        this.inventoryLogRepository = inventoryLogRepository;
    }

    @Transactional(readOnly = true)
    public List<BookResponse> getLowStockBooks() {
        return bookRepository.findLowStockBooks().stream()
                .map(BookResponse::from)
                .toList();
    }

    @Transactional(readOnly = true)
    public List<BookResponse> getSlowMovingBooks(int days) {
        int safeDays = Math.max(1, Math.min(days, 365));
        Instant cutoff = Instant.now().minus(safeDays, ChronoUnit.DAYS);
        return bookRepository.findSlowMovingBooks(cutoff).stream()
                .map(BookResponse::from)
                .toList();
    }

    @Transactional(readOnly = true)
    public ValuationReportResponse getValuationReport() {
        long totalTitles = bookRepository.countActiveBooks();
        long totalUnits = bookRepository.sumTotalStockQuantity();
        BigDecimal totalValue = bookRepository.calculateTotalInventoryValue();

        List<ValuationReportResponse.CategoryValuationItem> categories = bookRepository.calculateValuationByCategory()
                .stream()
                .map(row -> new ValuationReportResponse.CategoryValuationItem(
                        ((Number) row[0]).longValue(),
                        (String) row[1],
                        ((Number) row[2]).longValue(),
                        ((Number) row[3]).longValue(),
                        toBigDecimal(row[4])
                ))
                .toList();

        return new ValuationReportResponse(totalTitles, totalUnits, totalValue, categories);
    }

    private BigDecimal toBigDecimal(Object value) {
        if (value == null) {
            return BigDecimal.ZERO;
        }
        return value instanceof BigDecimal bd ? bd : new BigDecimal(value.toString());
    }

    @Transactional(readOnly = true)
    public DashboardSummaryResponse getDashboardSummary(int days) {
        return getDashboardSummary(days, true);
    }

    @Transactional(readOnly = true)
    public DashboardSummaryResponse getDashboardSummary(int days, boolean includeValuation) {
        int safeDays = Math.max(7, Math.min(days, 30));
        long totalTitles = bookRepository.countActiveBooks();
        long totalUnits = bookRepository.sumTotalStockQuantity();
        long lowStockCount = bookRepository.countLowStockBooks();
        long pendingCount = transactionRepository.countByStatus(TransactionStatus.PENDING);
        BigDecimal totalValue = includeValuation ? bookRepository.calculateTotalInventoryValue() : null;

        LocalDate today = LocalDate.now(VN_ZONE);
        LocalDate startDay = today.minusDays(safeDays - 1L);
        Instant since = startDay.atStartOfDay(VN_ZONE).toInstant();

        Map<LocalDate, int[]> buckets = new LinkedHashMap<>();
        for (int i = 0; i < safeDays; i++) {
            buckets.put(startDay.plusDays(i), new int[]{0, 0, 0}); // inbound, outbound, adjNet
        }

        List<InventoryLog> logs = inventoryLogRepository.findLogsSince(since);
        for (InventoryLog log : logs) {
            LocalDate day = log.getCreatedAt().atZone(VN_ZONE).toLocalDate();
            int[] bucket = buckets.get(day);
            if (bucket == null) {
                continue;
            }
            TransactionType txType = log.getTransaction().getType();
            if (txType == TransactionType.INBOUND) {
                bucket[0] += Math.max(0, log.getChangeAmount());
            } else if (txType == TransactionType.OUTBOUND) {
                bucket[1] += Math.abs(log.getChangeAmount());
            } else if (txType == TransactionType.ADJUSTMENT) {
                bucket[2] += log.getChangeAmount();
            }
        }

        List<DashboardSummaryResponse.DailyFlowPoint> dailyFlow = buckets.entrySet().stream()
                .map(e -> new DashboardSummaryResponse.DailyFlowPoint(
                        e.getKey().format(DAY_FMT),
                        e.getValue()[0],
                        e.getValue()[1],
                        e.getValue()[2]
                ))
                .toList();

        List<BookResponse> lowStockBooks = bookRepository.findLowStockBooks().stream()
                .limit(10)
                .map(BookResponse::from)
                .toList();

        List<StockTransaction> recentEntities = transactionRepository.findTop10ByOrderByCreatedAtDescIdDesc();
        List<Long> recentIds = recentEntities.stream().map(StockTransaction::getId).toList();
        Map<Long, Object[]> summaryMap = new HashMap<>();
        if (!recentIds.isEmpty()) {
            for (Object[] row : transactionItemRepository.summarizeByTransactionIds(recentIds)) {
                summaryMap.put(((Number) row[0]).longValue(), row);
            }
        }
        List<TransactionResponse> recentTransactions = recentEntities.stream()
                .map(tx -> {
                    Object[] summary = summaryMap.get(tx.getId());
                    int totalItems = summary != null ? ((Number) summary[1]).intValue() : 0;
                    long totalQty = summary != null ? ((Number) summary[2]).longValue() : 0L;
                    BigDecimal totalAmount = summary != null ? toBigDecimal(summary[3]) : BigDecimal.ZERO;
                    return new TransactionResponse(
                            tx.getId(),
                            tx.getCode(),
                            tx.getType(),
                            tx.getStatus(),
                            tx.getSupplier() != null ? tx.getSupplier().getId() : null,
                            tx.getSupplier() != null ? tx.getSupplier().getName() : null,
                            tx.getOutboundReason(),
                            tx.getAuditScope(),
                            tx.getCreatedBy() != null ? tx.getCreatedBy().getId() : null,
                            tx.getCreatedBy() != null ? tx.getCreatedBy().getFullName() : null,
                            tx.getApprovedBy() != null ? tx.getApprovedBy().getId() : null,
                            tx.getApprovedBy() != null ? tx.getApprovedBy().getFullName() : null,
                            tx.getNote(),
                            totalItems,
                            totalQty,
                            totalAmount,
                            tx.getCreatedAt(),
                            tx.getCompletedAt(),
                            List.of()
                    );
                })
                .toList();

        return new DashboardSummaryResponse(
                totalTitles,
                totalUnits,
                lowStockCount,
                pendingCount,
                totalValue,
                dailyFlow,
                lowStockBooks,
                recentTransactions
        );
    }

    @Transactional(readOnly = true)
    public PageResponse<InventoryLogResponse> getInventoryLogs(
            Long bookId,
            Instant fromDate,
            Instant toDate,
            Pageable pageable) {
        return PageResponse.from(
                inventoryLogRepository.searchLogs(bookId, fromDate, toDate, pageable)
                        .map(InventoryLogResponse::from));
    }
}
