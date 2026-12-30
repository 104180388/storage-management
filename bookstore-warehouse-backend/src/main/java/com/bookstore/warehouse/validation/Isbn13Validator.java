package com.bookstore.warehouse.validation;

import jakarta.validation.ConstraintValidator;
import jakarta.validation.ConstraintValidatorContext;

public class Isbn13Validator implements ConstraintValidator<ValidIsbn13, String> {

    @Override
    public boolean isValid(String value, ConstraintValidatorContext context) {
        if (value == null || value.isBlank()) {
            return true; // Let @NotBlank handle empty check
        }
        String digits = value.replaceAll("[\\s-]+", "");

        if (!digits.matches("\\d+")) {
            return fail(context, "Mã ISBN-13 chỉ được chứa chữ số 0-9 (có thể dùng dấu gạch ngang '-')");
        }
        if (digits.length() != 13) {
            int diff = Math.abs(digits.length() - 13);
            String detail = digits.length() > 13 ? "dư " + diff + " chữ số" : "thiếu " + diff + " chữ số";
            return fail(context, "Bạn đang nhập " + digits.length() + " chữ số (" + detail + "), ISBN-13 bắt buộc đúng 13 chữ số");
        }
        if (!digits.startsWith("978") && !digits.startsWith("979")) {
            return fail(context, "3 chữ số đầu của ISBN-13 phải là 978 hoặc 979 (đang nhập '" + digits.substring(0, 3) + "')");
        }

        int sum = 0;
        for (int i = 0; i < 12; i++) {
            int d = digits.charAt(i) - '0';
            sum += (i % 2 == 0) ? d : d * 3;
        }
        int expectedCheck = (10 - (sum % 10)) % 10;
        int actualCheck = digits.charAt(12) - '0';
        if (expectedCheck != actualCheck) {
            String prefix12 = digits.substring(0, 12);
            return fail(context, String.format(
                    "Sai chữ số kiểm tra (số thứ 13 theo chuẩn EAN-13): với 12 số đầu '%s', chữ số cuối phải là %d (đang nhập %d). Mã đúng là %s%d",
                    prefix12, expectedCheck, actualCheck, prefix12, expectedCheck));
        }
        return true;
    }

    private boolean fail(ConstraintValidatorContext context, String message) {
        if (context != null) {
            context.disableDefaultConstraintViolation();
            context.buildConstraintViolationWithTemplate(message).addConstraintViolation();
        }
        return false;
    }
}
