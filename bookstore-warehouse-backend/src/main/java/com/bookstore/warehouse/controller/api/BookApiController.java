package com.bookstore.warehouse.controller.api;

import com.bookstore.warehouse.dto.request.BookRequest;
import com.bookstore.warehouse.dto.request.UpdateShelfLocationRequest;
import com.bookstore.warehouse.dto.response.ApiResponse;
import com.bookstore.warehouse.dto.response.BookResponse;
import com.bookstore.warehouse.dto.response.InventoryLogResponse;
import com.bookstore.warehouse.dto.response.PageResponse;
import com.bookstore.warehouse.service.BookService;
import jakarta.validation.Valid;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/v1/books")
public class BookApiController {

    private final BookService bookService;

    public BookApiController(BookService bookService) {
        this.bookService = bookService;
    }

    @GetMapping
    @PreAuthorize("hasAnyRole('ADMIN', 'MANAGER', 'STAFF')")
    public ApiResponse<PageResponse<BookResponse>> getBooks(
            @RequestParam(required = false) String keyword,
            @RequestParam(required = false) Long categoryId,
            @RequestParam(required = false) String shelfZone,
            @RequestParam(defaultValue = "false") boolean lowStockOnly,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "10") int size,
            @RequestParam(defaultValue = "updatedAt") String sortBy,
            @RequestParam(defaultValue = "desc") String sortDir) {
        String safeSortBy = switch (sortBy) {
            case "title", "author", "isbn13", "sku", "shelfLocation", "stockQuantity", "unitPrice", "createdAt", "updatedAt" -> sortBy;
            default -> "updatedAt";
        };
        Sort sort = ("asc".equalsIgnoreCase(sortDir)
                ? Sort.by(Sort.Direction.ASC, safeSortBy)
                : Sort.by(Sort.Direction.DESC, safeSortBy))
                .and(Sort.by(Sort.Direction.DESC, "id"));
        Pageable pageable = PageRequest.of(Math.max(0, page), Math.min(Math.max(1, size), 100), sort);
        return ApiResponse.ok(bookService.searchBooks(keyword, categoryId, shelfZone, lowStockOnly, pageable));
    }

    @GetMapping("/lookup")
    @PreAuthorize("hasAnyRole('ADMIN', 'MANAGER', 'STAFF')")
    public ApiResponse<BookResponse> lookupByIsbn(@RequestParam String isbn) {
        return ApiResponse.ok(bookService.lookupByIsbn(isbn));
    }

    @GetMapping("/{id}")
    @PreAuthorize("hasAnyRole('ADMIN', 'MANAGER', 'STAFF')")
    public ApiResponse<BookResponse> getBook(@PathVariable Long id) {
        return ApiResponse.ok(bookService.getBookById(id));
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("hasAnyRole('ADMIN', 'MANAGER')")
    public ApiResponse<BookResponse> createBook(@Valid @RequestBody BookRequest request) {
        return ApiResponse.ok("Thêm đầu sách mới thành công", bookService.createBook(request));
    }

    @PutMapping("/{id}")
    @PreAuthorize("hasAnyRole('ADMIN', 'MANAGER')")
    public ApiResponse<BookResponse> updateBook(
            @PathVariable Long id,
            @Valid @RequestBody BookRequest request) {
        return ApiResponse.ok("Cập nhật đầu sách thành công", bookService.updateBook(id, request));
    }

    @PatchMapping("/{id}/location")
    @PreAuthorize("hasAnyRole('ADMIN', 'MANAGER', 'STAFF')")
    public ApiResponse<BookResponse> updateShelfLocation(
            @PathVariable Long id,
            @Valid @RequestBody UpdateShelfLocationRequest request) {
        return ApiResponse.ok("Cập nhật vị trí kệ thành công", bookService.updateShelfLocation(id, request));
    }

    @DeleteMapping("/{id}")
    @PreAuthorize("hasRole('ADMIN')")
    public ApiResponse<Void> softDeleteBook(@PathVariable Long id) {
        bookService.softDeleteBook(id);
        return ApiResponse.ok("Đã xóa đầu sách thành công", null);
    }

    @GetMapping("/{id}/logs")
    @PreAuthorize("hasAnyRole('ADMIN', 'MANAGER')")
    public ApiResponse<PageResponse<InventoryLogResponse>> getBookStockCard(
            @PathVariable Long id,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "20") int size) {
        Pageable pageable = PageRequest.of(Math.max(0, page), Math.min(Math.max(1, size), 100));
        return ApiResponse.ok(bookService.getBookStockCard(id, pageable));
    }
}
