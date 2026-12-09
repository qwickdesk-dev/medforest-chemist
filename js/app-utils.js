/* ==========================================================================
   MedForest Chemist & Lifestyle - Shared Business & UI Utilities (js/app-utils.js)
   Handles: Cart, Nanded Pincode Lock, Coupons, Auto-Salary, Refill Alerts,
            24/7 Running Ticker & Profile-Click Logout Dropdown
   ========================================================================== */

import { STORE_META, logoutUser } from "./firebase-core.js";

// 1. Toast Notification System
export function showToast(message, type = "success") {
  let toast = document.getElementById("mfGlobalToast");
  if (!toast) {
    toast = document.createElement("div");
    toast.id = "mfGlobalToast";
    toast.className = "mf-toast";
    document.body.appendChild(toast);
  }
  toast.textContent = message;
  toast.className = `mf-toast ${type} show`;
  clearTimeout(window.__mfToastTimer);
  window.__mfToastTimer = setTimeout(() => {
    toast.classList.remove("show");
  }, 3400);
}

// 2. Currency, Date & Discount Formatters
export function formatINR(amount) {
  const num = Number(amount) || 0;
  return "₹" + num.toLocaleString("en-IN", { maximumFractionDigits: 0 });
}

export function calcDiscountPercent(mrp, sellingPrice) {
  const m = Number(mrp) || 0;
  const s = Number(sellingPrice) || 0;
  if (m <= 0 || s >= m) return 0;
  return Math.round(((m - s) / m) * 100);
}

export function todayISO() {
  const d = new Date();
  const offset = d.getTimezoneOffset() * 60000;
  return new Date(d.getTime() - offset).toISOString().split("T")[0];
}

export function currentMonthKey() {
  return todayISO().slice(0, 7); // YYYY-MM
}

export function formatReadableDate(isoOrDate) {
  if (!isoOrDate) return "-";
  const d = typeof isoOrDate === "string" ? new Date(isoOrDate) : isoOrDate.toDate ? isoOrDate.toDate() : new Date(isoOrDate);
  if (isNaN(d.getTime())) return String(isoOrDate);
  return d.toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" });
}

// 3. Nanded City Pincode Validator
export function isNandedPincode(pincode) {
  const clean = String(pincode || "").trim();
  return STORE_META.allowedPincodes.includes(clean);
}

// 4. Persistent Shopping Cart Manager
const CART_KEY = "mf_nanded_cart_v1";

export function getCart() {
  try {
    return JSON.parse(localStorage.getItem(CART_KEY)) || [];
  } catch {
    return [];
  }
}

export function saveCart(items) {
  localStorage.setItem(CART_KEY, JSON.stringify(items));
  syncCartBadges();
}

export function addToCart(product, qty = 1) {
  const cart = getCart();
  const idx = cart.findIndex(item => item.id === product.id);
  if (idx > -1) {
    cart[idx].qty += qty;
  } else {
    cart.push({
      id: product.id,
      name: product.name,
      brand: product.brand || "MedForest Verified",
      category: product.category || "Wellness",
      mrp: Number(product.mrp) || Number(product.price) || 0,
      price: Number(product.price) || Number(product.mrp) || 0,
      imageUrl: product.imageUrl || "",
      qty: qty
    });
  }
  saveCart(cart);
  showToast(`${product.name} added to cart`, "success");
}

export function updateCartQty(productId, delta) {
  let cart = getCart();
  const idx = cart.findIndex(item => item.id === productId);
  if (idx === -1) return;
  cart[idx].qty += delta;
  if (cart[idx].qty <= 0) {
    cart.splice(idx, 1);
  }
  saveCart(cart);
}

export function clearCart() {
  localStorage.removeItem(CART_KEY);
  syncCartBadges();
}

export function getCartTotals(coupon = null) {
  const cart = getCart();
  let mrpTotal = 0;
  let subTotal = 0;
  let count = 0;

  cart.forEach(item => {
    mrpTotal += item.mrp * item.qty;
    subTotal += item.price * item.qty;
    count += item.qty;
  });

  let couponDiscount = 0;
  if (coupon && subTotal >= (Number(coupon.minOrder) || 0)) {
    if (coupon.type === "percent") {
      couponDiscount = Math.round((subTotal * Number(coupon.value)) / 100);
      if (coupon.maxDiscount && couponDiscount > Number(coupon.maxDiscount)) {
        couponDiscount = Number(coupon.maxDiscount);
      }
    } else {
      couponDiscount = Number(coupon.value) || 0;
    }
  }

  const grandTotal = Math.max(0, subTotal - couponDiscount);
  const totalSavings = Math.max(0, mrpTotal - grandTotal);

  return { count, mrpTotal, subTotal, couponDiscount, grandTotal, totalSavings };
}

export function syncCartBadges() {
  const { count } = getCartTotals();
  document.querySelectorAll("[data-cart-count]").forEach(el => {
    el.textContent = count;
  });
}

// 5. WhatsApp Quick Inquiry & Prescription Builder
export function openWhatsAppChat(customMessage) {
  const text = encodeURIComponent(
    customMessage ||
      `Hello MedForest Chemist & Lifestyle Nanded, I would like to share a doctor prescription / check medicine availability.`
  );
  window.open(`https://wa.me/${STORE_META.whatsappNumber}?text=${text}`, "_blank");
}

export function inquireProductOnWhatsApp(product) {
  const msg = `Hello MedForest Chemist Nanded,\nPlease confirm availability & store offer for:\n*Product:* ${product.name}\n*MRP:* ${formatINR(product.mrp)} | *Offer Price:* ${formatINR(product.price)}`;
  openWhatsAppChat(msg);
}

// 6. Staff Auto-Salary & Reimbursement Bucket Calculator
export function calculateStaffPayroll({
  baseSalary = 0,
  presentDays = 0,
  approvedPaidLeaves = 0,
  unpaidLeaves = 0,
  approvedReimbursements = 0,
  workingDaysInMonth = 30
}) {
  const base = Number(baseSalary) || 0;
  const perDayRate = base / workingDaysInMonth;
  const payableDays = Math.min(workingDaysInMonth, (Number(presentDays) || 0) + (Number(approvedPaidLeaves) || 0));
  const earnedBase = Math.round(perDayRate * payableDays);
  const leaveDeduction = Math.round(perDayRate * (Number(unpaidLeaves) || 0));
  const claimsTotal = Math.round(Number(approvedReimbursements) || 0);
  const netPayable = Math.max(0, earnedBase + claimsTotal - leaveDeduction);

  return {
    baseSalary: base,
    perDayRate: Math.round(perDayRate),
    payableDays,
    earnedBase,
    leaveDeduction,
    approvedReimbursements: claimsTotal,
    netPayable
  };
}

// 7. Automatic Regular Medicine Refill Due Checker
export function checkRefillStatus(nextRefillDateISO) {
  if (!nextRefillDateISO) return { status: "scheduled", daysLeft: null, label: "Not Set" };
  const today = new Date(todayISO());
  const due = new Date(nextRefillDateISO);
  const diffDays = Math.ceil((due - today) / (1000 * 60 * 60 * 24));

  if (diffDays < 0) {
    return { status: "overdue", daysLeft: diffDays, label: `Overdue by ${Math.abs(diffDays)} day(s)` };
  }
  if (diffDays <= 3) {
    return { status: "due_soon", daysLeft: diffDays, label: diffDays === 0 ? "Due Today" : `Due in ${diffDays} day(s)` };
  }
  return { status: "ok", daysLeft: diffDays, label: `Due in ${diffDays} days` };
}

// 8. Portal Mobile Sidebar & Profile-Click Logout Dropdown
export function initPortalSidebar() {
  const sidebar = document.getElementById("portalSidebar");
  const overlay = document.getElementById("sidebarOverlay");
  const openBtn = document.getElementById("mobileMenuTrigger");

  if (openBtn && sidebar && overlay) {
    openBtn.addEventListener("click", () => {
      sidebar.classList.add("open");
      overlay.classList.add("active");
    });
    overlay.addEventListener("click", () => {
      sidebar.classList.remove("open");
      overlay.classList.remove("active");
    });
  }

  initPortalProfileDropdown();
}

export function initPortalProfileDropdown() {
  const chip = document.querySelector(".portal-topbar .user-chip");
  if (!chip || chip.dataset.dropdownReady === "1") return;
  chip.dataset.dropdownReady = "1";

  const wrapper = document.createElement("div");
  wrapper.className = "profile-menu-container";
  chip.parentNode.insertBefore(wrapper, chip);
  wrapper.appendChild(chip);

  const isPortalSubdir = /\/(cx|staff|admin)\//.test(window.location.pathname);
  const homeHref = isPortalSubdir ? "../index.html" : "index.html";
  const portalKind = window.location.pathname.includes("/admin/")
    ? "Owner Admin ERP"
    : window.location.pathname.includes("/staff/")
    ? "Staff HR Portal"
    : "Customer Account";

  const menu = document.createElement("div");
  menu.className = "profile-dropdown-menu";
  menu.innerHTML = `
    <div class="profile-dropdown-header">
      <div class="profile-dropdown-title" id="dropdownProfileName">Signed In</div>
      <div class="profile-dropdown-sub">${portalKind}</div>
    </div>
    <a href="${homeHref}" class="profile-dropdown-item">🏠 Public Storefront</a>
    <button type="button" class="profile-dropdown-item logout-action" id="profileDropdownLogoutBtn">
      ⏻ Logout / Switch Account
    </button>
  `;
  wrapper.appendChild(menu);

  chip.addEventListener("click", (e) => {
    e.stopPropagation();
    const nameText = chip.querySelector(".user-chip-name")?.textContent?.trim() || "MedForest User";
    const titleEl = menu.querySelector("#dropdownProfileName");
    if (titleEl) titleEl.textContent = nameText;
    menu.classList.toggle("open");
  });

  menu.querySelector("#profileDropdownLogoutBtn").addEventListener("click", () => {
    logoutUser(homeHref);
  });

  document.addEventListener("click", (e) => {
    if (!wrapper.contains(e.target)) {
      menu.classList.remove("open");
    }
  });
}

// 9. Live "STORE OPEN 24 HOURS" Running Ticker
export function initLiveStoreStatus(elId = "storeLiveStatusText") {
  const target = document.getElementById(elId);
  if (!target) return;
  target.innerHTML =
    `<span class="pulse-dot"></span> STORE OPEN 24 HOURS • Nanded City Delivery (431601–431606) &nbsp;&nbsp;•&nbsp;&nbsp; ` +
    `<span class="pulse-dot"></span> 24/7 Emergency Medicines & WhatsApp Rx Desk: +91 77670 43135 &nbsp;&nbsp;•&nbsp;&nbsp; ` +
    `<span class="pulse-dot"></span> 100% Batch-Verified Medicines & Cold-Chain Storage`;
}

// Capture referral code from URL if present (?ref=MFXXXXXX) & Initialize Shared UI
(function bootstrapSharedUI() {
  const params = new URLSearchParams(window.location.search);
  const ref = params.get("ref");
  if (ref && ref.startsWith("MF")) {
    localStorage.setItem("mf_ref_by", ref.toUpperCase());
  }
  document.addEventListener("DOMContentLoaded", () => {
    syncCartBadges();
    initLiveStoreStatus();
    initPortalProfileDropdown();
  });
})();
