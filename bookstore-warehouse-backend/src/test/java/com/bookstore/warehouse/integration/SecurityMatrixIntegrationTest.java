package com.bookstore.warehouse.integration;

import com.bookstore.warehouse.dto.request.LoginRequest;
import com.bookstore.warehouse.entity.Role;
import com.bookstore.warehouse.entity.User;
import com.bookstore.warehouse.repository.UserRepository;
import com.bookstore.warehouse.security.UserPrincipal;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.testcontainers.service.connection.ServiceConnection;
import org.springframework.http.MediaType;
import org.springframework.mock.web.MockHttpSession;
import org.springframework.security.core.context.SecurityContext;
import org.springframework.security.test.context.support.WithMockUser;
import org.springframework.security.web.context.HttpSessionSecurityContextRepository;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import org.testcontainers.containers.MySQLContainer;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.user;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest
@AutoConfigureMockMvc
@Testcontainers
class SecurityMatrixIntegrationTest {

    @Container
    @ServiceConnection
    static MySQLContainer<?> mysql = new MySQLContainer<>("mysql:8.0")
            .withDatabaseName("bookstore_wms_sec_test")
            .withUsername("test_user")
            .withPassword("test_pass");

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private ObjectMapper objectMapper;

    @Autowired
    private UserRepository userRepository;

    @Test
    void apiWithoutJwtToken_returns401Json() throws Exception {
        mockMvc.perform(get("/api/v1/books"))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.success").value(false));
    }

    @Test
    void jwtLoginAndRefreshTokenFlow_worksEndToEnd() throws Exception {
        MvcResult loginResult = mockMvc.perform(post("/api/v1/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(new LoginRequest("admin", "admin123"))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true))
                .andExpect(jsonPath("$.data.accessToken").isNotEmpty())
                .andExpect(jsonPath("$.data.refreshToken").isNotEmpty())
                .andReturn();

        JsonNode data = objectMapper.readTree(loginResult.getResponse().getContentAsString()).get("data");
        String accessToken = data.get("accessToken").asText();
        String refreshToken = data.get("refreshToken").asText();
        assertThat(data.get("expiresIn").asLong()).isEqualTo(900L);

        mockMvc.perform(get("/api/v1/books")
                        .header("Authorization", "Bearer " + accessToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.content").isArray());

        MvcResult refreshResult = mockMvc.perform(post("/api/v1/auth/refresh")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"refreshToken\":\"" + refreshToken + "\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.accessToken").isNotEmpty())
                .andReturn();

        String newRefreshToken = objectMapper.readTree(refreshResult.getResponse().getContentAsString())
                .get("data").get("refreshToken").asText();
        assertThat(newRefreshToken).isNotEqualTo(refreshToken);
    }

    @Test
    void jwtLogout_immediatelyRevokesAccessTokenAndRefreshToken() throws Exception {
        MvcResult loginResult = mockMvc.perform(post("/api/v1/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(new LoginRequest("admin", "admin123"))))
                .andExpect(status().isOk())
                .andReturn();

        JsonNode data = objectMapper.readTree(loginResult.getResponse().getContentAsString()).get("data");
        String accessToken = data.get("accessToken").asText();
        String refreshToken = data.get("refreshToken").asText();

        // Works before logout
        mockMvc.perform(get("/api/v1/auth/me")
                        .header("Authorization", "Bearer " + accessToken))
                .andExpect(status().isOk());

        // Logout with both Bearer access token and refresh token
        mockMvc.perform(post("/api/v1/auth/logout")
                        .header("Authorization", "Bearer " + accessToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"refreshToken\":\"" + refreshToken + "\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true));

        // Access token is immediately rejected with 401
        mockMvc.perform(get("/api/v1/auth/me")
                        .header("Authorization", "Bearer " + accessToken))
                .andExpect(status().isUnauthorized());

        mockMvc.perform(get("/api/v1/books")
                        .header("Authorization", "Bearer " + accessToken))
                .andExpect(status().isUnauthorized());

        // Refresh token is also revoked
        mockMvc.perform(post("/api/v1/auth/refresh")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"refreshToken\":\"" + refreshToken + "\"}"))
                .andExpect(status().isUnauthorized());

        // Repeated logout is idempotent
        mockMvc.perform(post("/api/v1/auth/logout")
                        .header("Authorization", "Bearer " + accessToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"refreshToken\":\"" + refreshToken + "\"}"))
                .andExpect(status().isOk());
    }

    @Test
    @WithMockUser(username = "staff", roles = "STAFF")
    void staffRole_cannotApproveTransactionsOrManageBooksOrViewLogs() throws Exception {
        mockMvc.perform(put("/api/v1/transactions/1/approve"))
                .andExpect(status().isForbidden());

        mockMvc.perform(put("/api/v1/transactions/1/cancel"))
                .andExpect(status().isForbidden());

        mockMvc.perform(get("/api/v1/books/1/logs"))
                .andExpect(status().isForbidden());

        mockMvc.perform(get("/api/v1/users"))
                .andExpect(status().isForbidden());

        mockMvc.perform(post("/api/v1/books")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "isbn13": "9786041000995",
                                  "sku": "BK-DENIED",
                                  "title": "Blocked Book",
                                  "author": "Author",
                                  "categoryId": 1,
                                  "shelfLocation": "Z1-01",
                                  "minStockLevel": 5,
                                  "unitPrice": 50000
                                }
                                """))
                .andExpect(status().isForbidden());
    }

    @Test
    @WithMockUser(username = "manager", roles = "MANAGER")
    void managerRole_cannotManageUsersOrDeleteBooks() throws Exception {
        mockMvc.perform(get("/api/v1/users"))
                .andExpect(status().isForbidden());

        mockMvc.perform(delete("/api/v1/books/1"))
                .andExpect(status().isForbidden());

        // Manager CAN view stock card logs
        mockMvc.perform(get("/api/v1/books/1/logs"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true));
    }

    @Test
    void ajaxEndpoints_enforceSessionAndCsrfProtection() throws Exception {
        // Unauthenticated AJAX call -> 401 JSON (not 302 login redirect)
        mockMvc.perform(get("/ajax/books/lookup").param("isbn", "9786041000018"))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.success").value(false));
    }

    @Test
    @WithMockUser(username = "staff", roles = "STAFF")
    void ajaxEndpoints_workWithSessionAndRequireCsrfForPatch() throws Exception {
        // GET lookup under Web MVC chain works for STAFF
        mockMvc.perform(get("/ajax/books/lookup").param("isbn", "9786041000018"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.isbn13").value("9786041000018"));

        // PATCH without CSRF token must be blocked with 403 Forbidden
        mockMvc.perform(patch("/ajax/books/1/location")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"shelfLocation\":\"A9-99\"}"))
                .andExpect(status().isForbidden());

        // PATCH with valid CSRF token succeeds and updates shelf location
        mockMvc.perform(patch("/ajax/books/1/location")
                        .with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"shelfLocation\":\"A1-09\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.shelfLocation").value("A1-09"));
    }

    @Test
    @WithMockUser(username = "admin", roles = "ADMIN")
    void duplicateIsbnReturns409AndInvalidIsbnReturns400() throws Exception {
        // Duplicate ISBN -> 409 Conflict
        mockMvc.perform(post("/api/v1/books")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "isbn13": "9786041000018",
                                  "sku": "BK-DUP-001",
                                  "title": "Duplicate ISBN",
                                  "author": "Tester",
                                  "categoryId": 1,
                                  "shelfLocation": "A1-05",
                                  "minStockLevel": 5,
                                  "unitPrice": 50000
                                }
                                """))
                .andExpect(status().isConflict());

        // Invalid ISBN check digit -> 400 Bad Request
        mockMvc.perform(post("/api/v1/books")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "isbn13": "9786041000019",
                                  "sku": "BK-BAD-ISBN",
                                  "title": "Invalid ISBN",
                                  "author": "Tester",
                                  "categoryId": 1,
                                  "shelfLocation": "A1-05",
                                  "minStockLevel": 5,
                                  "unitPrice": 50000
                                }
                                """))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.errors.isbn13").isNotEmpty());
    }

    @Test
    @WithMockUser(username = "admin", roles = "ADMIN")
    void booksPagination_isDeterministicWithoutDuplicatesOrMissingBooks() throws Exception {
        MvcResult page0 = mockMvc.perform(get("/api/v1/books").param("page", "0").param("size", "10"))
                .andExpect(status().isOk())
                .andReturn();
        MvcResult page1 = mockMvc.perform(get("/api/v1/books").param("page", "1").param("size", "10"))
                .andExpect(status().isOk())
                .andReturn();

        JsonNode content0 = objectMapper.readTree(page0.getResponse().getContentAsString()).path("data").path("content");
        JsonNode content1 = objectMapper.readTree(page1.getResponse().getContentAsString()).path("data").path("content");
        int totalElements = objectMapper.readTree(page0.getResponse().getContentAsString()).path("data").path("totalElements").asInt();

        java.util.Set<Long> seenIds = new java.util.HashSet<>();
        content0.forEach(n -> seenIds.add(n.get("id").asLong()));
        content1.forEach(n -> seenIds.add(n.get("id").asLong()));

        assertThat(content0.size() + content1.size()).isEqualTo(totalElements);
        assertThat(seenIds).hasSize(totalElements);
    }

    @Test
    @WithMockUser(username = "staff", roles = "STAFF")
    void staffDashboardHidesTotalInventoryValueAndPopulatesRecentTotals() throws Exception {
        mockMvc.perform(get("/api/v1/reports/dashboard").param("days", "14"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.totalInventoryValue").value(org.hamcrest.Matchers.nullValue()))
                .andExpect(jsonPath("$.data.recentTransactions[0].totalItems").value(org.hamcrest.Matchers.greaterThan(0)))
                .andExpect(jsonPath("$.data.recentTransactions[0].totalQuantity").value(org.hamcrest.Matchers.greaterThan(0)));
    }

    @Test
    @WithMockUser(username = "admin", roles = "ADMIN")
    void mvcNotFoundRendersHtmlErrorPageInsteadOfJson() throws Exception {
        mockMvc.perform(get("/admin/transactions/999999/print"))
                .andExpect(status().isNotFound())
                .andExpect(content().contentTypeCompatibleWith(MediaType.TEXT_HTML))
                .andExpect(content().string(org.hamcrest.Matchers.containsString("Không tìm thấy phiếu kho ID=999999")));

        mockMvc.perform(get("/admin/transactions"))
                .andExpect(status().isOk())
                .andExpect(content().string(org.hamcrest.Matchers.containsString(">Nhập kho</option>")))
                .andExpect(content().string(org.hamcrest.Matchers.containsString(">Chờ duyệt</option>")));
    }

    @Test
    @WithMockUser(username = "admin", roles = "ADMIN")
    void toggleUserStatusWithEmptyBodyReturns400AndDeleteInStockBookReturns400() throws Exception {
        mockMvc.perform(patch("/api/v1/users/2/status")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.errors.active").isNotEmpty());

        mockMvc.perform(delete("/api/v1/books/1"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.message").value(org.hamcrest.Matchers.containsString("đang còn tồn kho")));
    }

    @Test
    @WithMockUser(username = "admin", roles = "ADMIN")
    void globalExceptionHandlerHandles404_405_415_faviconAndSanitizesTypeMismatch() throws Exception {
        mockMvc.perform(get("/api/v1/non-existent-endpoint"))
                .andExpect(status().isNotFound())
                .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_JSON))
                .andExpect(jsonPath("$.success").value(false));

        mockMvc.perform(delete("/api/v1/auth/login"))
                .andExpect(status().isMethodNotAllowed())
                .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_JSON))
                .andExpect(jsonPath("$.success").value(false));

        mockMvc.perform(post("/api/v1/books")
                        .contentType(MediaType.TEXT_PLAIN)
                        .content("not-json"))
                .andExpect(status().isUnsupportedMediaType())
                .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_JSON))
                .andExpect(jsonPath("$.success").value(false));

        mockMvc.perform(get("/api/v1/transactions").param("type", "INVALID_TYPE"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.success").value(false))
                .andExpect(jsonPath("$.message").value(org.hamcrest.Matchers.containsString("type")))
                .andExpect(jsonPath("$.message").value(org.hamcrest.Matchers.not(
                        org.hamcrest.Matchers.containsString("com.bookstore.warehouse"))));

        mockMvc.perform(get("/favicon.ico"))
                .andExpect(status().isOk());

        mockMvc.perform(get("/admin/non-existent-page"))
                .andExpect(status().isNotFound())
                .andExpect(content().contentTypeCompatibleWith(MediaType.TEXT_HTML));
    }

    @Test
    @WithMockUser(username = "staff", roles = "STAFF")
    void deactivatedUserIsImmediatelyBlockedOnMvcAndAjaxSessions() throws Exception {
        User staff = userRepository.findByUsername("staff").orElseThrow();
        staff.setActive(false);
        userRepository.saveAndFlush(staff);
        try {
            mockMvc.perform(get("/ajax/books/lookup").param("isbn", "9786041000018"))
                    .andExpect(status().isUnauthorized())
                    .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_JSON))
                    .andExpect(jsonPath("$.success").value(false))
                    .andExpect(jsonPath("$.message").value(org.hamcrest.Matchers.containsString("vô hiệu hóa")));

            mockMvc.perform(get("/admin/quick-check"))
                    .andExpect(status().is3xxRedirection())
                    .andExpect(redirectedUrl("/admin/login?error"));
        } finally {
            staff.setActive(true);
            userRepository.saveAndFlush(staff);
        }
    }

    @Test
    @WithMockUser(username = "admin", roles = "ADMIN")
    void searchEndpointsEscapeSqlLikeWildcards() throws Exception {
        mockMvc.perform(get("/api/v1/books").param("keyword", "%"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.totalElements").value(0));

        mockMvc.perform(get("/api/v1/books").param("keyword", "_"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.totalElements").value(0));

        mockMvc.perform(get("/api/v1/users").param("keyword", "%"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.totalElements").value(0));
    }

    @Test
    @WithMockUser(username = "admin", roles = "ADMIN")
    void createUserRejectsWhitespaceAndInvalidUsernameCharacters() throws Exception {
        mockMvc.perform(post("/api/v1/users")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "username": "bad user!",
                                  "password": "password123",
                                  "fullName": "Bad Username",
                                  "role": "ROLE_STAFF",
                                  "active": true
                                }
                                """))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.errors.username").isNotEmpty());
    }

    @Test
    void passwordResetInvalidatesActiveSessionAndRoleChangeSyncsAuthoritiesImmediately() throws Exception {
        // 1. Log in as staff through real MVC form login to populate session with UserPrincipal
        MvcResult loginResult = mockMvc.perform(post("/admin/login")
                        .with(csrf())
                        .param("username", "staff")
                        .param("password", "staff123"))
                .andExpect(status().is3xxRedirection())
                .andReturn();
        MockHttpSession session = (MockHttpSession) loginResult.getRequest().getSession(false);
        assertThat(session).isNotNull();

        User staff = userRepository.findByUsername("staff").orElseThrow();
        String originalHash = staff.getPasswordHash();
        Role originalRole = staff.getRole();

        try {
            // 2. Role promotion/change in DB must sync authorities into live session on next request
            staff.setRole(Role.ROLE_MANAGER);
            userRepository.saveAndFlush(staff);

            mockMvc.perform(get("/ajax/books/lookup").session(session).param("isbn", "9786041000018"))
                    .andExpect(status().isOk());

            SecurityContext updatedCtx = (SecurityContext) session.getAttribute(
                    HttpSessionSecurityContextRepository.SPRING_SECURITY_CONTEXT_KEY);
            assertThat(updatedCtx).isNotNull();
            assertThat(updatedCtx.getAuthentication().getPrincipal()).isInstanceOf(UserPrincipal.class);
            assertThat(((UserPrincipal) updatedCtx.getAuthentication().getPrincipal()).getRole())
                    .isEqualTo(Role.ROLE_MANAGER);

            // 3. Admin password reset must immediately invalidate the existing MVC/AJAX session
            staff.setPasswordHash("$2a$10$resetHashThatDoesNotMatchPreviousSessionHash00000000000000");
            userRepository.saveAndFlush(staff);

            mockMvc.perform(get("/ajax/books/lookup").session(session).param("isbn", "9786041000018"))
                    .andExpect(status().isUnauthorized())
                    .andExpect(jsonPath("$.success").value(false));

            // Also verify direct MVC request with stale UserPrincipal redirects to /admin/login?error
            User staleSnapshot = new User(staff.getUsername(), originalHash, staff.getFullName(), originalRole, true);
            staleSnapshot.setId(staff.getId());
            mockMvc.perform(get("/admin/quick-check").with(user(new UserPrincipal(staleSnapshot))))
                    .andExpect(status().is3xxRedirection())
                    .andExpect(redirectedUrl("/admin/login?error"));
        } finally {
            staff.setPasswordHash(originalHash);
            staff.setRole(originalRole);
            userRepository.saveAndFlush(staff);
        }
    }

    @Test
    void staffMyDecisionsReturnsOnlyOwnCompletedOrCancelledTransactions() throws Exception {
        // 1. Unauthenticated access must be rejected with 401
        mockMvc.perform(get("/api/v1/transactions/my-decisions"))
                .andExpect(status().isUnauthorized());

        // 2. Staff creates a new PENDING inbound slip
        MvcResult createResult = mockMvc.perform(post("/api/v1/transactions")
                        .with(user("staff").roles("STAFF"))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "type": "INBOUND",
                                  "supplierId": 1,
                                  "note": "IT test staff notification",
                                  "items": [{ "bookId": 1, "quantity": 1, "unitCost": 65000 }]
                                }
                                """))
                .andExpect(status().isCreated())
                .andReturn();
        JsonNode createdData = objectMapper.readTree(createResult.getResponse().getContentAsString()).path("data");
        long txId = createdData.path("id").asLong();
        String txCode = createdData.path("code").asText();

        User staffUser = userRepository.findByUsername("staff").orElseThrow();

        // 3. While PENDING, it must NOT appear in staff's /my-decisions
        MvcResult beforeResult = mockMvc.perform(get("/api/v1/transactions/my-decisions")
                        .with(user("staff").roles("STAFF")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true))
                .andReturn();
        JsonNode beforeList = objectMapper.readTree(beforeResult.getResponse().getContentAsString()).path("data");
        for (JsonNode item : beforeList) {
            assertThat(item.path("createdByName").asText()).isEqualTo(staffUser.getFullName());
            assertThat(item.path("status").asText()).isIn("COMPLETED", "CANCELLED");
            assertThat(item.path("id").asLong()).isNotEqualTo(txId);
        }

        // 4. Manager cancels (rejects) the staff slip with mandatory reason
        mockMvc.perform(put("/api/v1/transactions/" + txId + "/cancel")
                        .with(user("manager").roles("MANAGER"))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"rejectionReason\":\"Hủy phiếu kiểm thử thông báo\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.status").value("CANCELLED"));

        // 5. Immediately after rejection, it must appear at index 0 of staff's /my-decisions
        mockMvc.perform(get("/api/v1/transactions/my-decisions")
                        .with(user("staff").roles("STAFF")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data[0].id").value(txId))
                .andExpect(jsonPath("$.data[0].code").value(txCode))
                .andExpect(jsonPath("$.data[0].status").value("CANCELLED"))
                .andExpect(jsonPath("$.data[0].approvedByName").isNotEmpty())
                .andExpect(jsonPath("$.data[0].completedAt").isNotEmpty());
    }

    @Test
    void approvalHistoryFiltersAndRejectionReason_workEndToEnd() throws Exception {
        // 1. Staff creates an inbound PENDING slip
        MvcResult createResult = mockMvc.perform(post("/api/v1/transactions")
                        .with(user("staff").roles("STAFF"))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "type": "INBOUND",
                                  "supplierId": 1,
                                  "note": "IT test approval history",
                                  "items": [{ "bookId": 1, "quantity": 2, "unitCost": 65000 }]
                                }
                                """))
                .andExpect(status().isCreated())
                .andReturn();
        JsonNode createdData = objectMapper.readTree(createResult.getResponse().getContentAsString()).path("data");
        long txId = createdData.path("id").asLong();

        // 1b. Newly created PENDING slip (approvedBy IS NULL) MUST appear in both manager pending queue & staff createdByMe queue
        mockMvc.perform(get("/api/v1/transactions")
                        .with(user("manager").roles("MANAGER"))
                        .param("status", "PENDING"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.content[0].id").value(txId));

        mockMvc.perform(get("/api/v1/transactions")
                        .with(user("staff").roles("STAFF"))
                        .param("createdByMe", "true")
                        .param("status", "PENDING"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.content[0].id").value(txId));

        // 2. Manager cannot reject without reason (empty body, {}, blank string) or reason > 500 chars (400)
        mockMvc.perform(put("/api/v1/transactions/" + txId + "/cancel")
                        .with(user("manager").roles("MANAGER")))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.message").value(org.hamcrest.Matchers.containsString("Lý do từ chối")));

        mockMvc.perform(put("/api/v1/transactions/" + txId + "/cancel")
                        .with(user("manager").roles("MANAGER"))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.errors.rejectionReason").isNotEmpty());

        mockMvc.perform(put("/api/v1/transactions/" + txId + "/cancel")
                        .with(user("manager").roles("MANAGER"))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"rejectionReason\":\"   \"}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.errors.rejectionReason").isNotEmpty());

        String tooLong = "x".repeat(501);
        mockMvc.perform(put("/api/v1/transactions/" + txId + "/cancel")
                        .with(user("manager").roles("MANAGER"))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"rejectionReason\":\"" + tooLong + "\"}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.errors.rejectionReason").isNotEmpty());

        // 3. Staff cannot reject/cancel (403)
        mockMvc.perform(put("/api/v1/transactions/" + txId + "/cancel")
                        .with(user("staff").roles("STAFF"))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"rejectionReason\":\"Không có quyền\"}"))
                .andExpect(status().isForbidden());

        // 4. Manager rejects with valid reason
        String reason = "Sai đơn giá nhập từ NCC";
        mockMvc.perform(put("/api/v1/transactions/" + txId + "/cancel")
                        .with(user("manager").roles("MANAGER"))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"rejectionReason\":\"" + reason + "\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.status").value("CANCELLED"))
                .andExpect(jsonPath("$.data.rejectionReason").value(reason));

        // 5. Detail endpoint returns rejectionReason
        mockMvc.perform(get("/api/v1/transactions/" + txId)
                        .with(user("staff").roles("STAFF")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.rejectionReason").value(reason));

        // 6. Staff createdByMe + status=CANCELLED returns rejected slip
        mockMvc.perform(get("/api/v1/transactions")
                        .with(user("staff").roles("STAFF"))
                        .param("createdByMe", "true")
                        .param("status", "CANCELLED"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.content[0].id").value(txId))
                .andExpect(jsonPath("$.data.content[0].rejectionReason").value(reason));

        // 7. Manager decidedOnly + approvedByMe + sortBy=completedAt returns slip at index 0
        mockMvc.perform(get("/api/v1/transactions")
                        .with(user("manager").roles("MANAGER"))
                        .param("decidedOnly", "true")
                        .param("approvedByMe", "true")
                        .param("sortBy", "completedAt"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.content[0].id").value(txId))
                .andExpect(jsonPath("$.data.content[0].rejectionReason").value(reason));

        // 8. Keyword search matches rejectionReason
        mockMvc.perform(get("/api/v1/transactions")
                        .with(user("manager").roles("MANAGER"))
                        .param("keyword", "Sai đơn giá"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.content[0].id").value(txId));

        // 9. Staff /my-decisions includes rejectionReason
        mockMvc.perform(get("/api/v1/transactions/my-decisions")
                        .with(user("staff").roles("STAFF")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data[0].id").value(txId))
                .andExpect(jsonPath("$.data[0].rejectionReason").value(reason));

        // 10. Approval summary counters work for staff (scoped) and manager (global + decidedByMe)
        mockMvc.perform(get("/api/v1/transactions/approval-summary")
                        .with(user("staff").roles("STAFF")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.myCancelled").value(org.hamcrest.Matchers.greaterThanOrEqualTo(1)))
                .andExpect(jsonPath("$.data.pendingTotal").value(0));

        mockMvc.perform(get("/api/v1/transactions/approval-summary")
                        .with(user("manager").roles("MANAGER")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.cancelledTotal").value(org.hamcrest.Matchers.greaterThanOrEqualTo(1)))
                .andExpect(jsonPath("$.data.decidedByMeCancelled").value(org.hamcrest.Matchers.greaterThanOrEqualTo(1)));

        // 11. MVC printable slip displays rejection reason
        mockMvc.perform(get("/admin/transactions/" + txId + "/print")
                        .with(user("manager").roles("MANAGER")))
                .andExpect(status().isOk())
                .andExpect(content().contentTypeCompatibleWith(MediaType.TEXT_HTML))
                .andExpect(content().string(org.hamcrest.Matchers.containsString(reason)));
    }

    @Test
    @WithMockUser(username = "staff", roles = "STAFF")
    void createOutbound_exceedingAvailableStock_returns409Immediately() throws Exception {
        MvcResult bookResult = mockMvc.perform(get("/api/v1/books/1"))
                .andExpect(status().isOk())
                .andReturn();
        int currentStock = objectMapper.readTree(bookResult.getResponse().getContentAsString())
                .path("data").path("stockQuantity").asInt();
        int requested = currentStock + 1;

        mockMvc.perform(post("/api/v1/transactions")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "type": "OUTBOUND",
                                  "outboundReason": "RETAIL_COUNTER",
                                  "note": "Test vượt tồn lúc tạo",
                                  "items": [{ "bookId": 1, "quantity": %d, "unitCost": 65000 }]
                                }
                                """.formatted(requested)))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.success").value(false))
                .andExpect(jsonPath("$.errors.availableQuantity").value(currentStock))
                .andExpect(jsonPath("$.errors.requestedQuantity").value(requested));
    }
}
