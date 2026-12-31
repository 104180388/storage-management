package com.bookstore.warehouse.service;

import com.bookstore.warehouse.dto.request.CategoryRequest;
import com.bookstore.warehouse.dto.response.CategoryResponse;
import com.bookstore.warehouse.entity.Category;
import com.bookstore.warehouse.exception.DuplicateResourceException;
import com.bookstore.warehouse.exception.InvalidBusinessOperationException;
import com.bookstore.warehouse.exception.ResourceNotFoundException;
import com.bookstore.warehouse.repository.BookRepository;
import com.bookstore.warehouse.repository.CategoryRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;

@Service
public class CategoryService {

    private final CategoryRepository categoryRepository;
    private final BookRepository bookRepository;

    public CategoryService(CategoryRepository categoryRepository, BookRepository bookRepository) {
        this.categoryRepository = categoryRepository;
        this.bookRepository = bookRepository;
    }

    @Transactional(readOnly = true)
    public List<CategoryResponse> getAllCategories() {
        return categoryRepository.findAllByOrderByNameAsc().stream()
                .map(CategoryResponse::from)
                .toList();
    }

    @Transactional
    public CategoryResponse createCategory(CategoryRequest request) {
        String name = request.name().trim();
        String code = request.code().trim().toUpperCase();
        if (categoryRepository.existsByNameIgnoreCase(name)) {
            throw new DuplicateResourceException("Tên thể loại đã tồn tại: " + name);
        }
        if (categoryRepository.existsByCodeIgnoreCase(code)) {
            throw new DuplicateResourceException("Mã thể loại đã tồn tại: " + code);
        }
        Category category = new Category(name, code, trimToNull(request.description()));
        return CategoryResponse.from(categoryRepository.save(category));
    }

    @Transactional
    public CategoryResponse updateCategory(Long id, CategoryRequest request) {
        Category category = categoryRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy thể loại ID=" + id));

        String name = request.name().trim();
        String code = request.code().trim().toUpperCase();

        if (categoryRepository.existsByNameIgnoreCaseAndIdNot(name, id)) {
            throw new DuplicateResourceException("Tên thể loại đã tồn tại: " + name);
        }
        if (categoryRepository.existsByCodeIgnoreCaseAndIdNot(code, id)) {
            throw new DuplicateResourceException("Mã thể loại đã tồn tại: " + code);
        }

        category.setName(name);
        category.setCode(code);
        category.setDescription(trimToNull(request.description()));
        return CategoryResponse.from(categoryRepository.save(category));
    }

    @Transactional
    public void deleteCategory(Long id) {
        Category category = categoryRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy thể loại ID=" + id));
        if (bookRepository.existsByCategoryIdAndDeletedFalse(id)) {
            throw new InvalidBusinessOperationException("Không thể xóa thể loại đang có đầu sách hoạt động tham chiếu trong hệ thống");
        }
        if (bookRepository.existsByCategoryId(id)) {
            throw new InvalidBusinessOperationException(
                    "Không thể xóa thể loại này vì vẫn còn đầu sách đã xóa (lưu trữ lịch sử) tham chiếu tới để bảo toàn tính toàn vẹn thẻ kho.");
        }
        categoryRepository.delete(category);
    }

    private String trimToNull(String value) {
        return (value == null || value.isBlank()) ? null : value.trim();
    }
}
