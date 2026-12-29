package com.bookstore.warehouse.validation;

import jakarta.validation.Constraint;
import jakarta.validation.Payload;

import java.lang.annotation.*;

@Documented
@Constraint(validatedBy = Isbn13Validator.class)
@Target({ElementType.FIELD, ElementType.PARAMETER})
@Retention(RetentionPolicy.RUNTIME)
public @interface ValidIsbn13 {
    String message() default "Mã ISBN-13 không hợp lệ (cần đúng 13 chữ số bắt đầu bằng 978 hoặc 979 và đúng chữ số kiểm tra)";
    Class<?>[] groups() default {};
    Class<? extends Payload>[] payload() default {};
}
