// app.js - Customer Menu & Ordering Logic for Amruth Bar & Restaurant

// 1. Menu Database (will be loaded dynamically)
let MENU_DATA = [];

// 2. State Management
let cart = [];
let currentCategory = 'all';
let tableNumber = 'Takeaway';
let selectedPaymentMethod = 'upi'; // 'upi' or 'cash'

// Broadcast channel for cross-tab communication
const orderChannel = new BroadcastChannel('amruth_bar_orders');

// Load menu data from local static file first, then fall back to the backend API
async function loadMenuData() {
  const menuSources = ['./menu.json', '/api/menu'];

  for (const source of menuSources) {
    try {
      const response = await fetch(source, { cache: 'no-store' });
      if (!response.ok) continue;

      const data = await response.json();
      if (Array.isArray(data) && data.length > 0) {
        MENU_DATA = data;
        return;
      }
    } catch (error) {
      console.warn(`Menu load failed from ${source}:`, error);
    }
  }

  console.error('Failed to load menu data from all sources.');
  if (typeof showToast === 'function') {
    showToast('Unable to load menu items.');
  }
}

// 3. Initialization
document.addEventListener('DOMContentLoaded', async () => {
  detectTable();
  loadCartFromSession();
  await loadMenuData();
  setupEventListeners();
  renderMenu();
  updateCartUI();
});

// Detect Table Number from URL
function detectTable() {
  const urlParams = new URLSearchParams(window.location.search);
  const table = urlParams.get('table');
  if (table) {
    tableNumber = table;
    const tableBadge = document.getElementById('table-badge');
    if (tableBadge) {
      tableBadge.innerHTML = `<span>Table</span> ${tableNumber}`;
    }
  }
}

// Save & Load Cart
function saveCartToSession() {
  localStorage.setItem('amruth_cart', JSON.stringify(cart));
}

function loadCartFromSession() {
  const stored = localStorage.getItem('amruth_cart');
  if (stored) {
    cart = JSON.parse(stored);
  }
}

// 4. Rendering Functions
function renderMenu() {
  const menuContainer = document.getElementById('menu-container');
  if (!menuContainer) return;

  menuContainer.innerHTML = '';

  const categories = currentCategory === 'all'
    ? ['whiskey', 'vodka', 'beer-wine', 'cocktails', 'starters']
    : [currentCategory];

  categories.forEach(cat => {
    const items = MENU_DATA.filter(item => item.category === cat);
    if (items.length === 0) return;

    // Create section title
    const section = document.createElement('div');
    section.className = 'menu-section';

    const title = document.createElement('h2');
    title.className = 'section-title serif-title';
    title.textContent = formatCategoryName(cat);
    section.appendChild(title);

    // Create list
    const list = document.createElement('div');
    list.className = 'menu-list';

    items.forEach(item => {
      const card = createMenuCard(item);
      list.appendChild(card);
    });

    section.appendChild(list);
    menuContainer.appendChild(section);
  });
}

function formatCategoryName(cat) {
  switch (cat) {
    case 'whiskey': return 'Premium Whiskeys';
    case 'vodka': return 'Vodkas & Spirits';
    case 'beer-wine': return 'Beers & Wines';
    case 'cocktails': return 'House Cocktails';
    case 'starters': return 'Bar Bites & Starters';
    default: return cat;
  }
}

function createMenuCard(item) {
  const card = document.createElement('div');
  card.className = 'menu-card';
  card.dataset.id = item.id;

  // Render tags
  let tagsHTML = '';
  if (item.abv) {
    tagsHTML += `<span class="tag-abv">${item.abv} abv</span>`;
  }
  item.tags.forEach(tag => {
    const tagClass = tag === 'premium' || tag === 'signature' ? 'tag-premium' : (item.abv ? 'tag-abv' : 'tag-food');
    tagsHTML += `<span class="${tagClass}">${tag}</span>`;
  });

  // Cart quantity check
  const cartItem = cart.find(c => c.id === item.id);
  const qty = cartItem ? cartItem.qty : 0;

  const actionHTML = qty > 0
    ? `<div class="qty-control">
         <button class="btn-qty decrease" onclick="updateQty('${item.id}', -1)">-</button>
         <span class="qty-val">${qty}</span>
         <button class="btn-qty increase" onclick="updateQty('${item.id}', 1)">+</button>
       </div>`
    : `<button class="btn-add" onclick="addToCart('${item.id}')">
         <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><line x1="12" y1="5" x2="12" y2="19"></line><line x1="5" y1="12" x2="19" y2="12"></line></svg>
         Add
       </button>`;

  card.innerHTML = `
    <div class="item-info">
      <div>
        <div class="item-tags">${tagsHTML}</div>
        <h3 class="item-name">${item.name}</h3>
        <p class="item-desc">${item.description}</p>
      </div>
      <div class="item-price">₹${item.price}</div>
    </div>
    <div class="item-action">
      ${actionHTML}
    </div>
  `;

  return card;
}

// 5. Event Listeners
function setupEventListeners() {
  // Category Tab Clicks
  const tabs = document.querySelectorAll('.category-tab');
  tabs.forEach(tab => {
    tab.addEventListener('click', (e) => {
      tabs.forEach(t => t.classList.remove('active'));
      tab.classList.add('active');
      currentCategory = tab.dataset.category;
      renderMenu();
    });
  });

  // Drawer Toggles
  const btnViewCart = document.getElementById('btn-view-cart');
  const btnCloseDrawer = document.getElementById('btn-close-drawer');
  const overlay = document.getElementById('overlay');

  if (btnViewCart) btnViewCart.addEventListener('click', openCartDrawer);
  if (btnCloseDrawer) btnCloseDrawer.addEventListener('click', closeCartDrawer);
  if (overlay) overlay.addEventListener('click', closeCartDrawer);

  // Checkout Order Button
  const btnPlaceOrder = document.getElementById('btn-place-order');
  if (btnPlaceOrder) {
    btnPlaceOrder.addEventListener('click', placeOrder);
  }
}

// Cart Drawer Opens/Closes
function openCartDrawer() {
  const drawer = document.getElementById('cart-drawer');
  const overlay = document.getElementById('overlay');
  if (drawer && overlay) {
    renderCartDrawerItems();
    // Initialize the payment method view
    setPaymentMethod(selectedPaymentMethod);
    drawer.classList.add('open');
    overlay.classList.add('active');
  }
}

function closeCartDrawer() {
  const drawer = document.getElementById('cart-drawer');
  const overlay = document.getElementById('overlay');
  if (drawer && overlay) {
    drawer.classList.remove('open');
    overlay.classList.remove('active');
  }
}

// 6. Cart Actions
window.addToCart = function (id) {
  const item = MENU_DATA.find(m => m.id === id);
  if (!item) return;

  cart.push({
    id: item.id,
    name: item.name,
    price: item.price,
    qty: 1
  });

  saveCartToSession();
  renderMenu();
  updateCartUI();
  showToast(`${item.name} added to cart`);
};

window.updateQty = function (id, delta) {
  const cartItemIndex = cart.findIndex(c => c.id === id);
  if (cartItemIndex === -1) return;

  cart[cartItemIndex].qty += delta;

  if (cart[cartItemIndex].qty <= 0) {
    const removedName = cart[cartItemIndex].name;
    cart.splice(cartItemIndex, 1);
    showToast(`${removedName} removed`);
  }

  saveCartToSession();
  renderMenu();
  updateCartUI();
  if (document.getElementById('cart-drawer').classList.contains('open')) {
    renderCartDrawerItems();
  }
};

function updateCartUI() {
  const totalCount = cart.reduce((acc, item) => acc + item.qty, 0);
  const totalPrice = cart.reduce((acc, item) => acc + (item.price * item.qty), 0);

  const cartBar = document.getElementById('cart-bar');
  const badge = document.getElementById('cart-badge');
  const totalVal = document.getElementById('cart-total-val');

  if (!cartBar) return;

  if (totalCount > 0) {
    cartBar.style.display = 'flex';
    if (badge) badge.textContent = totalCount;
    if (totalVal) totalVal.textContent = `₹${totalPrice}`;
  } else {
    cartBar.style.display = 'none';
    closeCartDrawer();
  }
}

function renderCartDrawerItems() {
  const list = document.getElementById('cart-items-list');
  const subtotalVal = document.getElementById('cart-subtotal');
  const totalVal = document.getElementById('cart-total');

  if (!list) return;
  list.innerHTML = '';

  let total = 0;

  cart.forEach(item => {
    const itemTotal = item.price * item.qty;
    total += itemTotal;

    const row = document.createElement('div');
    row.className = 'cart-item';
    row.innerHTML = `
      <div class="cart-item-info">
        <div class="cart-item-name">${item.name}</div>
        <div class="cart-item-price">₹${item.price}</div>
      </div>
      <div class="qty-control">
        <button class="btn-qty" onclick="updateQty('${item.id}', -1)">-</button>
        <span class="qty-val">${item.qty}</span>
        <button class="btn-qty" onclick="updateQty('${item.id}', 1)">+</button>
      </div>
    `;
    list.appendChild(row);
  });

  if (subtotalVal) subtotalVal.textContent = `₹${total}`;
  if (totalVal) totalVal.textContent = `₹${total}`;
}

// 7. Order Placement & Payment selection
window.setPaymentMethod = function (method) {
  selectedPaymentMethod = method;
  const upiBtn = document.getElementById('pay-select-upi');
  const cashBtn = document.getElementById('pay-select-cash');
  const qrContainer = document.getElementById('drawer-upi-qr-container');

  if (upiBtn && cashBtn) {
    if (method === 'upi') {
      upiBtn.classList.add('active');
      upiBtn.style.borderColor = 'var(--accent-gold)';
      upiBtn.style.background = 'rgba(212, 175, 55, 0.08)';
      upiBtn.style.color = 'var(--accent-gold)';

      cashBtn.classList.remove('active');
      cashBtn.style.borderColor = 'var(--border-subtle)';
      cashBtn.style.background = 'var(--bg-secondary)';
      cashBtn.style.color = 'inherit';

      // Calculate total and display QR code directly in the drawer
      const totalPrice = cart.reduce((acc, item) => acc + (item.price * item.qty), 0);
      const upiUrl = `upi://pay?pa=amruthbar@ybl&pn=Amruth%20Bar%20and%20Restaurant&am=${totalPrice}&cu=INR&tn=Table%20${tableNumber}%20Order`;
      const qrApiUrl = `https://api.qrserver.com/v1/create-qr-code/?size=140x140&data=${encodeURIComponent(upiUrl)}&color=0a0a0c`;

      const qrImg = document.getElementById('drawer-upi-qr');
      const qrAmount = document.getElementById('drawer-upi-amount');
      if (qrImg) qrImg.src = qrApiUrl;
      if (qrAmount) qrAmount.textContent = totalPrice;
      if (qrContainer) qrContainer.style.display = 'block';
    } else {
      cashBtn.classList.add('active');
      cashBtn.style.borderColor = 'var(--accent-gold)';
      cashBtn.style.background = 'rgba(212, 175, 55, 0.08)';
      cashBtn.style.color = 'var(--accent-gold)';

      upiBtn.classList.remove('active');
      upiBtn.style.borderColor = 'var(--border-subtle)';
      upiBtn.style.background = 'var(--bg-secondary)';
      upiBtn.style.color = 'inherit';

      if (qrContainer) qrContainer.style.display = 'none';
    }
  }
};

function placeOrder() {
  if (cart.length === 0) return;

  const totalPrice = cart.reduce((acc, item) => acc + (item.price * item.qty), 0);

  // Format order payload
  const order = {
    id: 'ord_' + Date.now(),
    table: tableNumber,
    items: [...cart],
    total: totalPrice,
    time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    status: 'pending',
    paymentMethod: selectedPaymentMethod,
    paymentStatus: selectedPaymentMethod === 'upi' ? 'paid' : 'unpaid'
  };

  // Submit order directly since QR payment is done inline
  submitOrderToServer(order);
}

function submitOrderToServer(order) {
  const btn = document.getElementById('btn-place-order');
  if (btn) {
    btn.disabled = true;
    btn.textContent = 'Sending Order...';
  }

  fetch('/api/orders', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json'
    },
    body: JSON.stringify(order)
  })
    .then(res => res.json())
    .then(data => {
      if (data.success) {
        // Clear cart
        cart = [];
        saveCartToSession();
        renderMenu();
        updateCartUI();
        closeCartDrawer();

        // Success feedback
        showSuccessModal(order.id);
      } else {
        alert('Order failed to send. Please call a waiter.');
      }
    })
    .catch(err => {
      console.error('Failed to submit order:', err);
      alert('Server unreachable. Please check your network connection.');
    })
    .finally(() => {
      if (btn) {
        btn.disabled = false;
        btn.innerHTML = `
        Confirm & Send Order
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><line x1="22" y1="2" x2="11" y2="13"></line><polygon points="22 2 15 22 11 13 2 9 22 2"></polygon></svg>
      `;
      }
    });
}

function showSuccessModal(orderId) {
  // Create modular modal
  const modal = document.createElement('div');
  modal.className = 'overlay active';
  modal.id = 'success-modal';

  const dialog = document.createElement('div');
  dialog.style.cssText = `
    position: fixed;
    top: 50%;
    left: 50%;
    transform: translate(-50%, -50%);
    width: 90%;
    max-width: 400px;
    background: var(--bg-secondary);
    border: 1px solid var(--accent-gold);
    border-radius: var(--border-radius-lg);
    padding: 30px 24px;
    text-align: center;
    z-index: 500;
    box-shadow: var(--shadow-gold);
  `;

  dialog.innerHTML = `
    <div style="font-size: 50px; color: var(--success); margin-bottom: 16px;">✓</div>
    <h2 class="serif-title" style="margin-bottom: 12px; font-size: 24px;">Order Placed!</h2>
    <p style="font-size: 14px; color: var(--text-secondary); margin-bottom: 24px; line-height: 1.5;">
      Your order has been sent to the kitchen for Table <strong style="color: var(--accent-gold);">${tableNumber}</strong>. It will be served shortly!
    </p>
    <button id="btn-success-close" class="btn-add" style="margin: 0 auto; padding: 12px 30px;">Great, Thanks</button>
  `;

  modal.appendChild(dialog);
  document.body.appendChild(modal);

  document.getElementById('btn-success-close').addEventListener('click', () => {
    modal.remove();
  });
}

// 8. Toast Helper
function showToast(msg) {
  let toast = document.getElementById('toast');
  if (!toast) {
    toast = document.createElement('div');
    toast.id = 'toast';
    toast.className = 'toast';
    toast.innerHTML = `
      <span class="toast-icon">★</span>
      <span id="toast-text"></span>
    `;
    document.body.appendChild(toast);
  }

  document.getElementById('toast-text').textContent = msg;
  toast.classList.add('show');

  setTimeout(() => {
    toast.classList.remove('show');
  }, 2500);
}
