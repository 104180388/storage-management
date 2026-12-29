package com.bookstore.warehouse.integration;

import com.bookstore.warehouse.dto.request.CreateTransactionRequest;
import com.bookstore.warehouse.dto.request.TransactionItemRequest;
import com.bookstore.warehouse.dto.response.TransactionResponse;
import com.bookstore.warehouse.entity.Book;
import com.bookstore.warehouse.entity.Category;
import com.bookstore.warehouse.entity.OutboundReason;
import com.bookstore.warehouse.entity.TransactionType;
import com.bookstore.warehouse.exception.InsufficientStockException;
import com.bookstore.warehouse.repository.BookRepository;
import com.bookstore.warehouse.repository.CategoryRepository;
import com.bookstore.warehouse.repository.InventoryLogRepository;
import com.bookstore.warehouse.service.StockTransactionService;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.testcontainers.service.connection.ServiceConnection;
import org.springframework.data.domain.PageRequest;
import org.testcontainers.containers.MySQLContainer;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;

import java.math.BigDecimal;
import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.*;
import java.util.concurrent.atomic.AtomicInteger;

import static org.assertj.core.api.Assertions.assertThat;

@SpringBootTest
@Testcontainers
class StockConcurrencyIntegrationTest {

    @Container
    @ServiceConnection
    static MySQLContainer<?> mysql = new MySQLContainer<>("mysql:8.0")
            .withDatabaseName("bookstore_wms_concurrency_test")
            .withUsername("test_user")
            .withPassword("test_pass");

    @Autowired
    private BookRepository bookRepository;

    @Autowired
    private CategoryRepository categoryRepository;

    @Autowired
    private InventoryLogRepository inventoryLogRepository;

    @Autowired
    private StockTransactionService stockTransactionService;

    @Test
    void concurrentOutboundApprovals_neverCauseNegativeStock() throws Exception {
        Category category = categoryRepository.findAll().get(0);

        Book testBook = new Book();
        testBook.setIsbn13("9780596009205"); // Head First Java (valid ISBN-13)
        testBook.setSku("BK-CONC-001");
        testBook.setTitle("Head First Concurrency Test Book");
        testBook.setAuthor("Concurrency Author");
        testBook.setCategory(category);
        testBook.setShelfLocation("Z9-01");
        testBook.setStockQuantity(5);
        testBook.setMinStockLevel(2);
        testBook.setUnitPrice(new BigDecimal("150000.00"));
        testBook = bookRepository.saveAndFlush(testBook);

        final int totalThreads = 10;
        List<Long> pendingTxIds = new ArrayList<>();
        for (int i = 0; i < totalThreads; i++) {
            CreateTransactionRequest req = new CreateTransactionRequest(
                    TransactionType.OUTBOUND,
                    null,
                    OutboundReason.ONLINE_ORDER,
                    null,
                    "Concurrent outbound #" + i,
                    List.of(new TransactionItemRequest(testBook.getId(), 1, new BigDecimal("150000.00"), null, null))
            );
            TransactionResponse created = stockTransactionService.createTransaction(req, "staff");
            pendingTxIds.add(created.id());
        }

        ExecutorService pool = Executors.newFixedThreadPool(totalThreads);
        CountDownLatch readyLatch = new CountDownLatch(totalThreads);
        CountDownLatch startLatch = new CountDownLatch(1);
        AtomicInteger successCount = new AtomicInteger(0);
        AtomicInteger insufficientCount = new AtomicInteger(0);
        List<Throwable> unexpectedErrors = new CopyOnWriteArrayList<>();

        List<Future<?>> futures = new ArrayList<>();
        for (Long txId : pendingTxIds) {
            futures.add(pool.submit(() -> {
                readyLatch.countDown();
                try {
                    startLatch.await();
                    stockTransactionService.approveTransaction(txId, "manager");
                    successCount.incrementAndGet();
                } catch (InsufficientStockException ex) {
                    insufficientCount.incrementAndGet();
                } catch (Throwable t) {
                    unexpectedErrors.add(t);
                }
            }));
        }

        readyLatch.await(10, TimeUnit.SECONDS);
        startLatch.countDown();

        for (Future<?> f : futures) {
            f.get(30, TimeUnit.SECONDS);
        }
        pool.shutdown();

        Book reloaded = bookRepository.findByIdAndDeletedFalse(testBook.getId()).orElseThrow();
        long logCount = inventoryLogRepository
                .findByBookIdOrderByCreatedAtDescIdDesc(testBook.getId(), PageRequest.of(0, 50))
                .getTotalElements();

        assertThat(unexpectedErrors).isEmpty();
        assertThat(successCount.get()).isEqualTo(5);
        assertThat(insufficientCount.get()).isEqualTo(5);
        assertThat(reloaded.getStockQuantity()).isZero();
        assertThat(logCount).isEqualTo(5);
    }
}
