package com.bookstore.warehouse.controller.api;

import com.bookstore.warehouse.dto.request.LoginRequest;
import com.bookstore.warehouse.dto.request.RefreshTokenRequest;
import com.bookstore.warehouse.dto.response.ApiResponse;
import com.bookstore.warehouse.dto.response.AuthResponse;
import com.bookstore.warehouse.dto.response.UserResponse;
import com.bookstore.warehouse.service.AuthService;
import jakarta.validation.Valid;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/v1/auth")
public class AuthApiController {

    private final AuthService authService;

    public AuthApiController(AuthService authService) {
        this.authService = authService;
    }

    @PostMapping("/login")
    public ApiResponse<AuthResponse> login(@Valid @RequestBody LoginRequest request) {
        return ApiResponse.ok("Đăng nhập thành công", authService.login(request));
    }

    @PostMapping("/refresh")
    public ApiResponse<AuthResponse> refresh(@Valid @RequestBody RefreshTokenRequest request) {
        return ApiResponse.ok("Làm mới phiên đăng nhập thành công", authService.refresh(request));
    }

    @PostMapping("/logout")
    public ApiResponse<Void> logout(
            @RequestBody(required = false) RefreshTokenRequest request,
            @RequestHeader(value = "Authorization", required = false) String authorizationHeader) {
        authService.logout(request, authorizationHeader);
        return ApiResponse.ok("Đăng xuất thành công", null);
    }

    @GetMapping("/me")
    public ApiResponse<UserResponse> me(Authentication authentication) {
        return ApiResponse.ok(authService.getCurrentUser(authentication.getName()));
    }
}
