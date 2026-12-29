package com.bookstore.warehouse.repository;

import com.bookstore.warehouse.entity.InventoryLog;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.Instant;
import java.util.List;

public interface InventoryLogRepository extends JpaRepository<InventoryLog, Long> {

    @EntityGraph(attributePaths = {"book", "transaction", "performedBy"})
    Page<InventoryLog> findByBookIdOrderByCreatedAtDescIdDesc(Long bookId, Pageable pageable);

    @EntityGraph(attributePaths = {"book", "transaction", "performedBy"})
    @Query("""
            SELECT l FROM InventoryLog l
            WHERE (:bookId IS NULL OR l.book.id = :bookId)
              AND (:fromDate IS NULL OR l.createdAt >= :fromDate)
              AND (:toDate IS NULL OR l.createdAt <= :toDate)
            ORDER BY l.createdAt DESC, l.id DESC
            """)
    Page<InventoryLog> searchLogs(
            @Param("bookId") Long bookId,
            @Param("fromDate") Instant fromDate,
            @Param("toDate") Instant toDate,
            Pageable pageable);

    @EntityGraph(attributePaths = {"transaction"})
    @Query("SELECT l FROM InventoryLog l WHERE l.createdAt >= :since ORDER BY l.createdAt ASC")
    List<InventoryLog> findLogsSince(@Param("since") Instant since);
}
