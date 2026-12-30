package com.bookstore.warehouse.controller.api;

import com.bookstore.warehouse.dto.request.ToggleUserStatusRequest;
import com.bookstore.warehouse.dto.request.UserCreateRequest;
import com.bookstore.warehouse.dto.request.UserUpdateRequest;
import com.bookstore.warehouse.dto.response.ApiResponse;
import com.bookstore.warehouse.dto.response.PageResponse;
import com.bookstore.warehouse.dto.response.UserResponse;
import com.bookstore.warehouse.service.UserService;
import jakarta.validation.Valid;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/v1/users")
@PreAuthorize("hasRole('ADMIN')")
public class UserApiController {

    private final UserService userService;

    public UserApiController(UserService userService) {
        this.userService = userService;
    }

    @GetMapping
    public ApiResponse<PageResponse<UserResponse>> getUsers(
            @RequestParam(required = false) String keyword,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "20") int size) {
        Pageable pageable = PageRequest.of(
                Math.max(0, page),
                Math.min(Math.max(1, size), 100),
                Sort.by(Sort.Direction.DESC, "createdAt").and(Sort.by(Sort.Direction.DESC, "id")));
        return ApiResponse.ok(userService.getUsers(keyword, pageable));
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    public ApiResponse<UserResponse> createUser(@Valid @RequestBody UserCreateRequest request) {
        return ApiResponse.ok("Tạo tài khoản thành công", userService.createUser(request));
    }

    @PutMapping("/{id}")
    public ApiResponse<UserResponse> updateUser(
            @PathVariable Long id,
            @Valid @RequestBody UserUpdateRequest request,
            Authentication authentication) {
        return ApiResponse.ok("Cập nhật tài khoản thành công",
                userService.updateUser(id, request, authentication.getName()));
    }

    @PatchMapping("/{id}/status")
    public ApiResponse<UserResponse> toggleStatus(
            @PathVariable Long id,
            @Valid @RequestBody ToggleUserStatusRequest request,
            Authentication authentication) {
        return ApiResponse.ok("Cập nhật trạng thái tài khoản thành công",
                userService.toggleStatus(id, request.active(), authentication.getName()));
    }
}
