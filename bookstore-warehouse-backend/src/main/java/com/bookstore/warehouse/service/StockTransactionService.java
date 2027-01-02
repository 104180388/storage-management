package com.bookstore.warehouse.service;

import com.bookstore.warehouse.dto.request.CreateTransactionRequest;
import com.bookstore.warehouse.dto.request.TransactionItemRequest;
import com.bookstore.warehouse.dto.response.ApprovalSummaryResponse;
import com.bookstore.warehouse.dto.response.PageResponse;
import com.bookstore.warehouse.dto.response.TransactionResponse;
import com.bookstore.warehouse.entity.*;
import com.bookstore.warehouse.exception.InsufficientStockException;
import com.bookstore.warehouse.exception.InvalidBusinessOperationException;
import com.bookstore.warehouse.exception.ResourceNotFoundException;
import com.bookstore.warehouse.repository.*;
import com.bookstore.warehouse.util.SqlLikeUtils;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.util.*;

@Service
public class StockTransactionService {

    private static final DateTimeFormatter CODE_DATE_FMT = DateTimeFormatter.ofPattern("yyyyMMdd");
    private static final ZoneId VN_ZONE = ZoneId.of("Asia/Ho_Chi_Minh");

    private final StockTransactionRepository transactionRepository;
    private final StockTransactionItemRepository transactionItemRepository;
    private final BookRepository bookRepository;
    private final SupplierRepository supplierRepository;
    private final UserRepository userRepository;
    private final InventoryLogRepository inventoryLogRepository;

    public StockTransactionService(
            StockTransactionRepository transactionRepository,
            StockTransactionItemRepository transactionItemRepository,
            BookRepository bookRepository,
            SupplierRepository supplierRepository,
            UserRepository userRepository,
            InventoryLogRepository inventoryLogRepository) {
        this.transactionRepository = transactionRepository;
        this.transactionItemRepository = transactionItemRepository;
        this.bookRepository = bookRepository;
        this.supplierRepository = supplierRepository;
        this.userRepository = userRepository;
        this.inventoryLogRepository = inventoryLogRepository;
    }

    @Transactional(readOnly = true)
    public PageResponse<TransactionResponse> searchTransactions(
            TransactionType type,
            TransactionStatus status,
            String keyword,
            Instant fromDate,
            Instant toDate,
            Pageable pageable) {
        return searchTransactions(type, status, false, null, null, keyword, fromDate, toDate, false, pageable);
    }

    @Transactional(readOnly = true)
    public PageResponse<TransactionResponse> searchTransactions(
            TransactionType type,
            TransactionStatus status,
            boolean decidedOnly,
            String createdByUsername,
            String approvedByUsername,
            String keyword,
            Instant fromDate,
            Instant toDate,
            boolean useCompletedDate,
            Pageable pageable) {
        Page<StockTransaction> page = transactionRepository.searchTransactions(
                type,
                status,
                decidedOnly,
                createdByUsername,
                approvedByUsername,
                SqlLikeUtils.escape(keyword),
                fromDate,
                toDate,
                useCompletedDate,
                pageable);

        List<Long> txIds = page.getContent().stream().map(StockTransaction::getId).toList();
        Map<Long, Object[]> summaryMap = new HashMap<>();
        if (!txIds.isEmpty()) {
            for (Object[] row : transactionItemRepository.summarizeByTransactionIds(txIds)) {
                summaryMap.put(((Number) row[0]).longValue(), row);
            }
        }

        Page<TransactionResponse> mapped = page.map(tx -> {
            Object[] summary = summaryMap.get(tx.getId());
            int totalItems = summary != null ? ((Number) summary[1]).intValue() : 0;
            long totalQty = summary != null ? ((Number) summary[2]).longValue() : 0L;
            BigDecimal totalAmount = summary != null && summary[3] != null
                    ? (summary[3] instanceof BigDecimal bd ? bd : new BigDecimal(summary[3].toString()))
                    : BigDecimal.ZERO;
            return TransactionResponse.summary(tx, totalItems, totalQty, totalAmount);
        });
        return PageResponse.from(mapped);
    }

    @Transactional(readOnly = true)
    public ApprovalSummaryResponse getApprovalSummary(String username, boolean isManagerOrAdmin) {
        long myPending = transactionRepository.countByCreatedByUsernameAndStatus(username, TransactionStatus.PENDING);
        long myCompleted = transactionRepository.countByCreatedByUsernameAndStatus(username, TransactionStatus.COMPLETED);
        long myCancelled = transactionRepository.countByCreatedByUsernameAndStatus(username, TransactionStatus.CANCELLED);

        if (!isManagerOrAdmin) {
            return new ApprovalSummaryResponse(
                    0L, 0L, 0L, 0L,
                    0L, 0L,
                    myPending, myCompleted, myCancelled,
                    0L, 0L
            );
        }

        long pendingInbound = transactionRepository.countByTypeAndStatus(TransactionType.INBOUND, TransactionStatus.PENDING);
        long pendingOutbound = transactionRepository.countByTypeAndStatus(TransactionType.OUTBOUND, TransactionStatus.PENDING);
        long pendingAdjustment = transactionRepository.countByTypeAndStatus(TransactionType.ADJUSTMENT, TransactionStatus.PENDING);
        long pendingTotal = pendingInbound + pendingOutbound + pendingAdjustment;
        long completedTotal = transactionRepository.countByStatus(TransactionStatus.COMPLETED);
        long cancelledTotal = transactionRepository.countByStatus(TransactionStatus.CANCELLED);
        long decidedByMeCompleted = transactionRepository.countByApprovedByUsernameAndStatus(username, TransactionStatus.COMPLETED);
        long decidedByMeCancelled = transactionRepository.countByApprovedByUsernameAndStatus(username, TransactionStatus.CANCELLED);

        return new ApprovalSummaryResponse(
                pendingTotal,
                pendingInbound,
                pendingOutbound,
                pendingAdjustment,
                completedTotal,
                cancelledTotal,
                myPending,
                myCompleted,
                myCancelled,
                decidedByMeCompleted,
                decidedByMeCancelled
        );
    }

    @Transactional(readOnly = true)
    public List<TransactionResponse> getMyDecidedTransactions(String username, int limit) {
        int safeLimit = Math.min(Math.max(limit, 1), 50);
        List<StockTransaction> transactions = transactionRepository.findDecidedByCreatorUsername(
                username, PageRequest.of(0, safeLimit));
        return mapTransactionSummaries(transactions);
    }

    private List<TransactionResponse> mapTransactionSummaries(List<StockTransaction> transactions) {
        if (transactions.isEmpty()) {
            return List.of();
        }
        List<Long> txIds = transactions.stream().map(StockTransaction::getId).toList();
        Map<Long, Object[]> summaryMap = new HashMap<>();
        for (Object[] row : transactionItemRepository.summarizeByTransactionIds(txIds)) {
            summaryMap.put(((Number) row[0]).longValue(), row);
        }
        return transactions.stream().map(tx -> {
            Object[] summary = summaryMap.get(tx.getId());
            int totalItems = summary != null ? ((Number) summary[1]).intValue() : 0;
            long totalQty = summary != null ? ((Number) summary[2]).longValue() : 0L;
            BigDecimal totalAmount = summary != null && summary[3] != null
                    ? (summary[3] instanceof BigDecimal bd ? bd : new BigDecimal(summary[3].toString()))
                    : BigDecimal.ZERO;
            return TransactionResponse.summary(tx, totalItems, totalQty, totalAmount);
        }).toList();
    }

    @Transactional(readOnly = true)
    public TransactionResponse getTransactionDetail(Long id) {
        StockTransaction tx = transactionRepository.findDetailById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy phiếu kho ID=" + id));
        return TransactionResponse.from(tx, true);
    }

    @Transactional(rollbackFor = Exception.class)
    public TransactionResponse createTransaction(CreateTransactionRequest request, String creatorUsername) {
        User creator = userRepository.findByUsername(creatorUsername)
                .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy người dùng: " + creatorUsername));

        Set<Long> seenBookIds = new HashSet<>();
        for (TransactionItemRequest itemReq : request.items()) {
            if (!seenBookIds.add(itemReq.bookId())) {
                throw new InvalidBusinessOperationException(
                        "Đầu sách ID=" + itemReq.bookId() + " bị trùng lặp trong cùng một phiếu. Vui lòng gộp số lượng.");
            }
        }

        OutboundReason resolvedOutboundReason = request.type() == TransactionType.OUTBOUND
                ? (request.outboundReason() != null ? request.outboundReason() : OutboundReason.RETAIL_COUNTER)
                : null;

        Supplier supplier = null;
        if (request.type() == TransactionType.INBOUND) {
            if (request.supplierId() == null) {
                throw new InvalidBusinessOperationException("Phiếu nhập kho bắt buộc phải chọn nhà cung cấp");
            }
            supplier = supplierRepository.findById(request.supplierId())
                    .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy nhà cung cấp ID=" + request.supplierId()));
        } else if (request.type() == TransactionType.ADJUSTMENT) {
            if (request.supplierId() != null) {
                throw new InvalidBusinessOperationException("Phiếu kiểm kê không được gắn nhà cung cấp");
            }
        } else if (request.supplierId() != null) {
            if (resolvedOutboundReason != OutboundReason.RETURN_DEFECTIVE) {
                throw new InvalidBusinessOperationException(
                        "Chỉ phiếu xuất trả hàng lỗi về nhà cung cấp mới được gắn Nhà cung cấp");
            }
            supplier = supplierRepository.findById(request.supplierId())
                    .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy nhà cung cấp ID=" + request.supplierId()));
        }

        StockTransaction tx = new StockTransaction();
        tx.setCode(generateTransactionCode(request.type()));
        tx.setType(request.type());
        tx.setStatus(TransactionStatus.PENDING);
        tx.setSupplier(supplier);
        tx.setOutboundReason(resolvedOutboundReason);
        tx.setAuditScope(request.type() == TransactionType.ADJUSTMENT
                ? (trimToNull(request.auditScope()) != null ? request.auditScope().trim() : "Toàn kho")
                : null);
        tx.setCreatedBy(creator);
        tx.setNote(trimToNull(request.note()));

        // Lock distinct books in ascending ID order to serialize against concurrent softDeleteBook
        // and stay deadlock-free with approveTransaction.
        List<Long> sortedBookIds = seenBookIds.stream().sorted().toList();
        Map<Long, Book> lockedBooks = new HashMap<>(sortedBookIds.size());
        for (Long bookId : sortedBookIds) {
            Book lockedBook = bookRepository.findByIdForUpdate(bookId)
                    .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy đầu sách ID=" + bookId));
            lockedBooks.put(bookId, lockedBook);
        }

        for (TransactionItemRequest itemReq : request.items()) {
            Book book = lockedBooks.get(itemReq.bookId());

            StockTransactionItem item = new StockTransactionItem();
            item.setBook(book);
            BigDecimal cost = itemReq.unitCost() != null ? itemReq.unitCost() : book.getUnitPrice();
            item.setUnitCost(cost);

            if (request.type() == TransactionType.ADJUSTMENT) {
                if (itemReq.actualQuantity() == null || itemReq.actualQuantity() < 0) {
                    throw new InvalidBusinessOperationException(
                            "Phiếu kiểm kê phải nhập số lượng đếm thực tế >= 0 cho sách: " + book.getTitle());
                }
                int systemQty = book.getStockQuantity();
                int actualQty = itemReq.actualQuantity();
                int variance = actualQty - systemQty;
                String reason = trimToNull(itemReq.varianceReason());
                if (variance != 0 && reason == null) {
                    throw new InvalidBusinessOperationException(
                            "Vui lòng nhập lý do chênh lệch cho sách '" + book.getTitle() + "'");
                }
                item.setSystemQuantity(systemQty);
                item.setActualQuantity(actualQty);
                item.setQuantity(variance);
                item.setVarianceReason(reason);
            } else {
                if (itemReq.quantity() == null || itemReq.quantity() <= 0) {
                    throw new InvalidBusinessOperationException(
                            "Số lượng nhập/xuất phải lớn hơn 0 cho sách: " + book.getTitle());
                }
                if (request.type() == TransactionType.OUTBOUND && book.getStockQuantity() < itemReq.quantity()) {
                    throw new InsufficientStockException(
                            book.getIsbn13(),
                            book.getSku(),
                            book.getTitle(),
                            book.getStockQuantity(),
                            itemReq.quantity());
                }
                item.setQuantity(itemReq.quantity());
            }
            tx.addItem(item);
        }

        StockTransaction saved = transactionRepository.save(tx);
        return getTransactionDetail(saved.getId());
    }

    /**
     * Approves a PENDING stock transaction within a single ACID transaction.
     * Uses PESSIMISTIC_WRITE row locks in ascending book_id order to prevent race conditions
     * (negative stock) and cross-thread deadlocks.
     */
    @Transactional(rollbackFor = Exception.class)
    public TransactionResponse approveTransaction(Long transactionId, String approverUsername) {
        User approver = userRepository.findByUsername(approverUsername)
                .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy người dùng: " + approverUsername));

        StockTransaction tx = transactionRepository.findByIdForUpdate(transactionId)
                .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy phiếu kho ID=" + transactionId));

        if (tx.getStatus() != TransactionStatus.PENDING) {
            throw new InvalidBusinessOperationException(
                    "Chỉ có thể duyệt phiếu đang ở trạng thái PENDING (hiện tại: " + tx.getStatus() + ")");
        }

        // Sort items by book_id ascending before acquiring PESSIMISTIC_WRITE locks to eliminate deadlock risk
        List<StockTransactionItem> sortedItems = tx.getItems().stream()
                .sorted(Comparator.comparing(i -> i.getBook().getId()))
                .toList();

        if (sortedItems.isEmpty()) {
            throw new InvalidBusinessOperationException("Phiếu kho không có dòng sản phẩm nào để duyệt");
        }

        for (StockTransactionItem item : sortedItems) {
            Book lockedBook = bookRepository.findByIdForUpdate(item.getBook().getId())
                    .orElseThrow(() -> new ResourceNotFoundException(
                            "Đầu sách ID=" + item.getBook().getId() + " không tồn tại hoặc đã bị xóa"));

            int qtyBefore = lockedBook.getStockQuantity();
            int changeAmount;
            int qtyAfter;
            String logNote;

            switch (tx.getType()) {
                case INBOUND -> {
                    changeAmount = item.getQuantity();
                    try {
                        qtyAfter = Math.addExact(qtyBefore, changeAmount);
                    } catch (ArithmeticException ex) {
                        throw new InvalidBusinessOperationException(
                                "Số lượng tồn kho sau giao dịch vượt quá giới hạn cho phép");
                    }
                    if (item.getUnitCost() != null && item.getUnitCost().compareTo(BigDecimal.ZERO) > 0 && changeAmount > 0) {
                        BigDecimal currentPrice = lockedBook.getUnitPrice() != null ? lockedBook.getUnitPrice() : BigDecimal.ZERO;
                        BigDecimal newUnitPrice;
                        if (qtyBefore <= 0) {
                            newUnitPrice = item.getUnitCost().setScale(2, RoundingMode.HALF_UP);
                        } else {
                            BigDecimal existingValue = currentPrice.multiply(BigDecimal.valueOf(qtyBefore));
                            BigDecimal inboundValue = item.getUnitCost().multiply(BigDecimal.valueOf(changeAmount));
                            newUnitPrice = existingValue.add(inboundValue)
                                    .divide(BigDecimal.valueOf(qtyAfter), 2, RoundingMode.HALF_UP);
                        }
                        lockedBook.setUnitPrice(newUnitPrice);
                    }
                    logNote = "Nhập kho phiếu " + tx.getCode();
                }
                case OUTBOUND -> {
                    int requested = item.getQuantity();
                    if (qtyBefore < requested) {
                        throw new InsufficientStockException(
                                lockedBook.getIsbn13(),
                                lockedBook.getSku(),
                                lockedBook.getTitle(),
                                qtyBefore,
                                requested);
                    }
                    changeAmount = -requested;
                    try {
                        qtyAfter = Math.addExact(qtyBefore, changeAmount);
                    } catch (ArithmeticException ex) {
                        throw new InvalidBusinessOperationException(
                                "Số lượng tồn kho sau giao dịch vượt quá giới hạn cho phép");
                    }
                    logNote = "Xuất kho (" + formatOutboundReason(tx.getOutboundReason())
                            + ") phiếu " + tx.getCode();
                }
                case ADJUSTMENT -> {
                    if (item.getSystemQuantity() != null && !item.getSystemQuantity().equals(qtyBefore)) {
                        throw new InvalidBusinessOperationException(
                                "Tồn kho hệ thống của sách \"" + lockedBook.getTitle()
                                        + "\" đã thay đổi kể từ lúc lập phiếu kiểm kê (lúc lập: "
                                        + item.getSystemQuantity() + ", hiện tại: " + qtyBefore
                                        + "). Vui lòng hủy phiếu và lập biên bản kiểm đếm lại.");
                    }
                    int actualQty = item.getActualQuantity() != null ? item.getActualQuantity() : qtyBefore;
                    if (actualQty < 0) {
                        throw new InvalidBusinessOperationException("Số lượng thực tế kiểm kê không được âm");
                    }
                    try {
                        changeAmount = Math.subtractExact(actualQty, qtyBefore);
                        qtyAfter = Math.addExact(qtyBefore, changeAmount);
                    } catch (ArithmeticException ex) {
                        throw new InvalidBusinessOperationException(
                                "Số lượng tồn kho sau giao dịch vượt quá giới hạn cho phép");
                    }
                    item.setSystemQuantity(qtyBefore);
                    item.setQuantity(changeAmount);
                    String reason = item.getVarianceReason() != null ? " - Lý do: " + item.getVarianceReason() : "";
                    logNote = "Kiểm kê điều chỉnh phiếu " + tx.getCode() + reason;
                }
                default -> throw new InvalidBusinessOperationException("Loại phiếu không được hỗ trợ");
            }

            lockedBook.setStockQuantity(qtyAfter);
            bookRepository.save(lockedBook);

            InventoryLog log = new InventoryLog();
            log.setBook(lockedBook);
            log.setTransaction(tx);
            log.setChangeAmount(changeAmount);
            log.setQuantityBefore(qtyBefore);
            log.setQuantityAfter(qtyAfter);
            log.setPerformedBy(approver);
            log.setNote(truncate(logNote, 500));
            inventoryLogRepository.save(log);
        }

        tx.setStatus(TransactionStatus.COMPLETED);
        tx.setApprovedBy(approver);
        tx.setCompletedAt(Instant.now());
        transactionRepository.save(tx);

        return getTransactionDetail(tx.getId());
    }

    @Transactional(rollbackFor = Exception.class)
    public TransactionResponse cancelTransaction(Long transactionId, String actorUsername, String rejectionReason) {
        String cleanedReason = trimToNull(rejectionReason);
        if (cleanedReason == null) {
            throw new InvalidBusinessOperationException("Lý do từ chối / hủy phiếu không được để trống");
        }

        User actor = userRepository.findByUsername(actorUsername)
                .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy người dùng: " + actorUsername));

        StockTransaction tx = transactionRepository.findByIdForUpdate(transactionId)
                .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy phiếu kho ID=" + transactionId));

        if (tx.getStatus() != TransactionStatus.PENDING) {
            throw new InvalidBusinessOperationException(
                    "Chỉ có thể hủy phiếu đang ở trạng thái PENDING (hiện tại: " + tx.getStatus() + ")");
        }

        tx.setRejectionReason(truncate(cleanedReason, 500));
        tx.setStatus(TransactionStatus.CANCELLED);
        tx.setApprovedBy(actor);
        tx.setCompletedAt(Instant.now());
        transactionRepository.save(tx);

        return getTransactionDetail(tx.getId());
    }

    private String generateTransactionCode(TransactionType type) {
        String prefix = switch (type) {
            case INBOUND -> "IN";
            case OUTBOUND -> "OUT";
            case ADJUSTMENT -> "AUD";
        };
        String datePart = LocalDate.now(VN_ZONE).format(CODE_DATE_FMT);
        String randomSuffix = UUID.randomUUID().toString().substring(0, 6).toUpperCase();
        return prefix + "-" + datePart + "-" + randomSuffix;
    }

    private String formatOutboundReason(OutboundReason reason) {
        if (reason == null) {
            return "Xuất kho";
        }
        return switch (reason) {
            case RETAIL_COUNTER -> "Xuất quầy bán lẻ";
            case WHOLESALE_ORDER -> "Xuất bán sỉ";
            case ONLINE_ORDER -> "Xuất đơn hàng online";
            case RETURN_DEFECTIVE -> "Trả hàng lỗi về NCC";
            case OTHER -> "Xuất hủy / thanh lý";
        };
    }

    private String trimToNull(String value) {
        return (value == null || value.isBlank()) ? null : value.trim();
    }

    private String truncate(String value, int maxLength) {
        if (value == null || value.length() <= maxLength) {
            return value;
        }
        return value.substring(0, maxLength);
    }
}
