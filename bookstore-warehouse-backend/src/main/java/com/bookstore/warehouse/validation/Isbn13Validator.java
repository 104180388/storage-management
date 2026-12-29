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
        if (!digits.matches("^(978|979)\\d{10}$")) {
            return false;
        }
        int sum = 0;
        for (int i = 0; i < 12; i++) {
            int d = digits.charAt(i) - '0';
            sum += (i % 2 == 0) ? d : d * 3;
        }
        int expectedCheck = (10 - (sum % 10)) % 10;
        int actualCheck = digits.charAt(12) - '0';
        return expectedCheck == actualCheck;
    }
}
