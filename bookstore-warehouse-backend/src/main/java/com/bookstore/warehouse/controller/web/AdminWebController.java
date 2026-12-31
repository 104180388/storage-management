package com.bookstore.warehouse.controller.web;

import com.bookstore.warehouse.dto.response.PageResponse;
import com.bookstore.warehouse.dto.response.TransactionItemResponse;
import com.bookstore.warehouse.dto.response.TransactionResponse;
import com.bookstore.warehouse.entity.OutboundReason;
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

import java.time.ZoneId;
import java.util.Map;

@Controller
public class AdminWebController {

    private static final ZoneId VN_ZONE = ZoneId.of("Asia/Ho_Chi_Minh");

    private static final Map<String, String> TYPE_LABELS = Map.of(
            TransactionType.INBOUND.name(), "Nhập kho",
            TransactionType.OUTBOUND.name(), "Xuất kho",
            TransactionType.ADJUSTMENT.name(), "Kiểm kê"
    );

    private static final Map<String, String> STATUS_LABELS = Map.of(
            TransactionStatus.PENDING.name(), "Chờ duyệt",
            TransactionStatus.COMPLETED.name(), "Hoàn tất",
            TransactionStatus.CANCELLED.name(), "Đã hủy"
    );

    private static final Map<String, String> REASON_LABELS = Map.of(
            OutboundReason.RETAIL_COUNTER.name(), "Xuất quầy bán lẻ",
            OutboundReason.WHOLESALE_ORDER.name(), "Xuất đơn sỉ",
            OutboundReason.ONLINE_ORDER.name(), "Xuất đơn hàng online",
            OutboundReason.RETURN_DEFECTIVE.name(), "Trả hàng lỗi về NCC",
            OutboundReason.OTHER.name(), "Lý do khác"
    );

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

    @ModelAttribute("vnZone")
    public ZoneId vnZone() {
        return VN_ZONE;
    }

    @ModelAttribute("typeLabels")
    public Map<String, String> typeLabels() {
        return TYPE_LABELS;
    }

    @ModelAttribute("statusLabels")
    public Map<String, String> statusLabels() {
        return STATUS_LABELS;
    }

    @ModelAttribute("reasonLabels")
    public Map<String, String> reasonLabels() {
        return REASON_LABELS;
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
                PageRequest.of(0, 8, Sort.by(Sort.Direction.DESC, "createdAt").and(Sort.by(Sort.Direction.DESC, "id"))));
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
            @RequestParam(defaultValue = "15") int size,
            Model model) {
        int safePage = Math.max(0, page);
        int safeSize = Math.min(Math.max(1, size), 100);
        Sort sort = Sort.by(Sort.Direction.DESC, "createdAt").and(Sort.by(Sort.Direction.DESC, "id"));
        PageResponse<TransactionResponse> result = transactionService.searchTransactions(
                type, status, keyword, null, null,
                PageRequest.of(safePage, safeSize, sort));
        if (result.totalPages() > 0 && safePage >= result.totalPages()) {
            safePage = result.totalPages() - 1;
            result = transactionService.searchTransactions(
                    type, status, keyword, null, null,
                    PageRequest.of(safePage, safeSize, sort));
        }
        model.addAttribute("transactionsPage", result);
        model.addAttribute("selectedType", type);
        model.addAttribute("selectedStatus", status);
        model.addAttribute("keyword", keyword);
        model.addAttribute("pageSize", safeSize);
        model.addAttribute("types", TransactionType.values());
        model.addAttribute("statuses", TransactionStatus.values());
        return "admin/transactions";
    }

    @GetMapping("/admin/transactions/{id}/print")
    @PreAuthorize("hasAnyRole('ADMIN', 'MANAGER', 'STAFF')")
    public String printTransaction(@PathVariable Long id, Model model) {
        TransactionResponse tx = transactionService.getTransactionDetail(id);
        long netQuantity = tx.items().stream().mapToLong(TransactionItemResponse::quantity).sum();
        model.addAttribute("tx", tx);
        model.addAttribute("netQuantity", netQuantity);
        return "admin/transaction-print";
    }
}
