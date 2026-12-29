package com.bookstore.warehouse.controller.web;

import com.bookstore.warehouse.dto.request.UpdateShelfLocationRequest;
import com.bookstore.warehouse.dto.response.ApiResponse;
import com.bookstore.warehouse.dto.response.BookResponse;
import com.bookstore.warehouse.service.BookService;
import jakarta.validation.Valid;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.util.List;

/**
 * AJAX endpoints served under Web MVC SecurityFilterChain (Stateful Session + X-CSRF-TOKEN).
 * Shares the exact same BookService layer as /api/v1/books/**.
 */
@RestController
@RequestMapping("/ajax/books")
public class AjaxBookController {

    private final BookService bookService;

    public AjaxBookController(BookService bookService) {
        this.bookService = bookService;
    }

    @GetMapping("/lookup")
    @PreAuthorize("hasAnyRole('ADMIN', 'MANAGER', 'STAFF')")
    public ApiResponse<BookResponse> lookupByIsbn(@RequestParam String isbn) {
        return ApiResponse.ok(bookService.lookupByIsbn(isbn));
    }

    @GetMapping("/search")
    @PreAuthorize("hasAnyRole('ADMIN', 'MANAGER', 'STAFF')")
    public ApiResponse<List<BookResponse>> searchBooks(@RequestParam(defaultValue = "") String q) {
        return ApiResponse.ok(bookService.quickSearch(q));
    }

    @PatchMapping("/{id}/location")
    @PreAuthorize("hasAnyRole('ADMIN', 'MANAGER', 'STAFF')")
    public ApiResponse<BookResponse> updateShelfLocation(
            @PathVariable Long id,
            @Valid @RequestBody UpdateShelfLocationRequest request) {
        return ApiResponse.ok("Cập nhật vị trí kệ thành công", bookService.updateShelfLocation(id, request));
    }
}
