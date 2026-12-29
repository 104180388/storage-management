package com.bookstore.warehouse.repository;

import com.bookstore.warehouse.entity.Supplier;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface SupplierRepository extends JpaRepository<Supplier, Long> {
    boolean existsByTaxCode(String taxCode);
    boolean existsByTaxCodeAndIdNot(String taxCode, Long id);
    List<Supplier> findAllByOrderByNameAsc();
}
