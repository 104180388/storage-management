package com.bookstore.warehouse.service;

import com.bookstore.warehouse.dto.request.UserCreateRequest;
import com.bookstore.warehouse.dto.request.UserUpdateRequest;
import com.bookstore.warehouse.dto.response.PageResponse;
import com.bookstore.warehouse.dto.response.UserResponse;
import com.bookstore.warehouse.entity.User;
import com.bookstore.warehouse.exception.DuplicateResourceException;
import com.bookstore.warehouse.exception.InvalidBusinessOperationException;
import com.bookstore.warehouse.exception.ResourceNotFoundException;
import com.bookstore.warehouse.repository.RefreshTokenRepository;
import com.bookstore.warehouse.repository.UserRepository;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class UserService {

    private final UserRepository userRepository;
    private final RefreshTokenRepository refreshTokenRepository;
    private final PasswordEncoder passwordEncoder;

    public UserService(
            UserRepository userRepository,
            RefreshTokenRepository refreshTokenRepository,
            PasswordEncoder passwordEncoder) {
        this.userRepository = userRepository;
        this.refreshTokenRepository = refreshTokenRepository;
        this.passwordEncoder = passwordEncoder;
    }

    @Transactional(readOnly = true)
    public PageResponse<UserResponse> getUsers(String keyword, Pageable pageable) {
        Page<User> page = (keyword == null || keyword.isBlank())
                ? userRepository.findAll(pageable)
                : userRepository.findByUsernameContainingIgnoreCaseOrFullNameContainingIgnoreCase(
                        keyword.trim(), keyword.trim(), pageable);
        return PageResponse.from(page.map(UserResponse::from));
    }

    @Transactional
    public UserResponse createUser(UserCreateRequest request) {
        String username = request.username().trim().toLowerCase();
        if (userRepository.existsByUsername(username)) {
            throw new DuplicateResourceException("Tên đăng nhập đã tồn tại: " + username);
        }
        User user = new User(
                username,
                passwordEncoder.encode(request.password()),
                request.fullName().trim(),
                request.role(),
                request.active() == null || request.active()
        );
        return UserResponse.from(userRepository.save(user));
    }

    @Transactional
    public UserResponse updateUser(Long id, UserUpdateRequest request, String currentUsername) {
        User user = userRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy người dùng ID=" + id));

        if (user.getUsername().equalsIgnoreCase(currentUsername)) {
            if (Boolean.FALSE.equals(request.active())) {
                throw new InvalidBusinessOperationException("Không thể tự vô hiệu hóa tài khoản đang đăng nhập");
            }
            if (request.role() != com.bookstore.warehouse.entity.Role.ROLE_ADMIN) {
                throw new InvalidBusinessOperationException("Không thể tự hạ quyền tài khoản quản trị đang đăng nhập");
            }
        }

        user.setFullName(request.fullName().trim());
        user.setRole(request.role());
        user.setActive(Boolean.TRUE.equals(request.active()));

        boolean passwordChanged = request.newPassword() != null && !request.newPassword().isBlank();
        if (passwordChanged) {
            user.setPasswordHash(passwordEncoder.encode(request.newPassword()));
        }

        if (!user.isActive() || passwordChanged) {
            refreshTokenRepository.revokeAllByUserId(user.getId());
        }

        return UserResponse.from(userRepository.save(user));
    }

    @Transactional
    public UserResponse toggleStatus(Long id, boolean active, String currentUsername) {
        User user = userRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy người dùng ID=" + id));

        if (user.getUsername().equalsIgnoreCase(currentUsername) && !active) {
            throw new InvalidBusinessOperationException("Không thể tự vô hiệu hóa tài khoản đang đăng nhập");
        }

        user.setActive(active);
        if (!active) {
            refreshTokenRepository.revokeAllByUserId(user.getId());
        }
        return UserResponse.from(userRepository.save(user));
    }
}
