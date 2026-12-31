$(function () {
    const csrfToken = $('meta[name="_csrf"]').attr('content');
    const csrfHeader = $('meta[name="_csrf_header"]').attr('content') || 'X-CSRF-TOKEN';

    const $isbnInput = $('#isbn-input');
    const $autocompleteList = $('#autocomplete-list');
    const $status = $('#lookup-status');
    const $resultCard = $('#book-result-card');
    const $locationInput = $('#new-shelf-location');
    const $bookIdInput = $('#selected-book-id');

    let debounceTimer = null;
    let autocompleteXhr = null;
    let lookupXhr = null;

    const SESSION_EXPIRED_MSG =
        'Phiên làm việc hoặc mã bảo mật CSRF đã hết hạn. Vui lòng tải lại trang (F5) để đăng nhập lại.';

    function extractAjaxError(xhr, fallback) {
        if (xhr && (xhr.status === 401 || xhr.status === 403)) {
            return SESSION_EXPIRED_MSG;
        }
        const res = xhr && xhr.responseJSON;
        if (res && res.errors && typeof res.errors === 'object' && !Array.isArray(res.errors)) {
            const details = Object.values(res.errors).filter(Boolean);
            if (details.length > 0) {
                return (res.message ? res.message + ': ' : '') + details.join('; ');
            }
        }
        if (res && res.message) {
            return res.message;
        }
        return fallback;
    }

    function formatCurrency(value) {
        const num = Number(value || 0);
        return new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND' }).format(num);
    }

    function showStatus(type, message) {
        $status
            .removeClass('hidden info success error')
            .addClass(type)
            .text(message);
    }

    function abortLookup() {
        if (lookupXhr) {
            lookupXhr.abort();
            lookupXhr = null;
        }
    }

    function hideAutocomplete() {
        clearTimeout(debounceTimer);
        if (autocompleteXhr) {
            autocompleteXhr.abort();
            autocompleteXhr = null;
        }
        $autocompleteList.addClass('hidden').empty();
    }

    function isLikelyIsbn13(raw) {
        const value = String(raw || '').trim();
        if (!/^[\d\-\s]+$/.test(value)) {
            return false;
        }
        const digits = value.replace(/[\s-]+/g, '');
        return digits.length === 13 && (digits.startsWith('978') || digits.startsWith('979'));
    }

    function stockBadgeClass(book) {
        if (book.stockQuantity <= 0) return 'badge-danger';
        if (book.stockQuantity <= book.minStockLevel) return 'badge-warning';
        return 'badge-success';
    }

    function renderBook(book) {
        $bookIdInput.val(book.id);
        $('#res-title').text(book.title);
        $('#res-author-cat').text(book.author + ' • Thể loại: ' + (book.categoryName || '—'));
        $('#res-isbn').text(book.isbn13);
        $('#res-sku').text(book.sku);
        $('#res-location').text(book.shelfLocation);
        $('#res-stock').text(book.stockQuantity + ' cuốn');
        $('#res-min-stock').text(book.minStockLevel + ' cuốn');
        $('#res-price').text(formatCurrency(book.unitPrice));
        $locationInput.val(book.shelfLocation);

        const $badge = $('#res-stock-badge').removeClass('badge-danger badge-warning badge-success');
        if (book.stockQuantity <= 0) {
            $badge.addClass('badge-danger').text('Hết hàng');
        } else if (book.stockQuantity <= book.minStockLevel) {
            $badge.addClass('badge-warning').text('Sắp hết hàng (<= ' + book.minStockLevel + ')');
        } else {
            $badge.addClass('badge-success').text('Ổn định');
        }

        $resultCard.removeClass('hidden');
    }

    function renderAutocompleteList(list) {
        $autocompleteList.empty();
        if (!list.length) {
            $autocompleteList.addClass('hidden');
            return;
        }
        list.forEach(function (book) {
            const $li = $('<li role="option"></li>');
            const $btn = $('<button type="button" class="autocomplete-item"></button>');
            const $left = $('<div></div>');
            $left.append($('<strong></strong>').text(book.title));
            $left.append($('<div style="font-size:0.8rem;color:#475569;" class="mono"></div>')
                .text(book.isbn13 + ' • ' + book.sku + ' • ' + book.author));
            const $right = $('<div style="text-align:right;white-space:nowrap;"></div>');
            $right.append($('<span class="badge badge-neutral mono"></span>').text(book.shelfLocation));
            $right.append(' ');
            $right.append($('<span class="badge"></span>')
                .addClass(stockBadgeClass(book))
                .text('Tồn: ' + book.stockQuantity));

            $btn.append($left).append($right);
            $btn.on('click', function () {
                $isbnInput.val(book.isbn13);
                hideAutocomplete();
                renderBook(book);
                showStatus('success', 'Đã chọn đầu sách "' + book.title + '" — Kệ ' + book.shelfLocation + '.');
            });
            $li.append($btn);
            $autocompleteList.append($li);
        });
        $autocompleteList.removeClass('hidden');
    }

    function lookupByIsbn(isbn) {
        const cleaned = (isbn || '').replace(/[\s-]+/g, '').trim();
        if (!cleaned) {
            showStatus('error', 'Vui lòng nhập hoặc quét mã ISBN-13.');
            return;
        }
        hideAutocomplete();
        abortLookup();
        showStatus('info', 'Đang tra cứu mã ISBN ' + cleaned + '...');

        lookupXhr = $.ajax({
            url: '/ajax/books/lookup',
            method: 'GET',
            data: { isbn: cleaned }
        });
        lookupXhr
            .done(function (res) {
                if (res && res.success && res.data) {
                    renderBook(res.data);
                    showStatus('success', 'Tìm thấy đầu sách tại kệ ' + res.data.shelfLocation + ' (tồn ' + res.data.stockQuantity + ' cuốn).');
                }
            })
            .fail(function (xhr, textStatus) {
                if (textStatus === 'abort') return;
                $resultCard.addClass('hidden');
                showStatus('error', extractAjaxError(xhr, 'Không tìm thấy đầu sách tương ứng.'));
            })
            .always(function () {
                lookupXhr = null;
            });
    }

    function searchByKeywordOnSubmit(keyword) {
        const trimmed = String(keyword || '').trim();
        hideAutocomplete();
        abortLookup();
        showStatus('info', 'Đang tìm kiếm đầu sách cho từ khóa "' + trimmed + '"...');

        lookupXhr = $.ajax({
            url: '/ajax/books/search',
            method: 'GET',
            data: { q: trimmed }
        });
        lookupXhr
            .done(function (res) {
                const list = (res && res.data) ? res.data : [];
                if (list.length === 1) {
                    hideAutocomplete();
                    renderBook(list[0]);
                    showStatus('success', 'Tìm thấy đầu sách "' + list[0].title + '" tại kệ ' + list[0].shelfLocation + ' (tồn ' + list[0].stockQuantity + ' cuốn).');
                } else if (list.length > 1) {
                    renderAutocompleteList(list);
                    showStatus('info', 'Tìm thấy ' + list.length + ' đầu sách — chọn một đầu sách bên dưới.');
                } else {
                    hideAutocomplete();
                    $resultCard.addClass('hidden');
                    showStatus('error', 'Không tìm thấy đầu sách phù hợp với từ khóa: ' + trimmed);
                }
            })
            .fail(function (xhr, textStatus) {
                if (textStatus === 'abort') return;
                hideAutocomplete();
                $resultCard.addClass('hidden');
                showStatus('error', extractAjaxError(xhr, 'Không thể tìm kiếm đầu sách.'));
            })
            .always(function () {
                lookupXhr = null;
            });
    }

    function handleQuerySubmit(rawValue) {
        const trimmed = String(rawValue || '').trim();
        if (!trimmed) {
            hideAutocomplete();
            abortLookup();
            $resultCard.addClass('hidden');
            showStatus('error', 'Vui lòng nhập mã ISBN-13 hoặc từ khóa tìm kiếm (tên sách, tác giả, SKU).');
            return;
        }
        if (isLikelyIsbn13(trimmed)) {
            lookupByIsbn(trimmed);
        } else {
            searchByKeywordOnSubmit(trimmed);
        }
    }

    function runAutocomplete(keyword) {
        const trimmed = (keyword || '').trim();
        if (trimmed.length < 2) {
            hideAutocomplete();
            return;
        }
        if (autocompleteXhr) {
            autocompleteXhr.abort();
        }
        autocompleteXhr = $.ajax({
            url: '/ajax/books/search',
            method: 'GET',
            data: { q: trimmed }
        });
        autocompleteXhr
            .done(function (res) {
                const list = (res && res.data) ? res.data : [];
                renderAutocompleteList(list);
            })
            .fail(function (xhr, textStatus) {
                if (textStatus === 'abort') return;
                $autocompleteList.addClass('hidden').empty();
                if (xhr.status === 401 || xhr.status === 403) {
                    showStatus('error', SESSION_EXPIRED_MSG);
                }
            })
            .always(function () {
                autocompleteXhr = null;
            });
    }

    // Debounced autocomplete on typing
    $isbnInput.on('input', function () {
        const val = $(this).val();
        clearTimeout(debounceTimer);
        debounceTimer = setTimeout(function () {
            runAutocomplete(val);
        }, 300);
    });

    // Barcode scanner or Enter press (IME-safe)
    $isbnInput.on('keydown', function (e) {
        if (e.key === 'Enter' && !(e.originalEvent && e.originalEvent.isComposing)) {
            e.preventDefault();
            handleQuerySubmit($(this).val());
        } else if (e.key === 'Escape') {
            hideAutocomplete();
        }
    });

    $('#isbn-lookup-form').on('submit', function (e) {
        e.preventDefault();
        handleQuerySubmit($isbnInput.val());
    });

    $('#btn-clear').on('click', function () {
        abortLookup();
        hideAutocomplete();
        $isbnInput.val('').trigger('focus');
        $resultCard.addClass('hidden');
        $status.addClass('hidden');
    });

    // Click any low-stock book row to inspect immediately
    $(document).on('click', '.btn-link-isbn', function () {
        const isbn = $(this).attr('data-isbn') || '';
        $isbnInput.val(isbn);
        lookupByIsbn(isbn);
    });

    // Update shelf location via AJAX PATCH with X-CSRF-TOKEN header
    $('#location-update-form').on('submit', function (e) {
        e.preventDefault();
        const bookId = $bookIdInput.val();
        const newLocation = ($locationInput.val() || '').trim();
        if (!bookId || !newLocation) {
            showStatus('error', 'Vui lòng nhập mã vị trí kệ hợp lệ.');
            return;
        }

        const $btn = $('#btn-save-location').prop('disabled', true).text('Đang lưu...');
        const headers = {};
        headers[csrfHeader] = csrfToken;

        $.ajax({
            url: '/ajax/books/' + encodeURIComponent(bookId) + '/location',
            method: 'PATCH',
            contentType: 'application/json',
            headers: headers,
            data: JSON.stringify({ shelfLocation: newLocation })
        })
            .done(function (res) {
                if (res && res.success && res.data) {
                    renderBook(res.data);
                    $('.low-stock-shelf[data-book-id="' + res.data.id + '"]').text(res.data.shelfLocation);
                    showStatus('success', 'Đã cập nhật vị trí kệ thành công: ' + res.data.shelfLocation);
                }
            })
            .fail(function (xhr) {
                showStatus('error', extractAjaxError(xhr, 'Không thể cập nhật vị trí kệ.'));
            })
            .always(function () {
                $btn.prop('disabled', false).text('Lưu vị trí kệ');
            });
    });

    $(document).on('click', function (e) {
        if (!$(e.target).closest('.autocomplete-box').length) {
            hideAutocomplete();
        }
    });
});
