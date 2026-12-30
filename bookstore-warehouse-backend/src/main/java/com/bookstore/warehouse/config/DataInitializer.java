package com.bookstore.warehouse.config;

import com.bookstore.warehouse.entity.*;
import com.bookstore.warehouse.repository.*;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.List;

@Component
public class DataInitializer implements ApplicationRunner {

    private final UserRepository userRepository;
    private final BookRepository bookRepository;
    private final SupplierRepository supplierRepository;
    private final StockTransactionRepository transactionRepository;
    private final InventoryLogRepository inventoryLogRepository;
    private final PasswordEncoder passwordEncoder;

    public DataInitializer(
            UserRepository userRepository,
            BookRepository bookRepository,
            SupplierRepository supplierRepository,
            StockTransactionRepository transactionRepository,
            InventoryLogRepository inventoryLogRepository,
            PasswordEncoder passwordEncoder) {
        this.userRepository = userRepository;
        this.bookRepository = bookRepository;
        this.supplierRepository = supplierRepository;
        this.transactionRepository = transactionRepository;
        this.inventoryLogRepository = inventoryLogRepository;
        this.passwordEncoder = passwordEncoder;
    }

    @Override
    @Transactional
    public void run(ApplicationArguments args) {
        User admin = ensureUser("admin", "admin123", "Quản trị viên Hệ thống", Role.ROLE_ADMIN);
        User manager = ensureUser("manager", "manager123", "Trần Minh Quản (Trưởng kho)", Role.ROLE_MANAGER);
        User staff = ensureUser("staff", "staff123", "Nguyễn Lan Anh (Nhân viên kho)", Role.ROLE_STAFF);

        if (transactionRepository.count() == 0) {
            seedSampleTransactions(admin, manager, staff);
        }
    }

    private User ensureUser(String username, String rawPassword, String fullName, Role role) {
        return userRepository.findByUsername(username).orElseGet(() ->
                userRepository.save(new User(username, passwordEncoder.encode(rawPassword), fullName, role, true)));
    }

    private void seedSampleTransactions(User admin, User manager, User staff) {
        List<Book> books = bookRepository.findAll(org.springframework.data.domain.Sort.by("id"));
        List<Supplier> suppliers = supplierRepository.findAll(org.springframework.data.domain.Sort.by("id"));
        if (books.size() < 9 || suppliers.isEmpty()) {
            return;
        }

        Instant now = Instant.now();

        // 1. Sample COMPLETED Inbound transaction (5 days ago)
        Instant inboundCompletedAt = now.minus(5, ChronoUnit.DAYS);
        StockTransaction inbound1 = new StockTransaction();
        inbound1.setCode("IN-20261224-0001");
        inbound1.setType(TransactionType.INBOUND);
        inbound1.setStatus(TransactionStatus.COMPLETED);
        inbound1.setSupplier(suppliers.get(0));
        inbound1.setCreatedBy(staff);
        inbound1.setApprovedBy(manager);
        inbound1.setNote("Nhập bổ sung sách bán chạy cuối năm từ Fahasa");
        inbound1.setCreatedAt(inboundCompletedAt.minus(2, ChronoUnit.HOURS));
        inbound1.setCompletedAt(inboundCompletedAt);

        StockTransactionItem inItem1 = new StockTransactionItem();
        inItem1.setBook(books.get(0));
        inItem1.setQuantity(30);
        inItem1.setUnitCost(books.get(0).getUnitPrice());
        inbound1.addItem(inItem1);

        StockTransactionItem inItem2 = new StockTransactionItem();
        inItem2.setBook(books.get(2));
        inItem2.setQuantity(40);
        inItem2.setUnitCost(books.get(2).getUnitPrice());
        inbound1.addItem(inItem2);

        inbound1 = transactionRepository.save(inbound1);
        saveLog(books.get(0), inbound1, 30, 12, 42, manager, "Nhập kho theo phiếu IN-20261224-0001", inboundCompletedAt);
        saveLog(books.get(2), inbound1, 40, 15, 55, manager, "Nhập kho theo phiếu IN-20261224-0001", inboundCompletedAt);

        // 2. Sample COMPLETED Outbound transaction (2 days ago)
        Instant outboundCompletedAt = now.minus(2, ChronoUnit.DAYS);
        StockTransaction outbound1 = new StockTransaction();
        outbound1.setCode("OUT-20261227-0001");
        outbound1.setType(TransactionType.OUTBOUND);
        outbound1.setStatus(TransactionStatus.COMPLETED);
        outbound1.setOutboundReason(OutboundReason.RETAIL_COUNTER);
        outbound1.setCreatedBy(staff);
        outbound1.setApprovedBy(manager);
        outbound1.setNote("Xuất sách bổ sung quầy bán lẻ tầng 1");
        outbound1.setCreatedAt(outboundCompletedAt.minus(1, ChronoUnit.HOURS));
        outbound1.setCompletedAt(outboundCompletedAt);

        StockTransactionItem outItem1 = new StockTransactionItem();
        outItem1.setBook(books.get(1));
        outItem1.setQuantity(10);
        outItem1.setUnitCost(books.get(1).getUnitPrice());
        outbound1.addItem(outItem1);

        StockTransactionItem outItem2 = new StockTransactionItem();
        outItem2.setBook(books.get(5));
        outItem2.setQuantity(6);
        outItem2.setUnitCost(books.get(5).getUnitPrice());
        outbound1.addItem(outItem2);

        outbound1 = transactionRepository.save(outbound1);
        saveLog(books.get(1), outbound1, -10, 18, 8, manager, "Xuất quầy bán lẻ theo phiếu OUT-20261227-0001", outboundCompletedAt);
        saveLog(books.get(5), outbound1, -6, 12, 6, manager, "Xuất quầy bán lẻ theo phiếu OUT-20261227-0001", outboundCompletedAt);

        // 3. Sample PENDING Inbound transaction (waiting for manager approval)
        StockTransaction pendingInbound = new StockTransaction();
        pendingInbound.setCode("IN-20261229-0001");
        pendingInbound.setType(TransactionType.INBOUND);
        pendingInbound.setStatus(TransactionStatus.PENDING);
        pendingInbound.setSupplier(suppliers.get(Math.min(1, suppliers.size() - 1)));
        pendingInbound.setCreatedBy(staff);
        pendingInbound.setNote("Đề xuất nhập bổ sung đầu sách dưới ngưỡng tồn kho tối thiểu");
        pendingInbound.setCreatedAt(now.minus(1, ChronoUnit.DAYS));

        StockTransactionItem pItem1 = new StockTransactionItem();
        pItem1.setBook(books.get(1));
        pItem1.setQuantity(25);
        pItem1.setUnitCost(books.get(1).getUnitPrice());
        pendingInbound.addItem(pItem1);

        StockTransactionItem pItem2 = new StockTransactionItem();
        pItem2.setBook(books.get(8));
        pItem2.setQuantity(20);
        pItem2.setUnitCost(new BigDecimal("112000.00"));
        pendingInbound.addItem(pItem2);

        transactionRepository.save(pendingInbound);

        // 4. Sample PENDING Outbound transaction
        StockTransaction pendingOutbound = new StockTransaction();
        pendingOutbound.setCode("OUT-20261229-0002");
        pendingOutbound.setType(TransactionType.OUTBOUND);
        pendingOutbound.setStatus(TransactionStatus.PENDING);
        pendingOutbound.setOutboundReason(OutboundReason.ONLINE_ORDER);
        pendingOutbound.setCreatedBy(staff);
        pendingOutbound.setNote("Xuất gom đơn hàng thương mại điện tử buổi sáng");
        pendingOutbound.setCreatedAt(now.minus(6, ChronoUnit.HOURS));

        StockTransactionItem poItem = new StockTransactionItem();
        poItem.setBook(books.get(7));
        poItem.setQuantity(5);
        poItem.setUnitCost(books.get(7).getUnitPrice());
        pendingOutbound.addItem(poItem);

        transactionRepository.save(pendingOutbound);

        // Ensure admin is referenced cleanly
        if (admin.getId() == null) {
            throw new IllegalStateException("Admin user initialization failed");
        }
    }

    private void saveLog(Book book, StockTransaction tx, int change, int before, int after, User performer, String note, Instant createdAt) {
        InventoryLog log = new InventoryLog();
        log.setBook(book);
        log.setTransaction(tx);
        log.setChangeAmount(change);
        log.setQuantityBefore(before);
        log.setQuantityAfter(after);
        log.setPerformedBy(performer);
        log.setNote(note);
        log.setCreatedAt(createdAt);
        inventoryLogRepository.save(log);
    }
}
