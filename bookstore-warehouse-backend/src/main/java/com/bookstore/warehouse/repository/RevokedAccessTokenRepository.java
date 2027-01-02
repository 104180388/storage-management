package com.bookstore.warehouse.repository;

import com.bookstore.warehouse.entity.RevokedAccessToken;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.Instant;

public interface RevokedAccessTokenRepository extends JpaRepository<RevokedAccessToken, String> {

    boolean existsByJti(String jti);

    @Modifying
    @Query(value = "INSERT IGNORE INTO revoked_access_tokens (jti, user_id, expires_at, revoked_at) VALUES (:jti, :userId, :expiresAt, :revokedAt)", nativeQuery = true)
    void insertIgnore(
            @Param("jti") String jti,
            @Param("userId") Long userId,
            @Param("expiresAt") Instant expiresAt,
            @Param("revokedAt") Instant revokedAt);

    @Modifying
    @Query("DELETE FROM RevokedAccessToken r WHERE r.expiresAt < :cutoff")
    int deleteByExpiresAtBefore(@Param("cutoff") Instant cutoff);
}
