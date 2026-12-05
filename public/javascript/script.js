(() => {
    "use strict";

    // 1. Bootstrap Form Validation
    const forms = document.querySelectorAll(".needs-validation");
    Array.from(forms).forEach((form) => {
        form.addEventListener(
            "submit",
            (event) => {
                if (!form.checkValidity()) {
                    event.preventDefault();
                    event.stopPropagation();
                }
                form.classList.add("was-validated");
            },
            false
        );
    });

    // 2. Toast Helper
    window.showToast = (message) => {
        const toastEl = document.getElementById("wlToast");
        const toastText = document.getElementById("wlToastText");
        if (!toastEl || !toastText || !window.bootstrap) return;
        toastText.textContent = message;
        const instance = bootstrap.Toast.getOrCreateInstance(toastEl, { delay: 3200 });
        instance.show();
    };

    const initialToast = document.getElementById("initialToastData");
    if (initialToast && initialToast.dataset.message) {
        window.showToast(initialToast.dataset.message);
        const url = new URL(window.location.href);
        url.searchParams.delete("toast");
        window.history.replaceState({}, "", url.pathname + url.search + url.hash);
    }

    // 3. Wishlist (localStorage)
    const SAVED_KEY = "wanderlust_saved_ids";
    const getSavedIds = () => {
        try {
            return JSON.parse(localStorage.getItem(SAVED_KEY) || "[]");
        } catch {
            return [];
        }
    };
    const setSavedIds = (ids) => {
        localStorage.setItem(SAVED_KEY, JSON.stringify(ids));
    };

    const syncSavedUI = () => {
        const saved = getSavedIds();
        const badge = document.getElementById("navSavedCount");
        if (badge) badge.textContent = saved.length;

        document.querySelectorAll(".wishlist-btn[data-id]").forEach((btn) => {
            const id = btn.dataset.id;
            const icon = btn.querySelector("i");
            const isSaved = saved.includes(id);
            btn.classList.toggle("saved", isSaved);
            if (icon) {
                icon.className = isSaved ? "fa-solid fa-heart" : "fa-regular fa-heart";
            }
            btn.setAttribute("aria-pressed", isSaved ? "true" : "false");
        });

        // If on /listings?saved=1, filter cards client-side
        const params = new URLSearchParams(window.location.search);
        if (params.get("saved") === "1") {
            const cols = document.querySelectorAll(".listing-grid-col");
            let visibleCount = 0;
            cols.forEach((col) => {
                const id = col.dataset.listingId;
                const show = saved.includes(id);
                col.classList.toggle("d-none", !show);
                if (show) visibleCount++;
            });
            const emptySavedEl = document.getElementById("savedEmptyState");
            if (emptySavedEl) {
                emptySavedEl.classList.toggle("d-none", visibleCount > 0);
            }
            const countLabel = document.getElementById("listingsCountLabel");
            if (countLabel) {
                countLabel.textContent = `${visibleCount} saved stay${visibleCount === 1 ? "" : "s"}`;
            }
        }
    };

    document.addEventListener("click", (e) => {
        const btn = e.target.closest(".wishlist-btn[data-id]");
        if (!btn) return;
        e.preventDefault();
        e.stopPropagation();

        const id = btn.dataset.id;
        let saved = getSavedIds();
        if (saved.includes(id)) {
            saved = saved.filter((item) => item !== id);
            window.showToast("Removed from your saved stays.");
        } else {
            saved.push(id);
            window.showToast("Saved to your wishlist!");
        }
        setSavedIds(saved);
        syncSavedUI();
    });

    syncSavedUI();

    // 4. Tax Toggle (18% GST) on /listings
    const taxToggle = document.getElementById("taxToggle");
    if (taxToggle) {
        taxToggle.addEventListener("change", () => {
            const includeTax = taxToggle.checked;
            document.querySelectorAll(".listing-price-value").forEach((el) => {
                const base = Number(el.dataset.basePrice);
                if (Number.isNaN(base)) return;
                const displayVal = includeTax ? Math.round(base * 1.18) : base;
                el.textContent = displayVal.toLocaleString("en-IN");
            });
            document.querySelectorAll(".tax-label").forEach((el) => {
                el.textContent = includeTax ? "total incl. 18% taxes" : "night";
            });
        });
    }

    // 5. Image Live Preview on New & Edit forms
    const fileInput = document.getElementById("listingImageFile");
    const urlInput = document.getElementById("listingImageUrl");
    const previewImg = document.getElementById("imagePreviewImg");
    const previewPlaceholder = document.getElementById("imagePreviewPlaceholder");

    const showPreviewSrc = (src) => {
        if (!previewImg) return;
        if (src) {
            previewImg.src = src;
            previewImg.classList.remove("d-none");
            if (previewPlaceholder) previewPlaceholder.classList.add("d-none");
        } else {
            previewImg.classList.add("d-none");
            if (previewPlaceholder) previewPlaceholder.classList.remove("d-none");
        }
    };

    if (fileInput) {
        fileInput.addEventListener("change", () => {
            const file = fileInput.files && fileInput.files[0];
            if (file) {
                const reader = new FileReader();
                reader.onload = (ev) => showPreviewSrc(ev.target.result);
                reader.readAsDataURL(file);
            }
        });
    }

    if (urlInput) {
        urlInput.addEventListener("input", () => {
            if (fileInput && fileInput.files && fileInput.files.length > 0) return;
            showPreviewSrc(urlInput.value.trim());
        });
    }

    // 6. Booking Price Estimator on Show Page
    const checkInInput = document.getElementById("checkInDate");
    const checkOutInput = document.getElementById("checkOutDate");
    const bookingCard = document.getElementById("bookingCalculator");

    if (bookingCard && checkInInput && checkOutInput) {
        const nightlyRate = Number(bookingCard.dataset.price || 0);
        const nightsLabel = document.getElementById("calcNightsLabel");
        const subtotalEl = document.getElementById("calcSubtotal");
        const taxEl = document.getElementById("calcTax");
        const totalEl = document.getElementById("calcTotal");
        const modalSummary = document.getElementById("bookingModalSummary");

        // Set default dates (tomorrow + 3 nights)
        const today = new Date();
        const tomorrow = new Date(today);
        tomorrow.setDate(today.getDate() + 1);
        const checkout = new Date(tomorrow);
        checkout.setDate(tomorrow.getDate() + 3);

        const toDateStr = (d) => d.toISOString().split("T")[0];
        checkInInput.min = toDateStr(today);
        checkInInput.value = toDateStr(tomorrow);
        checkOutInput.min = toDateStr(tomorrow);
        checkOutInput.value = toDateStr(checkout);

        const updateCalc = () => {
            const d1 = new Date(checkInInput.value);
            const d2 = new Date(checkOutInput.value);
            let nights = Math.round((d2 - d1) / (1000 * 60 * 60 * 24));
            if (Number.isNaN(nights) || nights < 1) {
                nights = 1;
                const nextDay = new Date(d1);
                if (!Number.isNaN(nextDay.getTime())) {
                    nextDay.setDate(nextDay.getDate() + 1);
                    checkOutInput.value = toDateStr(nextDay);
                }
            }
            const subtotal = nightlyRate * nights;
            const gst = Math.round(subtotal * 0.18);
            const total = subtotal + gst;

            if (nightsLabel) nightsLabel.textContent = `₹${nightlyRate.toLocaleString("en-IN")} × ${nights} night${nights > 1 ? "s" : ""}`;
            if (subtotalEl) subtotalEl.textContent = `₹${subtotal.toLocaleString("en-IN")}`;
            if (taxEl) taxEl.textContent = `₹${gst.toLocaleString("en-IN")}`;
            if (totalEl) totalEl.textContent = `₹${total.toLocaleString("en-IN")}`;
            if (modalSummary) {
                modalSummary.textContent = `${nights} night${nights > 1 ? "s" : ""} (${checkInInput.value} to ${checkOutInput.value}) — Total ₹${total.toLocaleString("en-IN")} incl. taxes`;
            }
        };

        checkInInput.addEventListener("change", () => {
            const d1 = new Date(checkInInput.value);
            if (!Number.isNaN(d1.getTime())) {
                const minOut = new Date(d1);
                minOut.setDate(minOut.getDate() + 1);
                checkOutInput.min = toDateStr(minOut);
                if (new Date(checkOutInput.value) <= d1) {
                    checkOutInput.value = toDateStr(minOut);
                }
            }
            updateCalc();
        });
        checkOutInput.addEventListener("change", updateCalc);
        updateCalc();
    }

    // 7. Share Link Button
    const shareBtn = document.getElementById("shareListingBtn");
    if (shareBtn) {
        shareBtn.addEventListener("click", async () => {
            try {
                await navigator.clipboard.writeText(window.location.href);
                window.showToast("Listing link copied to clipboard!");
            } catch {
                window.showToast("Copy the URL from your address bar to share.");
            }
        });
    }
})();
