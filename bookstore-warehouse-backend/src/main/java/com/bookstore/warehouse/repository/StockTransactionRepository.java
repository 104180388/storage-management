package com.bookstore.warehouse.repository;

import com.bookstore.warehouse.entity.StockTransaction;
import com.bookstore.warehouse.entity.TransactionStatus;
import com.bookstore.warehouse.entity.TransactionType;
import jakarta.persistence.LockModeType;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.Instant;
import java.util.List;
import java.util.Optional;

public interface StockTransactionRepository extends JpaRepository<StockTransaction, Long> {

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT t FROM StockTransaction t WHERE t.id = :id")
    Optional<StockTransaction> findByIdForUpdate(@Param("id") Long id);

    @EntityGraph(attributePaths = {"supplier", "createdBy", "approvedBy", "items", "items.book", "items.book.category"})
    @Query("SELECT DISTINCT t FROM StockTransaction t WHERE t.id = :id")
    Optional<StockTransaction> findDetailById(@Param("id") Long id);

    @EntityGraph(attributePaths = {"supplier", "createdBy", "approvedBy"})
    @Query("""
            SELECT t FROM StockTransaction t
            WHERE (:type IS NULL OR t.type = :type)
              AND (:status IS NULL OR t.status = :status)
              AND (:keyword IS NULL OR :keyword = ''
                   OR LOWER(t.code) LIKE LOWER(CONCAT('%', :keyword, '%'))
                   OR LOWER(COALESCE(t.note, '')) LIKE LOWER(CONCAT('%', :keyword, '%')))
              AND (:fromDate IS NULL OR t.createdAt >= :fromDate)
              AND (:toDate IS NULL OR t.createdAt <= :toDate)
            """)
    Page<StockTransaction> searchTransactions(
            @Param("type") TransactionType type,
            @Param("status") TransactionStatus status,
            @Param("keyword") String keyword,
            @Param("fromDate") Instant fromDate,
            @Param("toDate") Instant toDate,
            Pageable pageable);

    long countByStatus(TransactionStatus status);

    boolean existsBySupplierId(Long supplierId);

    @Query("""
            SELECT t.type, COUNT(t.id)
            FROM StockTransaction t
            WHERE t.status = :status AND t.completedAt >= :since
            GROUP BY t.type
            """)
    List<Object[]> countCompletedByTypeSince(@Param("status") TransactionStatus status, @Param("since") Instant since);

    @EntityGraph(attributePaths = {"supplier", "createdBy", "approvedBy"})
    List<StockTransaction> findTop10ByOrderByCreatedAtDesc();
}
