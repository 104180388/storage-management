package com.bookstore.warehouse.service;

import com.bookstore.warehouse.dto.request.LoginRequest;
import com.bookstore.warehouse.dto.request.RefreshTokenRequest;
import com.bookstore.warehouse.dto.response.AuthResponse;
import com.bookstore.warehouse.dto.response.UserResponse;
import com.bookstore.warehouse.entity.RefreshToken;
import com.bookstore.warehouse.entity.User;
import com.bookstore.warehouse.exception.ResourceNotFoundException;
import com.bookstore.warehouse.repository.RefreshTokenRepository;
import com.bookstore.warehouse.repository.UserRepository;
import com.bookstore.warehouse.security.JwtTokenProvider;
import com.bookstore.warehouse.security.UserPrincipal;
import org.springframework.security.authentication.AuthenticationManager;
import org.springframework.security.authentication.BadCredentialsException;
import org.springframework.security.authentication.DisabledException;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.Authentication;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.util.UUID;

@Service
public class AuthService {

    private final AuthenticationManager authenticationManager;
    private final JwtTokenProvider jwtTokenProvider;
    private final UserRepository userRepository;
    private final RefreshTokenRepository refreshTokenRepository;

    public AuthService(
            AuthenticationManager authenticationManager,
            JwtTokenProvider jwtTokenProvider,
            UserRepository userRepository,
            RefreshTokenRepository refreshTokenRepository) {
        this.authenticationManager = authenticationManager;
        this.jwtTokenProvider = jwtTokenProvider;
        this.userRepository = userRepository;
        this.refreshTokenRepository = refreshTokenRepository;
    }

    @Transactional
    public AuthResponse login(LoginRequest request) {
        Authentication authentication = authenticationManager.authenticate(
                new UsernamePasswordAuthenticationToken(request.username().trim(), request.password()));
        UserPrincipal principal = (UserPrincipal) authentication.getPrincipal();
        User user = userRepository.findById(principal.getId())
                .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy người dùng"));

        String accessToken = jwtTokenProvider.generateAccessToken(principal);
        RefreshToken refreshToken = createRefreshToken(user);

        return new AuthResponse(
                accessToken,
                refreshToken.getToken(),
                "Bearer",
                jwtTokenProvider.getAccessExpirationMs() / 1000,
                UserResponse.from(user)
        );
    }

    @Transactional
    public AuthResponse refresh(RefreshTokenRequest request) {
        RefreshToken existing = refreshTokenRepository.findByTokenForUpdate(request.refreshToken().trim())
                .orElseThrow(() -> new BadCredentialsException("Refresh token không hợp lệ"));

        if (existing.isRevoked() || existing.getExpiresAt().isBefore(Instant.now())) {
            throw new BadCredentialsException("Refresh token đã hết hạn hoặc bị thu hồi");
        }

        User user = existing.getUser();
        if (!user.isActive()) {
            throw new DisabledException("Tài khoản đã bị vô hiệu hóa");
        }

        existing.setRevoked(true);
        refreshTokenRepository.save(existing);

        UserPrincipal principal = new UserPrincipal(user);
        String newAccessToken = jwtTokenProvider.generateAccessToken(principal);
        RefreshToken newRefreshToken = createRefreshToken(user);

        return new AuthResponse(
                newAccessToken,
                newRefreshToken.getToken(),
                "Bearer",
                jwtTokenProvider.getAccessExpirationMs() / 1000,
                UserResponse.from(user)
        );
    }

    @Transactional
    public void logout(RefreshTokenRequest request) {
        if (request == null || request.refreshToken() == null || request.refreshToken().isBlank()) {
            return;
        }
        refreshTokenRepository.findByToken(request.refreshToken().trim()).ifPresent(token -> {
            token.setRevoked(true);
            refreshTokenRepository.save(token);
        });
    }

    @Transactional(readOnly = true)
    public UserResponse getCurrentUser(String username) {
        User user = userRepository.findByUsername(username)
                .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy tài khoản: " + username));
        return UserResponse.from(user);
    }

    private RefreshToken createRefreshToken(User user) {
        String tokenValue = UUID.randomUUID() + "-" + UUID.randomUUID();
        Instant expiresAt = Instant.now().plusMillis(jwtTokenProvider.getRefreshExpirationMs());
        return refreshTokenRepository.save(new RefreshToken(user, tokenValue, expiresAt));
    }
}
