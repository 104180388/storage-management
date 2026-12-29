package com.bookstore.warehouse.service;

import com.bookstore.warehouse.dto.request.SupplierRequest;
import com.bookstore.warehouse.dto.response.SupplierResponse;
import com.bookstore.warehouse.entity.Supplier;
import com.bookstore.warehouse.exception.DuplicateResourceException;
import com.bookstore.warehouse.exception.InvalidBusinessOperationException;
import com.bookstore.warehouse.exception.ResourceNotFoundException;
import com.bookstore.warehouse.repository.StockTransactionRepository;
import com.bookstore.warehouse.repository.SupplierRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;

@Service
public class SupplierService {

    private final SupplierRepository supplierRepository;
    private final StockTransactionRepository stockTransactionRepository;

    public SupplierService(
            SupplierRepository supplierRepository,
            StockTransactionRepository stockTransactionRepository) {
        this.supplierRepository = supplierRepository;
        this.stockTransactionRepository = stockTransactionRepository;
    }

    @Transactional(readOnly = true)
    public List<SupplierResponse> getAllSuppliers() {
        return supplierRepository.findAllByOrderByNameAsc().stream()
                .map(SupplierResponse::from)
                .toList();
    }

    @Transactional
    public SupplierResponse createSupplier(SupplierRequest request) {
        String taxCode = trimToNull(request.taxCode());
        if (taxCode != null && supplierRepository.existsByTaxCode(taxCode)) {
            throw new DuplicateResourceException("Mã số thuế nhà cung cấp đã tồn tại: " + taxCode);
        }
        Supplier supplier = new Supplier(
                request.name().trim(),
                trimToNull(request.phone()),
                trimToNull(request.email()),
                trimToNull(request.address()),
                taxCode
        );
        return SupplierResponse.from(supplierRepository.save(supplier));
    }

    @Transactional
    public SupplierResponse updateSupplier(Long id, SupplierRequest request) {
        Supplier supplier = supplierRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy nhà cung cấp ID=" + id));

        String taxCode = trimToNull(request.taxCode());
        if (taxCode != null && supplierRepository.existsByTaxCodeAndIdNot(taxCode, id)) {
            throw new DuplicateResourceException("Mã số thuế nhà cung cấp đã tồn tại: " + taxCode);
        }

        supplier.setName(request.name().trim());
        supplier.setPhone(trimToNull(request.phone()));
        supplier.setEmail(trimToNull(request.email()));
        supplier.setAddress(trimToNull(request.address()));
        supplier.setTaxCode(taxCode);
        return SupplierResponse.from(supplierRepository.save(supplier));
    }

    @Transactional
    public void deleteSupplier(Long id) {
        Supplier supplier = supplierRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy nhà cung cấp ID=" + id));
        if (stockTransactionRepository.existsBySupplierId(id)) {
            throw new InvalidBusinessOperationException("Không thể xóa nhà cung cấp đã phát sinh phiếu kho");
        }
        supplierRepository.delete(supplier);
    }

    private String trimToNull(String value) {
        return (value == null || value.isBlank()) ? null : value.trim();
    }
}
