// dashboard.js - Staff Order Dashboard Controller for Amruth Bar & Restaurant

let orders = [];
let soundEnabled = true;
let audioContext = null;

// Initialize Broadcast Channel (fallback/local use)
const orderChannel = new BroadcastChannel('amruth_bar_orders');
orderChannel.addEventListener('message', event => {
  if (event.data && event.data.type === 'orderPlaced') {
    console.info('Received new order broadcast, refreshing dashboard');
    loadOrders();
  }
});

function loadLocalOrders() {
  try {
    const stored = JSON.parse(localStorage.getItem('amruth_offline_orders') || '[]');
    return Array.isArray(stored) ? stored : [];
  } catch (err) {
    console.warn('Failed to load local orders:', err);
    return [];
  }
}

function saveLocalOrders(localOrders) {
  try {
    localStorage.setItem('amruth_offline_orders', JSON.stringify(localOrders));
  } catch (err) {
    console.warn('Failed to save local orders:', err);
  }
}

function mergeOrders(serverOrders, localOrders) {
  const merged = [...serverOrders];
  localOrders.forEach(local => {
    const existingIndex = merged.findIndex(order => order.id === local.id);
    if (existingIndex === -1) {
      merged.push(local);
    } else {
      merged[existingIndex] = { ...merged[existingIndex], ...local };
    }
  });
  return merged;
}

document.addEventListener('DOMContentLoaded', () => {
  loadOrders();
  setupEventListeners();

  // Poll the backend server for updates every 2 seconds
  setInterval(loadOrders, 2000);
});

// Load orders from backend API first, then fall back to local static or offline data
function loadOrders() {
  const localOrders = loadLocalOrders();

  fetch(apiUrl('/api/orders'), { cache: 'no-store' })
    .then(res => {
      if (!res.ok) throw new Error('Server orders unavailable');
      return res.json();
    })
    .then(serverOrders => {
      const mergedOrders = mergeOrders(serverOrders, localOrders);
      const hasNewPending = mergedOrders.some(newOrder => {
        return newOrder.status === 'pending' && !orders.some(o => o.id === newOrder.id);
      });

      orders = mergedOrders;
      calculateStats();
      renderOrders();

      if (hasNewPending) {
        playOrderChime();
      }
    })
    .catch(err => {
      console.warn('Backend orders fetch failed, falling back to static/offline orders:', err);

      fetch('./orders.json', { cache: 'no-store' })
        .then(res => {
          if (!res.ok) throw new Error('Local orders file unavailable');
          return res.json();
        })
        .then(staticOrders => {
          const mergedOrders = mergeOrders(staticOrders, localOrders);
          orders = mergedOrders;
          calculateStats();
          renderOrders();
        })
        .catch(() => {
          orders = localOrders;
          calculateStats();
          renderOrders();
        });
    });
}

// 1. Web Audio API Chime Synthesizer
// Generates a beautiful restaurant-bell double-chime without loading external assets
function playOrderChime() {
  if (!soundEnabled) return;

  try {
    // Lazy initialize AudioContext on first play (bypasses browser autoplay restrictions)
    if (!audioContext) {
      audioContext = new (window.AudioContext || window.webkitAudioContext)();
    }

    if (audioContext.state === 'suspended') {
      audioContext.resume();
    }

    const now = audioContext.currentTime;

    // Tone 1 (Lower chime node)
    const osc1 = audioContext.createOscillator();
    const gain1 = audioContext.createGain();
    osc1.type = 'triangle';
    osc1.frequency.setValueAtTime(880, now); // A5 note
    gain1.gain.setValueAtTime(0, now);
    gain1.gain.linearRampToValueAtTime(0.3, now + 0.02);
    gain1.gain.exponentialRampToValueAtTime(0.001, now + 0.8);

    osc1.connect(gain1);
    gain1.connect(audioContext.destination);

    // Tone 2 (Higher chime node - play slightly delayed)
    const osc2 = audioContext.createOscillator();
    const gain2 = audioContext.createGain();
    osc2.type = 'sine';
    osc2.frequency.setValueAtTime(1318.51, now + 0.1); // E6 note
    gain2.gain.setValueAtTime(0, now + 0.1);
    gain2.gain.linearRampToValueAtTime(0.2, now + 0.12);
    gain2.gain.exponentialRampToValueAtTime(0.001, now + 1.2);

    osc2.connect(gain2);
    gain2.connect(audioContext.destination);

    // Start and stop
    osc1.start(now);
    osc1.stop(now + 0.8);

    osc2.start(now + 0.1);
    osc2.stop(now + 1.2);

  } catch (err) {
    console.warn('Audio chime failed to play: ', err);
  }
}

// 2. Setup Events
function setupEventListeners() {
  // Sound Toggle
  const soundBtn = document.getElementById('sound-toggle');
  if (soundBtn) {
    soundBtn.addEventListener('click', () => {
      soundEnabled = !soundEnabled;

      // Try to initialize audio context on click
      if (soundEnabled && !audioContext) {
        audioContext = new (window.AudioContext || window.webkitAudioContext)();
      }

      const icon = document.getElementById('sound-icon');
      const text = document.getElementById('sound-text');

      if (soundEnabled) {
        icon.textContent = '🔊';
        text.textContent = 'Chime Enabled';
        soundBtn.classList.remove('danger');
        playOrderChime(); // Play test chime
      } else {
        icon.textContent = '🔇';
        text.textContent = 'Chime Muted';
        soundBtn.classList.add('danger');
      }
    });
  }

  // Clear Database button
  const clearBtn = document.getElementById('btn-clear-orders');
  if (clearBtn) {
    clearBtn.addEventListener('click', () => {
      if (confirm('Are you sure you want to clear all order history on the server?')) {
        fetch(apiUrl('/api/orders/clear'), { method: 'POST' })
          .then(res => res.json())
          .then(data => {
            if (data.success) {
              orders = [];
              calculateStats();
              renderOrders();
            }
          })
          .catch(err => console.error('Failed to clear orders on server:', err));
      }
    });
  }
}

// 3. Stats Calculations
function calculateStats() {
  const pendingCount = orders.filter(o => o.status === 'pending').length;
  const preparingCount = orders.filter(o => o.status === 'preparing').length;
  const servedCount = orders.filter(o => o.status === 'served').length;

  // Calculate total revenue from orders that are preparing, served, or completed
  const totalSales = orders
    .filter(o => o.status !== 'cancelled')
    .reduce((sum, o) => sum + o.total, 0);

  document.getElementById('stat-pending').textContent = pendingCount;
  document.getElementById('stat-preparing').textContent = preparingCount;
  document.getElementById('stat-served').textContent = servedCount;
  document.getElementById('stat-sales').textContent = `₹${totalSales}`;
}

// 4. Render Active Orders Board
function renderOrders() {
  const grid = document.getElementById('orders-grid');
  if (!grid) return;

  grid.innerHTML = '';

  // Show active orders (all except completed/closed ones)
  const activeOrders = orders.filter(o => o.status !== 'completed' && o.status !== 'cancelled');

  if (activeOrders.length === 0) {
    grid.innerHTML = `
      <div class="empty-state" style="grid-column: 1 / -1; margin-top: 40px;">
        <div class="empty-icon">🍻</div>
        <h3 style="color: var(--text-primary);">No active orders right now</h3>
        <p style="font-size: 14px; max-width: 320px; line-height: 1.5;">
          Orders placed by customers scanning the table QR codes will instantly pop up here with sound alerts.
        </p>
        <a href="qr-generator.html" class="btn-add" style="margin-top: 10px;">Open QR Generator to Place Order</a>
      </div>
    `;
    return;
  }

  // Sort orders: Pending first, then Preparing, then Served
  activeOrders.sort((a, b) => {
    const statusPriority = { 'pending': 1, 'preparing': 2, 'served': 3 };
    return statusPriority[a.status] - statusPriority[b.status];
  });

  activeOrders.forEach(order => {
    const card = createOrderCard(order);
    grid.appendChild(card);
  });
}

function createOrderCard(order) {
  const card = document.createElement('div');
  card.className = `order-card ${order.status}`;

  // Build items list markup
  let itemsHTML = '';
  order.items.forEach(item => {
    itemsHTML += `
      <div class="order-item-row">
        <span><span class="order-item-qty">${item.qty}x</span> ${item.name}</span>
        <span style="color: var(--text-secondary);">₹${item.price * item.qty}</span>
      </div>
    `;
  });

  // Build Payment Badge Configuration
  let paymentBadgeHTML = '';
  const payMethod = order.paymentMethod || 'cash';
  const payStatus = order.paymentStatus || 'unpaid';

  if (payMethod === 'upi') {
    paymentBadgeHTML = `<span class="payment-status-badge paid">⚡ Paid (UPI)</span>`;
  } else {
    if (payStatus === 'paid') {
      paymentBadgeHTML = `<span class="payment-status-badge paid">💵 Paid (Cash)</span>`;
    } else {
      paymentBadgeHTML = `<span class="payment-status-badge unpaid">💵 Pay Waiter (Cash)</span>`;
    }
  }

  // Build Action Button configuration based on status and payment method
  let actionBtnHTML = '';
  let statusBadgeClass = '';

  if (order.status === 'pending') {
    statusBadgeClass = 'status-pending';
    actionBtnHTML = `
      <button class="btn-action primary" onclick="updateOrderStatus('${order.id}', 'preparing')">
        🍳 Start Preparing
      </button>
    `;
  } else if (order.status === 'preparing') {
    statusBadgeClass = 'status-preparing';
    if (payMethod === 'upi') {
      // UPI is already pre-paid, so serving it directly completes and archives it!
      actionBtnHTML = `
        <button class="btn-action primary" style="background: var(--success); color: white;" onclick="updateOrderStatus('${order.id}', 'completed')">
          🍺 Serve & Archive
        </button>
      `;
    } else {
      // Cash needs to be served first, then collected
      actionBtnHTML = `
        <button class="btn-action primary" style="background: var(--info);" onclick="updateOrderStatus('${order.id}', 'served')">
          🍺 Serve Order
        </button>
      `;
    }
  } else if (order.status === 'served') {
    statusBadgeClass = 'status-served';
    if (payMethod === 'cash') {
      actionBtnHTML = `
        <button class="btn-action primary" style="background: var(--success); color: white;" onclick="updateOrderStatus('${order.id}', 'completed', 'paid')">
          💵 Confirm Cash & Archive
        </button>
      `;
    } else {
      actionBtnHTML = `
        <button class="btn-action primary" style="background: var(--success); color: white;" onclick="updateOrderStatus('${order.id}', 'completed')">
          ✓ Archive Order
        </button>
      `;
    }
  }

  card.innerHTML = `
    <div class="order-card-header">
      <div class="order-table">
        <span>🪑</span> Table ${order.table}
      </div>
      <div class="order-time">${order.time}</div>
    </div>
    
    <div class="order-items">
      ${itemsHTML}
      <div style="border-top: 1px dashed var(--border-subtle); margin-top: 12px; padding-top: 8px; display: flex; justify-content: space-between; font-weight: 700; color: var(--accent-gold);">
        <span>Total Bill</span>
        <span>₹${order.total}</span>
      </div>
    </div>
    
    <div class="order-card-footer">
      <div style="display: flex; flex-direction: column; gap: 6px; align-items: flex-start;">
        <span class="order-status-badge ${statusBadgeClass}">${order.status}</span>
        ${paymentBadgeHTML}
      </div>
      <div style="display: flex; gap: 8px; align-items: flex-end;">
        <button class="btn-action danger" title="Cancel Order" onclick="cancelOrder('${order.id}')">✕</button>
        ${actionBtnHTML}
      </div>
    </div>
  `;

  return card;
}

// Update status and paymentStatus of order on the server
window.updateOrderStatus = function (orderId, newStatus, newPaymentStatus = null) {
  // Optimistic UI update
  const index = orders.findIndex(o => o.id === orderId);
  if (index !== -1) {
    orders[index].status = newStatus;
    if (newPaymentStatus) {
      orders[index].paymentStatus = newPaymentStatus;
    } else if (newStatus === 'completed') {
      orders[index].paymentStatus = 'paid';
    }
    calculateStats();
    renderOrders();
  }

  const body = { id: orderId, status: newStatus };
  if (newPaymentStatus) {
    body.paymentStatus = newPaymentStatus;
  }

  fetch(apiUrl('/api/orders/update'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body)
  })
    .then(res => res.json())
    .then(data => {
      if (!data.success) {
        console.error('Failed to sync status update to server');
        saveLocalOrders(orders);
        loadOrders();
      }
    })
    .catch(err => {
      console.error('Error updating order status:', err);
      saveLocalOrders(orders);
      loadOrders();
    });
};

// Cancel an order on the server
window.cancelOrder = function (orderId) {
  if (confirm('Cancel this order?')) {
    // Optimistic UI update
    const index = orders.findIndex(o => o.id === orderId);
    if (index !== -1) {
      orders[index].status = 'cancelled';
      calculateStats();
      renderOrders();
    }

    fetch(apiUrl('/api/orders/update'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id: orderId, status: 'cancelled' })
    })
      .then(res => res.json())
      .then(data => {
        if (!data.success) {
          console.error('Failed to cancel order on server');
          saveLocalOrders(orders);
          loadOrders();
        }
      })
      .catch(err => {
        console.error('Error cancelling order:', err);
        saveLocalOrders(orders);
        loadOrders();
      });
  }
};
