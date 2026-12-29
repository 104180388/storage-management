package com.bookstore.warehouse.exception;

public class InsufficientStockException extends RuntimeException {
    private final String isbn13;
    private final String sku;
    private final int availableQuantity;
    private final int requestedQuantity;

    public InsufficientStockException(String isbn13, String sku, String title, int availableQuantity, int requestedQuantity) {
        super(String.format("Không đủ tồn kho cho sách '%s' (ISBN: %s, SKU: %s): tồn hiện tại %d, yêu cầu xuất %d",
                title, isbn13, sku, availableQuantity, requestedQuantity));
        this.isbn13 = isbn13;
        this.sku = sku;
        this.availableQuantity = availableQuantity;
        this.requestedQuantity = requestedQuantity;
    }

    public String getIsbn13() {
        return isbn13;
    }

    public String getSku() {
        return sku;
    }

    public int getAvailableQuantity() {
        return availableQuantity;
    }

    public int getRequestedQuantity() {
        return requestedQuantity;
    }
}
