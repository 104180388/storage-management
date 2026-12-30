package com.bookstore.warehouse.controller.web;

import com.bookstore.warehouse.dto.response.PageResponse;
import com.bookstore.warehouse.dto.response.TransactionResponse;
import com.bookstore.warehouse.entity.TransactionStatus;
import com.bookstore.warehouse.entity.TransactionType;
import com.bookstore.warehouse.service.ReportService;
import com.bookstore.warehouse.service.StockTransactionService;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.stereotype.Controller;
import org.springframework.ui.Model;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.ModelAttribute;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestParam;

@Controller
public class AdminWebController {

    private final ReportService reportService;
    private final StockTransactionService transactionService;
    private final String frontendUrl;

    public AdminWebController(
            ReportService reportService,
            StockTransactionService transactionService,
            @Value("${app.frontend-url:http://localhost:5173}") String frontendUrl) {
        this.reportService = reportService;
        this.transactionService = transactionService;
        this.frontendUrl = frontendUrl;
    }

    @ModelAttribute("frontendUrl")
    public String frontendUrl() {
        return frontendUrl;
    }

    @GetMapping("/")
    public String home() {
        return "redirect:/admin/quick-check";
    }

    @GetMapping("/admin/login")
    public String loginPage() {
        return "admin/login";
    }

    @GetMapping("/admin/quick-check")
    @PreAuthorize("hasAnyRole('ADMIN', 'MANAGER', 'STAFF')")
    public String quickCheckPage(Model model) {
        model.addAttribute("lowStockBooks", reportService.getLowStockBooks());
        PageResponse<TransactionResponse> recent = transactionService.searchTransactions(
                null, null, null, null, null,
                PageRequest.of(0, 8, Sort.by(Sort.Direction.DESC, "createdAt")));
        model.addAttribute("recentTransactions", recent.content());
        return "admin/quick-check";
    }

    @GetMapping("/admin/transactions")
    @PreAuthorize("hasAnyRole('ADMIN', 'MANAGER', 'STAFF')")
    public String transactionsPage(
            @RequestParam(required = false) TransactionType type,
            @RequestParam(required = false) TransactionStatus status,
            @RequestParam(required = false) String keyword,
            @RequestParam(defaultValue = "0") int page,
            Model model) {
        PageResponse<TransactionResponse> result = transactionService.searchTransactions(
                type, status, keyword, null, null,
                PageRequest.of(Math.max(0, page), 15, Sort.by(Sort.Direction.DESC, "createdAt")));
        model.addAttribute("transactionsPage", result);
        model.addAttribute("selectedType", type);
        model.addAttribute("selectedStatus", status);
        model.addAttribute("keyword", keyword);
        model.addAttribute("types", TransactionType.values());
        model.addAttribute("statuses", TransactionStatus.values());
        return "admin/transactions";
    }

    @GetMapping("/admin/transactions/{id}/print")
    @PreAuthorize("hasAnyRole('ADMIN', 'MANAGER', 'STAFF')")
    public String printTransaction(@PathVariable Long id, Model model) {
        TransactionResponse tx = transactionService.getTransactionDetail(id);
        model.addAttribute("tx", tx);
        return "admin/transaction-print";
    }
}
