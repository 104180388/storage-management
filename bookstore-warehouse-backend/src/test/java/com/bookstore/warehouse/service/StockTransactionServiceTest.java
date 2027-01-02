package com.bookstore.warehouse.service;

import com.bookstore.warehouse.dto.request.CreateTransactionRequest;
import com.bookstore.warehouse.dto.request.TransactionItemRequest;
import com.bookstore.warehouse.dto.response.TransactionResponse;
import com.bookstore.warehouse.entity.*;
import com.bookstore.warehouse.exception.InsufficientStockException;
import com.bookstore.warehouse.exception.InvalidBusinessOperationException;
import com.bookstore.warehouse.repository.*;
import com.bookstore.warehouse.validation.Isbn13Validator;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.math.BigDecimal;
import java.util.List;
import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class StockTransactionServiceTest {

    @Mock
    private StockTransactionRepository transactionRepository;
    @Mock
    private StockTransactionItemRepository transactionItemRepository;
    @Mock
    private BookRepository bookRepository;
    @Mock
    private SupplierRepository supplierRepository;
    @Mock
    private UserRepository userRepository;
    @Mock
    private InventoryLogRepository inventoryLogRepository;

    @InjectMocks
    private StockTransactionService service;

    private User manager;
    private Book book;

    @BeforeEach
    void setUp() {
        manager = new User("manager", "hash", "Manager", Role.ROLE_MANAGER, true);
        manager.setId(2L);

        Category category = new Category("Văn học", "CAT-VH", null);
        category.setId(1L);

        book = new Book();
        book.setId(10L);
        book.setIsbn13("9786041000018");
        book.setSku("BK-VH-001");
        book.setTitle("Cho Tôi Xin Một Vé Đi Tuổi Thơ");
        book.setAuthor("Nguyễn Nhật Ánh");
        book.setCategory(category);
        book.setShelfLocation("A1-01");
        book.setStockQuantity(5);
        book.setMinStockLevel(10);
        book.setUnitPrice(new BigDecimal("65000.00"));
    }

    @Test
    void approveOutbound_whenInsufficientStock_throwsConflictExceptionAndDoesNotSaveStock() {
        StockTransaction tx = new StockTransaction();
        tx.setId(100L);
        tx.setCode("OUT-20261229-TEST1");
        tx.setType(TransactionType.OUTBOUND);
        tx.setStatus(TransactionStatus.PENDING);
        tx.setCreatedBy(manager);

        StockTransactionItem item = new StockTransactionItem();
        item.setId(1L);
        item.setBook(book);
        item.setQuantity(8); // Available is 5
        item.setUnitCost(book.getUnitPrice());
        tx.addItem(item);

        when(userRepository.findByUsername("manager")).thenReturn(Optional.of(manager));
        when(transactionRepository.findByIdForUpdate(100L)).thenReturn(Optional.of(tx));
        when(bookRepository.findByIdForUpdate(10L)).thenReturn(Optional.of(book));

        assertThatThrownBy(() -> service.approveTransaction(100L, "manager"))
                .isInstanceOf(InsufficientStockException.class)
                .hasMessageContaining("9786041000018");

        assertThat(book.getStockQuantity()).isEqualTo(5);
        verify(bookRepository, never()).save(any());
        verify(inventoryLogRepository, never()).save(any());
    }

    @Test
    void approveTransaction_whenAlreadyCompleted_rejectsModification() {
        StockTransaction tx = new StockTransaction();
        tx.setId(101L);
        tx.setCode("IN-20261229-DONE");
        tx.setType(TransactionType.INBOUND);
        tx.setStatus(TransactionStatus.COMPLETED);

        when(userRepository.findByUsername("manager")).thenReturn(Optional.of(manager));
        when(transactionRepository.findByIdForUpdate(101L)).thenReturn(Optional.of(tx));

        assertThatThrownBy(() -> service.approveTransaction(101L, "manager"))
                .isInstanceOf(InvalidBusinessOperationException.class)
                .hasMessageContaining("PENDING");
    }

    @Test
    void cancelTransaction_whenAlreadyCancelled_rejectsModification() {
        StockTransaction tx = new StockTransaction();
        tx.setId(102L);
        tx.setStatus(TransactionStatus.CANCELLED);

        when(userRepository.findByUsername("manager")).thenReturn(Optional.of(manager));
        when(transactionRepository.findByIdForUpdate(102L)).thenReturn(Optional.of(tx));

        assertThatThrownBy(() -> service.cancelTransaction(102L, "manager", "Lý do hủy hợp lệ"))
                .isInstanceOf(InvalidBusinessOperationException.class)
                .hasMessageContaining("PENDING");
    }

    @Test
    void cancelTransaction_withRejectionReason_savesTrimmedReasonAndCompletedAt() {
        StockTransaction tx = new StockTransaction();
        tx.setId(103L);
        tx.setCode("IN-20261231-REJ1");
        tx.setType(TransactionType.INBOUND);
        tx.setStatus(TransactionStatus.PENDING);
        tx.setCreatedBy(manager);

        when(userRepository.findByUsername("manager")).thenReturn(Optional.of(manager));
        when(transactionRepository.findByIdForUpdate(103L)).thenReturn(Optional.of(tx));
        when(transactionRepository.save(any(StockTransaction.class))).thenAnswer(inv -> inv.getArgument(0));
        when(transactionRepository.findDetailById(103L)).thenReturn(Optional.of(tx));

        TransactionResponse res = service.cancelTransaction(103L, "manager", "  Sai đơn giá nhập từ NCC  ");

        assertThat(tx.getStatus()).isEqualTo(TransactionStatus.CANCELLED);
        assertThat(tx.getRejectionReason()).isEqualTo("Sai đơn giá nhập từ NCC");
        assertThat(tx.getApprovedBy()).isEqualTo(manager);
        assertThat(tx.getCompletedAt()).isNotNull();
        assertThat(res.rejectionReason()).isEqualTo("Sai đơn giá nhập từ NCC");
    }

    @Test
    void cancelTransaction_withBlankOrNullReason_throwsInvalidBusinessOperation() {
        assertThatThrownBy(() -> service.cancelTransaction(104L, "manager", "   "))
                .isInstanceOf(InvalidBusinessOperationException.class)
                .hasMessageContaining("Lý do từ chối / hủy phiếu");

        assertThatThrownBy(() -> service.cancelTransaction(104L, "manager", null))
                .isInstanceOf(InvalidBusinessOperationException.class)
                .hasMessageContaining("Lý do từ chối / hủy phiếu");

        verify(transactionRepository, never()).save(any());
    }

    @Test
    void createOutbound_whenQuantityExceedsCurrentStock_throwsInsufficientStockException() {
        when(userRepository.findByUsername("manager")).thenReturn(Optional.of(manager));
        when(bookRepository.findByIdForUpdate(10L)).thenReturn(Optional.of(book));

        CreateTransactionRequest request = new CreateTransactionRequest(
                TransactionType.OUTBOUND,
                null,
                OutboundReason.RETAIL_COUNTER,
                null,
                "Xuất vượt tồn ngay lúc tạo",
                List.of(new TransactionItemRequest(10L, 8, new BigDecimal("65000"), null, null))
        );

        assertThatThrownBy(() -> service.createTransaction(request, "manager"))
                .isInstanceOf(InsufficientStockException.class)
                .hasMessageContaining("9786041000018");

        verify(transactionRepository, never()).save(any());
    }

    @Test
    void createAndApproveAuditAdjustment_calculatesExactVarianceAndUpdatesStock() {
        // Test creation calculates variance = actual(3) - system(5) = -2
        java.util.concurrent.atomic.AtomicReference<StockTransaction> savedRef = new java.util.concurrent.atomic.AtomicReference<>();
        when(userRepository.findByUsername("manager")).thenReturn(Optional.of(manager));
        when(bookRepository.findByIdForUpdate(10L)).thenReturn(Optional.of(book));
        when(transactionRepository.save(any(StockTransaction.class))).thenAnswer(inv -> {
            StockTransaction saved = inv.getArgument(0);
            saved.setId(200L);
            savedRef.set(saved);
            return saved;
        });
        when(transactionRepository.findDetailById(200L)).thenAnswer(inv -> Optional.ofNullable(savedRef.get()));

        CreateTransactionRequest request = new CreateTransactionRequest(
                TransactionType.ADJUSTMENT,
                null,
                null,
                "Khu A1",
                "Kiểm kê phát hiện rách bìa",
                List.of(new TransactionItemRequest(10L, null, new BigDecimal("65000"), 3, "Hư hỏng"))
        );

        TransactionResponse created = service.createTransaction(request, "manager");

        StockTransaction savedTx = savedRef.get();
        assertThat(savedTx).isNotNull();
        assertThat(savedTx.getItems()).hasSize(1);
        assertThat(savedTx.getItems().get(0).getSystemQuantity()).isEqualTo(5);
        assertThat(savedTx.getItems().get(0).getActualQuantity()).isEqualTo(3);
        assertThat(savedTx.getItems().get(0).getQuantity()).isEqualTo(-2);
        assertThat(created.status()).isEqualTo(TransactionStatus.PENDING);

        // Now test approval updates stock to 3 and writes InventoryLog with -2
        when(transactionRepository.findByIdForUpdate(200L)).thenReturn(Optional.of(savedTx));
        when(bookRepository.findByIdForUpdate(10L)).thenReturn(Optional.of(book));
        when(bookRepository.save(any(Book.class))).thenAnswer(inv -> inv.getArgument(0));

        service.approveTransaction(200L, "manager");

        assertThat(book.getStockQuantity()).isEqualTo(3);
        assertThat(savedTx.getStatus()).isEqualTo(TransactionStatus.COMPLETED);

        ArgumentCaptor<InventoryLog> logCaptor = ArgumentCaptor.forClass(InventoryLog.class);
        verify(inventoryLogRepository).save(logCaptor.capture());
        InventoryLog log = logCaptor.getValue();
        assertThat(log.getChangeAmount()).isEqualTo(-2);
        assertThat(log.getQuantityBefore()).isEqualTo(5);
        assertThat(log.getQuantityAfter()).isEqualTo(3);
        assertThat(log.getNote()).contains("Hư hỏng");
    }

    @Test
    void approveAuditAdjustment_whenStockChangedSinceCreation_rejectsStaleSnapshot() {
        StockTransaction tx = new StockTransaction();
        tx.setId(201L);
        tx.setCode("AUD-20261230-STALE");
        tx.setType(TransactionType.ADJUSTMENT);
        tx.setStatus(TransactionStatus.PENDING);
        tx.setCreatedBy(manager);

        StockTransactionItem item = new StockTransactionItem();
        item.setId(2L);
        item.setBook(book);
        item.setSystemQuantity(5); // Snapshot at creation was 5
        item.setActualQuantity(3);
        item.setQuantity(-2);
        item.setVarianceReason("Hư hỏng");
        tx.addItem(item);

        // Simulate intermediate inbound changing stock from 5 -> 25 before audit approval
        book.setStockQuantity(25);

        when(userRepository.findByUsername("manager")).thenReturn(Optional.of(manager));
        when(transactionRepository.findByIdForUpdate(201L)).thenReturn(Optional.of(tx));
        when(bookRepository.findByIdForUpdate(10L)).thenReturn(Optional.of(book));

        assertThatThrownBy(() -> service.approveTransaction(201L, "manager"))
                .isInstanceOf(InvalidBusinessOperationException.class)
                .hasMessageContaining("đã thay đổi kể từ lúc lập phiếu kiểm kê");

        assertThat(book.getStockQuantity()).isEqualTo(25);
        verify(bookRepository, never()).save(any());
        verify(inventoryLogRepository, never()).save(any());
    }

    @Test
    void approveInbound_updatesWeightedAverageUnitPrice() {
        // Existing stock: 5 units @ 65,000 = 325,000
        // Inbound: 5 units @ 85,000 = 425,000 -> Total 10 units @ 75,000.00
        StockTransaction tx = new StockTransaction();
        tx.setId(202L);
        tx.setCode("IN-20261230-MAC");
        tx.setType(TransactionType.INBOUND);
        tx.setStatus(TransactionStatus.PENDING);
        tx.setCreatedBy(manager);

        StockTransactionItem item = new StockTransactionItem();
        item.setId(3L);
        item.setBook(book);
        item.setQuantity(5);
        item.setUnitCost(new BigDecimal("85000.00"));
        tx.addItem(item);

        when(userRepository.findByUsername("manager")).thenReturn(Optional.of(manager));
        when(transactionRepository.findByIdForUpdate(202L)).thenReturn(Optional.of(tx));
        when(bookRepository.findByIdForUpdate(10L)).thenReturn(Optional.of(book));
        when(bookRepository.save(any(Book.class))).thenAnswer(inv -> inv.getArgument(0));
        when(transactionRepository.findDetailById(202L)).thenReturn(Optional.of(tx));

        service.approveTransaction(202L, "manager");

        assertThat(book.getStockQuantity()).isEqualTo(10);
        assertThat(book.getUnitPrice()).isEqualByComparingTo("75000.00");
    }

    @Test
    void approveInbound_whenStockOverflowsInt_throwsInvalidBusinessOperation() {
        book.setStockQuantity(Integer.MAX_VALUE - 2);
        StockTransaction tx = new StockTransaction();
        tx.setId(203L);
        tx.setCode("IN-20261230-OVF");
        tx.setType(TransactionType.INBOUND);
        tx.setStatus(TransactionStatus.PENDING);
        tx.setCreatedBy(manager);

        StockTransactionItem item = new StockTransactionItem();
        item.setId(4L);
        item.setBook(book);
        item.setQuantity(10);
        item.setUnitCost(new BigDecimal("65000.00"));
        tx.addItem(item);

        when(userRepository.findByUsername("manager")).thenReturn(Optional.of(manager));
        when(transactionRepository.findByIdForUpdate(203L)).thenReturn(Optional.of(tx));
        when(bookRepository.findByIdForUpdate(10L)).thenReturn(Optional.of(book));

        assertThatThrownBy(() -> service.approveTransaction(203L, "manager"))
                .isInstanceOf(InvalidBusinessOperationException.class)
                .hasMessageContaining("vượt quá giới hạn cho phép");

        verify(bookRepository, never()).save(any());
        verify(inventoryLogRepository, never()).save(any());
    }

    @Test
    void approveOutbound_writesVietnameseReasonInInventoryLogNote() {
        StockTransaction tx = new StockTransaction();
        tx.setId(204L);
        tx.setCode("OUT-20261230-VN1");
        tx.setType(TransactionType.OUTBOUND);
        tx.setOutboundReason(OutboundReason.ONLINE_ORDER);
        tx.setStatus(TransactionStatus.PENDING);
        tx.setCreatedBy(manager);

        StockTransactionItem item = new StockTransactionItem();
        item.setId(5L);
        item.setBook(book);
        item.setQuantity(2);
        item.setUnitCost(book.getUnitPrice());
        tx.addItem(item);

        when(userRepository.findByUsername("manager")).thenReturn(Optional.of(manager));
        when(transactionRepository.findByIdForUpdate(204L)).thenReturn(Optional.of(tx));
        when(bookRepository.findByIdForUpdate(10L)).thenReturn(Optional.of(book));
        when(bookRepository.save(any(Book.class))).thenAnswer(inv -> inv.getArgument(0));
        when(transactionRepository.findDetailById(204L)).thenReturn(Optional.of(tx));

        service.approveTransaction(204L, "manager");

        ArgumentCaptor<InventoryLog> logCaptor = ArgumentCaptor.forClass(InventoryLog.class);
        verify(inventoryLogRepository).save(logCaptor.capture());
        assertThat(logCaptor.getValue().getNote()).contains("Xuất đơn hàng online");
        assertThat(logCaptor.getValue().getNote()).doesNotContain("ONLINE_ORDER");
    }

    @Test
    void createAdjustment_whenVarianceNonZeroWithoutReason_throwsInvalidBusinessOperation() {
        when(userRepository.findByUsername("manager")).thenReturn(Optional.of(manager));
        when(bookRepository.findByIdForUpdate(10L)).thenReturn(Optional.of(book));

        CreateTransactionRequest request = new CreateTransactionRequest(
                TransactionType.ADJUSTMENT,
                null,
                null,
                "Khu A1",
                "Kiểm kê thiếu lý do",
                List.of(new TransactionItemRequest(10L, null, new BigDecimal("65000"), 3, "   "))
        );

        assertThatThrownBy(() -> service.createTransaction(request, "manager"))
                .isInstanceOf(InvalidBusinessOperationException.class)
                .hasMessageContaining("lý do chênh lệch");
        verify(transactionRepository, never()).save(any());
    }

    @Test
    void createOutbound_withSupplierAndNonReturnReason_throwsInvalidBusinessOperation() {
        when(userRepository.findByUsername("manager")).thenReturn(Optional.of(manager));

        CreateTransactionRequest request = new CreateTransactionRequest(
                TransactionType.OUTBOUND,
                1L,
                OutboundReason.RETAIL_COUNTER,
                null,
                "Xuất quầy bán lẻ gắn nhầm NCC",
                List.of(new TransactionItemRequest(10L, 1, new BigDecimal("65000"), null, null))
        );

        assertThatThrownBy(() -> service.createTransaction(request, "manager"))
                .isInstanceOf(InvalidBusinessOperationException.class)
                .hasMessageContaining("trả hàng lỗi về nhà cung cấp");
        verify(transactionRepository, never()).save(any());
    }

    @Test
    void isbn13Validator_acceptsValidAndRejectsInvalidCheckDigits() {
        Isbn13Validator validator = new Isbn13Validator();
        assertThat(validator.isValid("9786041000018", null)).isTrue();
        assertThat(validator.isValid("978-0-13-235088-4", null)).isTrue();
        assertThat(validator.isValid("9786041000019", null)).isFalse(); // wrong check digit
        assertThat(validator.isValid("1234567890123", null)).isFalse(); // invalid prefix
        assertThat(validator.isValid("978123", null)).isFalse(); // wrong length
    }
}
