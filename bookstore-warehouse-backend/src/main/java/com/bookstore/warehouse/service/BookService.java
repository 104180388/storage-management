package com.bookstore.warehouse.service;

import com.bookstore.warehouse.dto.request.BookRequest;
import com.bookstore.warehouse.dto.request.UpdateShelfLocationRequest;
import com.bookstore.warehouse.dto.response.BookResponse;
import com.bookstore.warehouse.dto.response.InventoryLogResponse;
import com.bookstore.warehouse.dto.response.PageResponse;
import com.bookstore.warehouse.entity.Book;
import com.bookstore.warehouse.entity.Category;
import com.bookstore.warehouse.exception.DuplicateResourceException;
import com.bookstore.warehouse.exception.InvalidBusinessOperationException;
import com.bookstore.warehouse.exception.ResourceNotFoundException;
import com.bookstore.warehouse.repository.BookRepository;
import com.bookstore.warehouse.repository.CategoryRepository;
import com.bookstore.warehouse.repository.InventoryLogRepository;
import com.bookstore.warehouse.repository.StockTransactionItemRepository;
import com.bookstore.warehouse.util.SqlLikeUtils;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;

@Service
public class BookService {

    private final BookRepository bookRepository;
    private final CategoryRepository categoryRepository;
    private final InventoryLogRepository inventoryLogRepository;
    private final StockTransactionItemRepository transactionItemRepository;

    public BookService(
            BookRepository bookRepository,
            CategoryRepository categoryRepository,
            InventoryLogRepository inventoryLogRepository,
            StockTransactionItemRepository transactionItemRepository) {
        this.bookRepository = bookRepository;
        this.categoryRepository = categoryRepository;
        this.inventoryLogRepository = inventoryLogRepository;
        this.transactionItemRepository = transactionItemRepository;
    }

    @Transactional(readOnly = true)
    public PageResponse<BookResponse> searchBooks(
            String keyword,
            Long categoryId,
            String shelfZone,
            boolean lowStockOnly,
            Pageable pageable) {
        Page<Book> page = bookRepository.searchBooks(
                SqlLikeUtils.escape(keyword),
                categoryId,
                SqlLikeUtils.escape(shelfZone),
                lowStockOnly,
                pageable);
        return PageResponse.from(page.map(BookResponse::from));
    }

    @Transactional(readOnly = true)
    public BookResponse getBookById(Long id) {
        Book book = bookRepository.findByIdAndDeletedFalse(id)
                .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy đầu sách ID=" + id));
        return BookResponse.from(book);
    }

    @Transactional(readOnly = true)
    public BookResponse lookupByIsbn(String isbn) {
        String normalized = normalizeIsbn(isbn);
        Book book = bookRepository.findByIsbn13AndDeletedFalse(normalized)
                .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy sách với mã ISBN-13: " + normalized));
        return BookResponse.from(book);
    }

    @Transactional(readOnly = true)
    public List<BookResponse> quickSearch(String keyword) {
        Pageable topTen = PageRequest.of(0, 10, Sort.by(Sort.Direction.ASC, "title"));
        return bookRepository.searchBooks(SqlLikeUtils.escape(keyword), null, null, false, topTen)
                .getContent()
                .stream()
                .map(BookResponse::from)
                .toList();
    }

    @Transactional
    public BookResponse createBook(BookRequest request) {
        String normalizedIsbn = normalizeIsbn(request.isbn13());
        String normalizedSku = request.sku().trim().toUpperCase();

        bookRepository.findByIsbn13(normalizedIsbn).ifPresent(existing -> {
            if (existing.isDeleted()) {
                throw new DuplicateResourceException(
                        "Mã ISBN-13 (" + normalizedIsbn + ") đã từng thuộc về một đầu sách đã xóa "
                                + "(được lưu trữ để bảo toàn lịch sử thẻ kho). Vui lòng dùng mã khác hoặc liên hệ Quản trị viên.");
            }
            throw new DuplicateResourceException("Mã ISBN-13 đã tồn tại trong hệ thống: " + normalizedIsbn);
        });
        bookRepository.findBySku(normalizedSku).ifPresent(existing -> {
            if (existing.isDeleted()) {
                throw new DuplicateResourceException(
                        "Mã SKU (" + normalizedSku + ") đã từng thuộc về một đầu sách đã xóa "
                                + "(được lưu trữ để bảo toàn lịch sử thẻ kho). Vui lòng dùng mã khác hoặc liên hệ Quản trị viên.");
            }
            throw new DuplicateResourceException("Mã SKU đã tồn tại trong hệ thống: " + normalizedSku);
        });

        Category category = categoryRepository.findById(request.categoryId())
                .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy thể loại ID=" + request.categoryId()));

        Book book = new Book();
        book.setIsbn13(normalizedIsbn);
        book.setSku(normalizedSku);
        book.setTitle(request.title().trim());
        book.setAuthor(request.author().trim());
        book.setCategory(category);
        book.setShelfLocation(request.shelfLocation().trim().toUpperCase());
        book.setStockQuantity(request.stockQuantity() != null ? request.stockQuantity() : 0);
        book.setMinStockLevel(request.minStockLevel());
        book.setUnitPrice(request.unitPrice());
        book.setDeleted(false);

        return BookResponse.from(bookRepository.save(book));
    }

    @Transactional
    public BookResponse updateBook(Long id, BookRequest request) {
        Book book = bookRepository.findByIdAndDeletedFalse(id)
                .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy đầu sách ID=" + id));

        String normalizedIsbn = normalizeIsbn(request.isbn13());
        String normalizedSku = request.sku().trim().toUpperCase();

        bookRepository.findByIsbn13(normalizedIsbn)
                .filter(existing -> !existing.getId().equals(id))
                .ifPresent(existing -> {
                    if (existing.isDeleted()) {
                        throw new DuplicateResourceException(
                                "Mã ISBN-13 (" + normalizedIsbn + ") đã từng thuộc về một đầu sách đã xóa "
                                        + "(được lưu trữ để bảo toàn lịch sử thẻ kho). Vui lòng dùng mã khác hoặc liên hệ Quản trị viên.");
                    }
                    throw new DuplicateResourceException("Mã ISBN-13 đã tồn tại: " + normalizedIsbn);
                });
        bookRepository.findBySku(normalizedSku)
                .filter(existing -> !existing.getId().equals(id))
                .ifPresent(existing -> {
                    if (existing.isDeleted()) {
                        throw new DuplicateResourceException(
                                "Mã SKU (" + normalizedSku + ") đã từng thuộc về một đầu sách đã xóa "
                                        + "(được lưu trữ để bảo toàn lịch sử thẻ kho). Vui lòng dùng mã khác hoặc liên hệ Quản trị viên.");
                    }
                    throw new DuplicateResourceException("Mã SKU đã tồn tại: " + normalizedSku);
                });

        Category category = categoryRepository.findById(request.categoryId())
                .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy thể loại ID=" + request.categoryId()));

        book.setIsbn13(normalizedIsbn);
        book.setSku(normalizedSku);
        book.setTitle(request.title().trim());
        book.setAuthor(request.author().trim());
        book.setCategory(category);
        book.setShelfLocation(request.shelfLocation().trim().toUpperCase());
        book.setMinStockLevel(request.minStockLevel());
        book.setUnitPrice(request.unitPrice());

        return BookResponse.from(bookRepository.save(book));
    }

    @Transactional
    public BookResponse updateShelfLocation(Long id, UpdateShelfLocationRequest request) {
        Book book = bookRepository.findByIdAndDeletedFalse(id)
                .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy đầu sách ID=" + id));
        book.setShelfLocation(request.shelfLocation().trim().toUpperCase());
        return BookResponse.from(bookRepository.save(book));
    }

    @Transactional
    public void softDeleteBook(Long id) {
        Book book = bookRepository.findByIdForUpdate(id)
                .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy đầu sách ID=" + id));
        if (book.getStockQuantity() > 0) {
            throw new InvalidBusinessOperationException(
                    "Không thể xóa đầu sách đang còn tồn kho (" + book.getStockQuantity()
                            + " cuốn). Vui lòng xuất kho hoặc kiểm kê điều chỉnh tồn về 0 trước khi xóa.");
        }
        if (transactionItemRepository.existsPendingByBookId(id)) {
            throw new InvalidBusinessOperationException(
                    "Không thể xóa đầu sách đang nằm trong phiếu kho chờ duyệt (PENDING).");
        }
        book.setDeleted(true);
        bookRepository.save(book);
    }

    @Transactional(readOnly = true)
    public PageResponse<InventoryLogResponse> getBookStockCard(Long bookId, Pageable pageable) {
        bookRepository.findById(bookId)
                .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy đầu sách ID=" + bookId));
        return PageResponse.from(
                inventoryLogRepository.findByBookIdOrderByCreatedAtDescIdDesc(bookId, pageable)
                        .map(InventoryLogResponse::from));
    }

    private String normalizeIsbn(String isbn) {
        if (isbn == null) {
            return "";
        }
        return isbn.replaceAll("[\\s-]+", "").trim();
    }

    private String trimToNull(String value) {
        return (value == null || value.isBlank()) ? null : value.trim();
    }
}
