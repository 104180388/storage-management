package com.bookstore.warehouse.exception;

import com.bookstore.warehouse.controller.web.AdminWebController;
import jakarta.servlet.http.HttpServletResponse;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.Ordered;
import org.springframework.core.annotation.Order;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.ui.Model;
import org.springframework.web.bind.annotation.ControllerAdvice;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.method.annotation.MethodArgumentTypeMismatchException;

@ControllerAdvice(assignableTypes = AdminWebController.class)
@Order(Ordered.HIGHEST_PRECEDENCE)
public class WebExceptionHandler {

    private static final Logger log = LoggerFactory.getLogger(WebExceptionHandler.class);

    private final String frontendUrl;

    public WebExceptionHandler(@Value("${app.frontend-url:http://localhost:5173}") String frontendUrl) {
        this.frontendUrl = frontendUrl;
    }

    @ExceptionHandler(ResourceNotFoundException.class)
    public String handleNotFound(ResourceNotFoundException ex, HttpServletResponse response, Model model) {
        response.setStatus(HttpStatus.NOT_FOUND.value());
        return renderError(model, 404, "Không tìm thấy chứng từ hoặc tài nguyên", ex.getMessage());
    }

    @ExceptionHandler({MethodArgumentTypeMismatchException.class, IllegalArgumentException.class})
    public String handleBadRequest(Exception ex, HttpServletResponse response, Model model) {
        response.setStatus(HttpStatus.BAD_REQUEST.value());
        return renderError(model, 400, "Tham số truy vấn không hợp lệ", "Vui lòng kiểm tra lại đường dẫn hoặc bộ lọc đang sử dụng.");
    }

    @ExceptionHandler(AccessDeniedException.class)
    public String handleForbidden(AccessDeniedException ex, HttpServletResponse response, Model model) {
        response.setStatus(HttpStatus.FORBIDDEN.value());
        return renderError(model, 403, "Không có quyền truy cập", "Tài khoản hiện tại không được phép truy cập trang này.");
    }

    @ExceptionHandler(Exception.class)
    public String handleUnexpected(Exception ex, HttpServletResponse response, Model model) {
        log.error("Unhandled MVC page exception", ex);
        response.setStatus(HttpStatus.INTERNAL_SERVER_ERROR.value());
        return renderError(model, 500, "Đã xảy ra lỗi hệ thống", "Hệ thống gặp sự cố tạm thời khi hiển thị trang. Vui lòng thử lại sau.");
    }

    private String renderError(Model model, int status, String title, String message) {
        model.addAttribute("statusCode", status);
        model.addAttribute("errorTitle", title);
        model.addAttribute("errorMessage", message);
        model.addAttribute("frontendUrl", frontendUrl);
        return "admin/error";
    }
}
