package com.bookstore.warehouse.exception;

import com.bookstore.warehouse.dto.response.ApiResponse;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.ConstraintViolationException;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.Ordered;
import org.springframework.core.annotation.Order;
import org.springframework.dao.CannotAcquireLockException;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.dao.OptimisticLockingFailureException;
import org.springframework.dao.PessimisticLockingFailureException;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.http.converter.HttpMessageNotReadableException;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.authentication.BadCredentialsException;
import org.springframework.security.authentication.DisabledException;
import org.springframework.security.core.AuthenticationException;
import org.springframework.util.StringUtils;
import org.springframework.validation.FieldError;
import org.springframework.web.HttpMediaTypeNotSupportedException;
import org.springframework.web.HttpRequestMethodNotSupportedException;
import org.springframework.web.bind.MethodArgumentNotValidException;
import org.springframework.web.bind.MissingServletRequestParameterException;
import org.springframework.web.bind.annotation.ControllerAdvice;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.method.annotation.MethodArgumentTypeMismatchException;
import org.springframework.web.servlet.ModelAndView;
import org.springframework.web.servlet.resource.NoResourceFoundException;

import java.util.LinkedHashMap;
import java.util.Map;

@ControllerAdvice
@Order(Ordered.LOWEST_PRECEDENCE)
public class GlobalExceptionHandler {

    private static final Logger log = LoggerFactory.getLogger(GlobalExceptionHandler.class);

    private final String frontendUrl;

    public GlobalExceptionHandler(
            @Value("${app.frontend-url:http://localhost:5173}") String frontendUrl) {
        this.frontendUrl = frontendUrl;
    }

    @ExceptionHandler(MethodArgumentNotValidException.class)
    public ResponseEntity<ApiResponse<Void>> handleValidation(MethodArgumentNotValidException ex) {
        Map<String, String> fieldErrors = new LinkedHashMap<>();
        for (FieldError error : ex.getBindingResult().getFieldErrors()) {
            fieldErrors.putIfAbsent(error.getField(), error.getDefaultMessage());
        }
        return ResponseEntity.status(HttpStatus.BAD_REQUEST)
                .body(ApiResponse.error("Dữ liệu đầu vào không hợp lệ", fieldErrors));
    }

    @ExceptionHandler(ConstraintViolationException.class)
    public ResponseEntity<ApiResponse<Void>> handleConstraintViolation(ConstraintViolationException ex) {
        Map<String, String> errors = new LinkedHashMap<>();
        ex.getConstraintViolations().forEach(v -> errors.put(v.getPropertyPath().toString(), v.getMessage()));
        return ResponseEntity.status(HttpStatus.BAD_REQUEST)
                .body(ApiResponse.error("Tham số không hợp lệ", errors));
    }

    @ExceptionHandler({
            InvalidBusinessOperationException.class,
            IllegalArgumentException.class,
            HttpMessageNotReadableException.class,
            MethodArgumentTypeMismatchException.class,
            MissingServletRequestParameterException.class
    })
    public ResponseEntity<ApiResponse<Void>> handleBadRequest(Exception ex) {
        String message;
        if (ex instanceof HttpMessageNotReadableException) {
            message = "Định dạng dữ liệu JSON không hợp lệ";
        } else if (ex instanceof MethodArgumentTypeMismatchException mismatch) {
            String paramName = mismatch.getName();
            message = StringUtils.hasText(paramName)
                    ? "Giá trị tham số '" + paramName + "' không hợp lệ"
                    : "Tham số truy vấn không hợp lệ";
        } else if (ex instanceof MissingServletRequestParameterException missing) {
            String paramName = missing.getParameterName();
            message = StringUtils.hasText(paramName)
                    ? "Thiếu tham số bắt buộc '" + paramName + "'"
                    : "Thiếu tham số bắt buộc";
        } else {
            message = StringUtils.hasText(ex.getMessage()) ? ex.getMessage() : "Yêu cầu không hợp lệ";
        }
        return ResponseEntity.status(HttpStatus.BAD_REQUEST)
                .body(ApiResponse.error(message));
    }

    @ExceptionHandler(ResourceNotFoundException.class)
    public ResponseEntity<ApiResponse<Void>> handleResourceNotFound(ResourceNotFoundException ex) {
        return ResponseEntity.status(HttpStatus.NOT_FOUND)
                .body(ApiResponse.error(ex.getMessage()));
    }

    @ExceptionHandler(NoResourceFoundException.class)
    public Object handleNoResourceFound(NoResourceFoundException ex, HttpServletRequest request) {
        String uri = resolvePath(request);
        if ("/favicon.ico".equals(uri)) {
            return ResponseEntity.notFound().build();
        }
        if (isApiOrAjaxPath(uri)) {
            return ResponseEntity.status(HttpStatus.NOT_FOUND)
                    .contentType(MediaType.APPLICATION_JSON)
                    .body(ApiResponse.error("Không tìm thấy tài nguyên yêu cầu"));
        }
        return htmlErrorView(
                HttpStatus.NOT_FOUND,
                "Không tìm thấy trang yêu cầu",
                "Đường dẫn bạn truy cập không tồn tại hoặc đã bị di chuyển.");
    }

    @ExceptionHandler(HttpRequestMethodNotSupportedException.class)
    public Object handleMethodNotAllowed(HttpRequestMethodNotSupportedException ex, HttpServletRequest request) {
        String uri = resolvePath(request);
        if (isApiOrAjaxPath(uri)) {
            return ResponseEntity.status(HttpStatus.METHOD_NOT_ALLOWED)
                    .contentType(MediaType.APPLICATION_JSON)
                    .body(ApiResponse.error("Phương thức HTTP không được hỗ trợ cho endpoint này"));
        }
        return htmlErrorView(
                HttpStatus.METHOD_NOT_ALLOWED,
                "Phương thức HTTP không được hỗ trợ",
                "Yêu cầu sử dụng phương thức HTTP không hợp lệ cho trang này.");
    }

    @ExceptionHandler(HttpMediaTypeNotSupportedException.class)
    public Object handleUnsupportedMediaType(HttpMediaTypeNotSupportedException ex, HttpServletRequest request) {
        String uri = resolvePath(request);
        if (isApiOrAjaxPath(uri)) {
            return ResponseEntity.status(HttpStatus.UNSUPPORTED_MEDIA_TYPE)
                    .contentType(MediaType.APPLICATION_JSON)
                    .body(ApiResponse.error("Định dạng Content-Type không được hỗ trợ"));
        }
        return htmlErrorView(
                HttpStatus.UNSUPPORTED_MEDIA_TYPE,
                "Định dạng nội dung không được hỗ trợ",
                "Yêu cầu gửi lên có định dạng Content-Type không hợp lệ.");
    }

    @ExceptionHandler(InsufficientStockException.class)
    public ResponseEntity<ApiResponse<Void>> handleInsufficientStock(InsufficientStockException ex) {
        Map<String, Object> details = new LinkedHashMap<>();
        details.put("isbn13", ex.getIsbn13());
        details.put("sku", ex.getSku());
        details.put("availableQuantity", ex.getAvailableQuantity());
        details.put("requestedQuantity", ex.getRequestedQuantity());
        return ResponseEntity.status(HttpStatus.CONFLICT)
                .body(ApiResponse.error(ex.getMessage(), details));
    }

    @ExceptionHandler(DuplicateResourceException.class)
    public ResponseEntity<ApiResponse<Void>> handleDuplicate(DuplicateResourceException ex) {
        return ResponseEntity.status(HttpStatus.CONFLICT)
                .body(ApiResponse.error(ex.getMessage()));
    }

    @ExceptionHandler({
            OptimisticLockingFailureException.class,
            PessimisticLockingFailureException.class,
            CannotAcquireLockException.class
    })
    public ResponseEntity<ApiResponse<Void>> handleLockingConflict(Exception ex) {
        log.warn("Lock conflict while updating inventory data: {}", ex.getMessage());
        return ResponseEntity.status(HttpStatus.CONFLICT)
                .body(ApiResponse.error("Dữ liệu tồn kho đang được xử lý bởi phiên làm việc khác. Vui lòng tải lại và thử lại."));
    }

    @ExceptionHandler(DataIntegrityViolationException.class)
    public ResponseEntity<ApiResponse<Void>> handleDataIntegrity(DataIntegrityViolationException ex) {
        log.warn("Data integrity violation: {}", ex.getMostSpecificCause().getMessage());
        return ResponseEntity.status(HttpStatus.CONFLICT)
                .body(ApiResponse.error("Vi phạm ràng buộc toàn vẹn dữ liệu (trùng mã hoặc dữ liệu đang được tham chiếu)."));
    }

    @ExceptionHandler({BadCredentialsException.class, DisabledException.class, AuthenticationException.class})
    public ResponseEntity<ApiResponse<Void>> handleAuthentication(AuthenticationException ex) {
        String message = ex instanceof DisabledException
                ? "Tài khoản đã bị vô hiệu hóa"
                : "Tên đăng nhập hoặc mật khẩu không chính xác";
        return ResponseEntity.status(HttpStatus.UNAUTHORIZED)
                .body(ApiResponse.error(message));
    }

    @ExceptionHandler(AccessDeniedException.class)
    public ResponseEntity<ApiResponse<Void>> handleAccessDenied(AccessDeniedException ex) {
        return ResponseEntity.status(HttpStatus.FORBIDDEN)
                .body(ApiResponse.error("Bạn không có quyền thực hiện thao tác này"));
    }

    @ExceptionHandler(Exception.class)
    public ResponseEntity<ApiResponse<Void>> handleUnexpected(Exception ex) {
        log.error("Unhandled API exception", ex);
        return ResponseEntity.status(HttpStatus.INTERNAL_SERVER_ERROR)
                .body(ApiResponse.error("Đã xảy ra lỗi hệ thống nội bộ. Vui lòng thử lại sau."));
    }

    private String resolvePath(HttpServletRequest request) {
        String uri = request.getRequestURI();
        String contextPath = request.getContextPath();
        if (StringUtils.hasText(contextPath) && uri.startsWith(contextPath)) {
            return uri.substring(contextPath.length());
        }
        return uri;
    }

    private boolean isApiOrAjaxPath(String uri) {
        return uri.startsWith("/api/") || uri.equals("/api")
                || uri.startsWith("/ajax/") || uri.equals("/ajax");
    }

    private ModelAndView htmlErrorView(HttpStatus status, String title, String message) {
        ModelAndView mav = new ModelAndView("admin/error");
        mav.setStatus(status);
        mav.addObject("statusCode", status.value());
        mav.addObject("errorTitle", title);
        mav.addObject("errorMessage", message);
        mav.addObject("frontendUrl", frontendUrl);
        return mav;
    }
}
