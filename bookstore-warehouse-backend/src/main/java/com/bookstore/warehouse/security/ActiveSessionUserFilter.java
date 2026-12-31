package com.bookstore.warehouse.security;

import com.bookstore.warehouse.dto.response.ApiResponse;
import com.bookstore.warehouse.entity.User;
import com.bookstore.warehouse.repository.UserRepository;
import com.fasterxml.jackson.databind.ObjectMapper;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import jakarta.servlet.http.HttpSession;
import org.springframework.http.MediaType;
import org.springframework.security.authentication.AnonymousAuthenticationToken;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContext;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.web.context.HttpSessionSecurityContextRepository;
import org.springframework.stereotype.Component;
import org.springframework.util.StringUtils;
import org.springframework.web.filter.OncePerRequestFilter;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.util.Objects;
import java.util.Optional;

/**
 * Registered ONLY on SecurityFilterChain 2 (/**) to immediately invalidate active
 * MVC / AJAX sessions when an administrator deactivates a user or resets their password,
 * and to synchronize role/profile updates into the live session SecurityContext.
 */
@Component
public class ActiveSessionUserFilter extends OncePerRequestFilter {

    private final UserRepository userRepository;
    private final ObjectMapper objectMapper;

    public ActiveSessionUserFilter(UserRepository userRepository, ObjectMapper objectMapper) {
        this.userRepository = userRepository;
        this.objectMapper = objectMapper;
    }

    @Override
    protected boolean shouldNotFilter(HttpServletRequest request) {
        String uri = resolvePath(request);
        return uri.startsWith("/api/")
                || uri.equals("/admin/login")
                || uri.startsWith("/css/")
                || uri.startsWith("/js/")
                || uri.startsWith("/images/")
                || uri.startsWith("/webjars/")
                || uri.equals("/favicon.ico")
                || uri.equals("/error");
    }

    @Override
    protected void doFilterInternal(
            HttpServletRequest request,
            HttpServletResponse response,
            FilterChain filterChain) throws ServletException, IOException {
        Authentication authentication = SecurityContextHolder.getContext().getAuthentication();
        if (authentication != null
                && authentication.isAuthenticated()
                && !(authentication instanceof AnonymousAuthenticationToken)) {
            Optional<User> userOpt = userRepository.findByUsername(authentication.getName());
            if (userOpt.isEmpty() || !userOpt.get().isActive()) {
                invalidateAndReject(request, response, "Tài khoản đã bị vô hiệu hóa");
                return;
            }

            User dbUser = userOpt.get();
            if (authentication.getPrincipal() instanceof UserPrincipal principal) {
                if (!Objects.equals(principal.getPassword(), dbUser.getPasswordHash())) {
                    invalidateAndReject(
                            request,
                            response,
                            "Phiên đăng nhập đã hết hiệu lực do mật khẩu vừa được thay đổi");
                    return;
                }

                if (principal.getRole() != dbUser.getRole()
                        || !Objects.equals(principal.getFullName(), dbUser.getFullName())) {
                    UserPrincipal refreshedPrincipal = new UserPrincipal(dbUser);
                    UsernamePasswordAuthenticationToken refreshedAuth =
                            new UsernamePasswordAuthenticationToken(
                                    refreshedPrincipal,
                                    authentication.getCredentials(),
                                    refreshedPrincipal.getAuthorities());
                    refreshedAuth.setDetails(authentication.getDetails());

                    SecurityContext context = SecurityContextHolder.createEmptyContext();
                    context.setAuthentication(refreshedAuth);
                    SecurityContextHolder.setContext(context);

                    HttpSession session = request.getSession(false);
                    if (session != null) {
                        session.setAttribute(
                                HttpSessionSecurityContextRepository.SPRING_SECURITY_CONTEXT_KEY,
                                context);
                    }
                }
            }
        }
        filterChain.doFilter(request, response);
    }

    private void invalidateAndReject(
            HttpServletRequest request,
            HttpServletResponse response,
            String ajaxMessage) throws IOException {
        SecurityContextHolder.clearContext();
        HttpSession session = request.getSession(false);
        if (session != null) {
            session.invalidate();
        }

        String uri = resolvePath(request);
        if (uri.startsWith("/ajax/") || uri.equals("/ajax")) {
            response.setStatus(HttpServletResponse.SC_UNAUTHORIZED);
            response.setCharacterEncoding(StandardCharsets.UTF_8.name());
            response.setContentType(MediaType.APPLICATION_JSON_VALUE);
            objectMapper.writeValue(response.getWriter(), ApiResponse.error(ajaxMessage));
            return;
        }

        response.sendRedirect(request.getContextPath() + "/admin/login?error");
    }

    private String resolvePath(HttpServletRequest request) {
        String uri = request.getRequestURI();
        String contextPath = request.getContextPath();
        if (StringUtils.hasText(contextPath) && uri.startsWith(contextPath)) {
            return uri.substring(contextPath.length());
        }
        return uri;
    }
}
