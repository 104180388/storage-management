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
    @Query(
            value = """
                    SELECT t FROM StockTransaction t
                    LEFT JOIN t.createdBy cb
                    LEFT JOIN t.approvedBy ab
                    WHERE (:type IS NULL OR t.type = :type)
                      AND (:status IS NULL OR t.status = :status)
                      AND (:decidedOnly = false OR t.status IN (
                          com.bookstore.warehouse.entity.TransactionStatus.COMPLETED,
                          com.bookstore.warehouse.entity.TransactionStatus.CANCELLED
                      ))
                      AND (:createdByUsername IS NULL OR cb.username = :createdByUsername)
                      AND (:approvedByUsername IS NULL OR ab.username = :approvedByUsername)
                      AND (:keyword IS NULL OR :keyword = ''
                           OR LOWER(t.code) LIKE LOWER(CONCAT('%', :keyword, '%')) ESCAPE '!'
                           OR LOWER(COALESCE(t.note, '')) LIKE LOWER(CONCAT('%', :keyword, '%')) ESCAPE '!'
                           OR LOWER(COALESCE(t.rejectionReason, '')) LIKE LOWER(CONCAT('%', :keyword, '%')) ESCAPE '!')
                      AND (:fromDate IS NULL OR ((:useCompletedDate = false AND t.createdAt >= :fromDate)
                                              OR (:useCompletedDate = true AND t.completedAt >= :fromDate)))
                      AND (:toDate IS NULL OR ((:useCompletedDate = false AND t.createdAt <= :toDate)
                                            OR (:useCompletedDate = true AND t.completedAt <= :toDate)))
                    """,
            countQuery = """
                    SELECT COUNT(t) FROM StockTransaction t
                    LEFT JOIN t.createdBy cb
                    LEFT JOIN t.approvedBy ab
                    WHERE (:type IS NULL OR t.type = :type)
                      AND (:status IS NULL OR t.status = :status)
                      AND (:decidedOnly = false OR t.status IN (
                          com.bookstore.warehouse.entity.TransactionStatus.COMPLETED,
                          com.bookstore.warehouse.entity.TransactionStatus.CANCELLED
                      ))
                      AND (:createdByUsername IS NULL OR cb.username = :createdByUsername)
                      AND (:approvedByUsername IS NULL OR ab.username = :approvedByUsername)
                      AND (:keyword IS NULL OR :keyword = ''
                           OR LOWER(t.code) LIKE LOWER(CONCAT('%', :keyword, '%')) ESCAPE '!'
                           OR LOWER(COALESCE(t.note, '')) LIKE LOWER(CONCAT('%', :keyword, '%')) ESCAPE '!'
                           OR LOWER(COALESCE(t.rejectionReason, '')) LIKE LOWER(CONCAT('%', :keyword, '%')) ESCAPE '!')
                      AND (:fromDate IS NULL OR ((:useCompletedDate = false AND t.createdAt >= :fromDate)
                                              OR (:useCompletedDate = true AND t.completedAt >= :fromDate)))
                      AND (:toDate IS NULL OR ((:useCompletedDate = false AND t.createdAt <= :toDate)
                                            OR (:useCompletedDate = true AND t.completedAt <= :toDate)))
                    """
    )
    Page<StockTransaction> searchTransactions(
            @Param("type") TransactionType type,
            @Param("status") TransactionStatus status,
            @Param("decidedOnly") boolean decidedOnly,
            @Param("createdByUsername") String createdByUsername,
            @Param("approvedByUsername") String approvedByUsername,
            @Param("keyword") String keyword,
            @Param("fromDate") Instant fromDate,
            @Param("toDate") Instant toDate,
            @Param("useCompletedDate") boolean useCompletedDate,
            Pageable pageable);

    long countByStatus(TransactionStatus status);

    long countByTypeAndStatus(TransactionType type, TransactionStatus status);

    long countByCreatedByUsernameAndStatus(String username, TransactionStatus status);

    long countByApprovedByUsernameAndStatus(String username, TransactionStatus status);

    boolean existsBySupplierId(Long supplierId);

    @EntityGraph(attributePaths = {"supplier", "createdBy", "approvedBy"})
    List<StockTransaction> findTop10ByOrderByCreatedAtDescIdDesc();

    @EntityGraph(attributePaths = {"supplier", "createdBy", "approvedBy"})
    @Query("""
            SELECT t FROM StockTransaction t
            WHERE t.createdBy.username = :username
              AND t.status IN (
                  com.bookstore.warehouse.entity.TransactionStatus.COMPLETED,
                  com.bookstore.warehouse.entity.TransactionStatus.CANCELLED
              )
              AND t.completedAt IS NOT NULL
            ORDER BY t.completedAt DESC, t.id DESC
            """)
    List<StockTransaction> findDecidedByCreatorUsername(@Param("username") String username, Pageable pageable);
}
