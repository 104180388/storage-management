package com.bookstore.warehouse.util;

/**
 * Utility for safely escaping SQL/JPQL LIKE wildcards using '!' as the ESCAPE character.
 * Using '!' avoids MySQL backslash double-escaping ambiguity across SQL modes.
 */
public final class SqlLikeUtils {

    private SqlLikeUtils() {
    }

    public static String escape(String raw) {
        if (raw == null || raw.isBlank()) {
            return null;
        }
        return raw.trim()
                .replace("!", "!!")
                .replace("%", "!%")
                .replace("_", "!_");
    }
}
