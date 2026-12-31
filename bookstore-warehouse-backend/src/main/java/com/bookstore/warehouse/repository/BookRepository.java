package com.bookstore.warehouse.repository;

import com.bookstore.warehouse.entity.Book;
import jakarta.persistence.LockModeType;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;
import java.util.Optional;

public interface BookRepository extends JpaRepository<Book, Long> {

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT b FROM Book b WHERE b.id = :id AND b.deleted = false")
    Optional<Book> findByIdForUpdate(@Param("id") Long id);

    @EntityGraph(attributePaths = "category")
    Optional<Book> findByIdAndDeletedFalse(Long id);

    @EntityGraph(attributePaths = "category")
    Optional<Book> findByIsbn13AndDeletedFalse(String isbn13);

    Optional<Book> findByIsbn13(String isbn13);

    Optional<Book> findBySku(String sku);

    boolean existsByIsbn13(String isbn13);

    boolean existsBySku(String sku);

    boolean existsByIsbn13AndIdNot(String isbn13, Long id);

    boolean existsBySkuAndIdNot(String sku, Long id);

    boolean existsByCategoryIdAndDeletedFalse(Long categoryId);

    boolean existsByCategoryId(Long categoryId);

    @EntityGraph(attributePaths = "category")
    @Query("""
            SELECT b FROM Book b
            WHERE b.deleted = false
              AND (:keyword IS NULL OR :keyword = ''
                   OR LOWER(b.title) LIKE LOWER(CONCAT('%', :keyword, '%')) ESCAPE '!'
                   OR LOWER(b.author) LIKE LOWER(CONCAT('%', :keyword, '%')) ESCAPE '!'
                   OR b.isbn13 LIKE CONCAT('%', :keyword, '%') ESCAPE '!'
                   OR LOWER(b.sku) LIKE LOWER(CONCAT('%', :keyword, '%')) ESCAPE '!'
                   OR LOWER(b.shelfLocation) LIKE LOWER(CONCAT('%', :keyword, '%')) ESCAPE '!')
              AND (:categoryId IS NULL OR b.category.id = :categoryId)
              AND (:shelfZone IS NULL OR :shelfZone = ''
                   OR LOWER(b.shelfLocation) LIKE LOWER(CONCAT(:shelfZone, '%')) ESCAPE '!')
              AND (:lowStockOnly = false OR b.stockQuantity <= b.minStockLevel)
            """)
    Page<Book> searchBooks(
            @Param("keyword") String keyword,
            @Param("categoryId") Long categoryId,
            @Param("shelfZone") String shelfZone,
            @Param("lowStockOnly") boolean lowStockOnly,
            Pageable pageable);

    @EntityGraph(attributePaths = "category")
    @Query("""
            SELECT b FROM Book b
            WHERE b.deleted = false
              AND b.stockQuantity <= b.minStockLevel
            ORDER BY (b.minStockLevel - b.stockQuantity) DESC, b.title ASC
            """)
    List<Book> findLowStockBooks();

    @Query("SELECT COUNT(b) FROM Book b WHERE b.deleted = false")
    long countActiveBooks();

    @Query("SELECT COALESCE(SUM(b.stockQuantity), 0) FROM Book b WHERE b.deleted = false")
    long sumTotalStockQuantity();

    @Query("SELECT COUNT(b) FROM Book b WHERE b.deleted = false AND b.stockQuantity <= b.minStockLevel")
    long countLowStockBooks();

    @Query("SELECT COALESCE(SUM(b.unitPrice * b.stockQuantity), 0) FROM Book b WHERE b.deleted = false")
    BigDecimal calculateTotalInventoryValue();

    @EntityGraph(attributePaths = "category")
    @Query("""
            SELECT b FROM Book b
            WHERE b.deleted = false
              AND b.stockQuantity > 0
              AND b.createdAt <= :cutoff
              AND NOT EXISTS (
                  SELECT 1 FROM InventoryLog l
                  WHERE l.book.id = b.id
                    AND l.transaction.type = com.bookstore.warehouse.entity.TransactionType.OUTBOUND
                    AND l.changeAmount < 0
                    AND l.createdAt >= :cutoff
              )
            ORDER BY b.stockQuantity DESC, b.createdAt ASC, b.id ASC
            """)
    List<Book> findSlowMovingBooks(@Param("cutoff") Instant cutoff);

    @Query("""
            SELECT b.category.id, b.category.name, COUNT(b.id),
                   COALESCE(SUM(b.stockQuantity), 0),
                   COALESCE(SUM(b.unitPrice * b.stockQuantity), 0)
            FROM Book b
            WHERE b.deleted = false
            GROUP BY b.category.id, b.category.name
            ORDER BY COALESCE(SUM(b.unitPrice * b.stockQuantity), 0) DESC
            """)
    List<Object[]> calculateValuationByCategory();
}
