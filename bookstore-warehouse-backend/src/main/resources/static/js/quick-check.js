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

    function hideAutocomplete() {
        clearTimeout(debounceTimer);
        $autocompleteList.addClass('hidden').empty();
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

        const $badge = $('#res-stock-badge').removeClass('badge-danger badge-success');
        if (book.lowStock) {
            $badge.addClass('badge-danger').text('Sắp hết hàng (<= ' + book.minStockLevel + ')');
        } else {
            $badge.addClass('badge-success').text('Tồn kho ổn định');
        }

        $resultCard.removeClass('hidden');
    }

    function lookupByIsbn(isbn) {
        const cleaned = (isbn || '').replace(/[\s-]+/g, '').trim();
        if (!cleaned) {
            showStatus('error', 'Vui lòng nhập hoặc quét mã ISBN-13.');
            return;
        }
        hideAutocomplete();
        showStatus('info', 'Đang tra cứu mã ISBN ' + cleaned + '...');

        $.ajax({
            url: '/ajax/books/lookup',
            method: 'GET',
            data: { isbn: cleaned }
        })
            .done(function (res) {
                if (res && res.success && res.data) {
                    renderBook(res.data);
                    showStatus('success', 'Tìm thấy đầu sách tại kệ ' + res.data.shelfLocation + ' (tồn ' + res.data.stockQuantity + ' cuốn).');
                }
            })
            .fail(function (xhr) {
                $resultCard.addClass('hidden');
                const msg = xhr.responseJSON && xhr.responseJSON.message
                    ? xhr.responseJSON.message
                    : 'Không tìm thấy đầu sách tương ứng.';
                showStatus('error', msg);
            });
    }

    function runAutocomplete(keyword) {
        const trimmed = (keyword || '').trim();
        if (trimmed.length < 2) {
            hideAutocomplete();
            return;
        }
        $.ajax({
            url: '/ajax/books/search',
            method: 'GET',
            data: { q: trimmed }
        }).done(function (res) {
            const list = (res && res.data) ? res.data : [];
            $autocompleteList.empty();
            if (!list.length) {
                hideAutocomplete();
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
                    .addClass(book.lowStock ? 'badge-danger' : 'badge-success')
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
            const val = ($(this).val() || '').trim();
            if (/^[\d\-\s]{10,17}$/.test(val)) {
                lookupByIsbn(val);
            } else {
                runAutocomplete(val);
            }
        } else if (e.key === 'Escape') {
            hideAutocomplete();
        }
    });

    $('#isbn-lookup-form').on('submit', function (e) {
        e.preventDefault();
        lookupByIsbn($isbnInput.val());
    });

    $('#btn-clear').on('click', function () {
        $isbnInput.val('').trigger('focus');
        hideAutocomplete();
        $resultCard.addClass('hidden');
        $status.addClass('hidden');
    });

    // Click any low-stock book row to inspect immediately
    $(document).on('click', '.btn-link-isbn', function () {
        const isbn = $(this).data('isbn');
        $isbnInput.val(isbn);
        lookupByIsbn(String(isbn));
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
                    showStatus('success', 'Đã cập nhật vị trí kệ thành công: ' + res.data.shelfLocation);
                }
            })
            .fail(function (xhr) {
                const msg = xhr.responseJSON && xhr.responseJSON.message
                    ? xhr.responseJSON.message
                    : 'Không thể cập nhật vị trí kệ.';
                showStatus('error', msg);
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
