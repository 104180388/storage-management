package com.bookstore.warehouse.repository;

import com.bookstore.warehouse.entity.StockTransactionItem;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;

public interface StockTransactionItemRepository extends JpaRepository<StockTransactionItem, Long> {

    @Query("""
            SELECT i.transaction.id,
                   COUNT(i.id),
                   COALESCE(SUM(ABS(i.quantity)), 0),
                   COALESCE(SUM(i.unitCost * ABS(i.quantity)), 0)
            FROM StockTransactionItem i
            WHERE i.transaction.id IN :transactionIds
            GROUP BY i.transaction.id
            """)
    List<Object[]> summarizeByTransactionIds(@Param("transactionIds") List<Long> transactionIds);
    @Query("""
            SELECT CASE WHEN COUNT(i.id) > 0 THEN true ELSE false END
            FROM StockTransactionItem i
            WHERE i.book.id = :bookId
              AND i.transaction.status = com.bookstore.warehouse.entity.TransactionStatus.PENDING
            """)
    boolean existsPendingByBookId(@Param("bookId") Long bookId);
}
