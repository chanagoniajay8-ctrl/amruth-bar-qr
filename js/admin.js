/* admin.js – Handles product management UI for admin page */

// Reuse showToast from app.js if available; otherwise define a simple fallback
if (typeof showToast !== 'function') {
  window.showToast = function (msg) {
    alert(msg);
  };
}

async function loadMenuData() {
  const menuSources = ['./menu.json', apiUrl('/api/menu')];

  for (const source of menuSources) {
    try {
      const res = await fetch(source, { cache: 'no-store' });
      if (!res.ok) continue;
      const data = await res.json();
      if (Array.isArray(data)) {
        return data;
      }
    } catch (e) {
      console.warn(`Menu load failed from ${source}:`, e);
    }
  }

  console.error('Could not load menu from any source.');
  showToast('Could not load menu');
  return [];
}

function renderProductTable(menu) {
  const tbody = document.querySelector('#product-table tbody');
  if (!tbody) return;
  tbody.innerHTML = '';
  menu.forEach(item => {
    const tr = document.createElement('tr');
    tr.innerHTML = `
      <td>${item.name}</td>
      <td>₹${item.price}</td>
      <td>${item.category}</td>
      <td>${item.available === false ? '❌ Out of stock' : '✅ In stock'}</td>
      <td style="display:flex;gap:6px;">
        <button class="btn-add" onclick="editProduct('${item.id}')" style="padding:4px 8px;font-size:12px;">Edit</button>
        <button class="btn-add" onclick="deleteProduct('${item.id}')" style="padding:4px 8px;font-size:12px;">Delete</button>
        <button class="btn-add" onclick="toggleAvailability('${item.id}')" style="padding:4px 8px;font-size:12px;">Toggle</button>
      </td>
    `;
    tbody.appendChild(tr);
  });
}

async function refreshTable() {
  const menu = await loadMenuData();
  renderProductTable(menu);
}

async function addOrUpdateProduct(event) {
  event.preventDefault();
  const id = document.getElementById('product-id').value;
  const name = document.getElementById('product-name').value.trim();
  const price = document.getElementById('product-price').value;
  const category = document.getElementById('product-category').value.trim();
  const description = document.getElementById('product-description').value.trim();
  const tags = document.getElementById('product-tags').value.split(',').map(t => t.trim()).filter(Boolean);
  const abv = document.getElementById('product-abv').value.trim();

  const payload = { name, price, category, description, tags, abv };

  try {
    if (id) {
      // Update existing product
      const res = await fetch(apiUrl('/api/menu/update'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id, ...payload })
      });
      const data = await res.json();
      if (data.success) {
        showToast('Product updated');
      } else {
        throw new Error(data.error || 'Update failed');
      }
    } else {
      // Add new product
      const res = await fetch(apiUrl('/api/menu'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      const data = await res.json();
      if (data.success) {
        showToast('Product added');
      } else {
        throw new Error(data.error || 'Add failed');
      }
    }
    // Reset form & refresh list
    document.getElementById('product-form').reset();
    document.getElementById('product-id').value = '';
    await refreshTable();
  } catch (err) {
    console.error(err);
    showToast(err.message);
  }
}

async function deleteProduct(id) {
  if (!confirm('Delete this product?')) return;
  try {
    const res = await fetch(apiUrl('/api/menu/delete'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id })
    });
    const data = await res.json();
    if (data.success) {
      showToast('Product deleted');
      await refreshTable();
    } else {
      throw new Error(data.error || 'Delete failed');
    }
  } catch (e) {
    console.error(e);
    showToast(e.message);
  }
}

async function toggleAvailability(id) {
  try {
    const res = await fetch(apiUrl('/api/menu/toggle'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id })
    });
    const data = await res.json();
    if (data.success) {
      showToast('Availability toggled');
      await refreshTable();
    } else {
      throw new Error(data.error || 'Toggle failed');
    }
  } catch (e) {
    console.error(e);
    showToast(e.message);
  }
}

async function editProduct(id) {
  const menu = await loadMenuData();
  const item = menu.find(i => i.id === id);
  if (!item) return;
  // Populate form for editing
  document.getElementById('product-id').value = item.id;
  document.getElementById('product-name').value = item.name;
  document.getElementById('product-price').value = item.price;
  document.getElementById('product-category').value = item.category;
  document.getElementById('product-description').value = item.description;
  document.getElementById('product-tags').value = (item.tags || []).join(', ');
  document.getElementById('product-abv').value = item.abv || '';
}

// Hook up form submit
document.addEventListener('DOMContentLoaded', () => {
  const form = document.getElementById('product-form');
  if (form) form.addEventListener('submit', addOrUpdateProduct);
  refreshTable();
});
