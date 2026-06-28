const http = require('http');
const fs = require('fs');
const path = require('path');
const os = require('os'); // Added for network IP detection
const localtunnel = require('localtunnel'); // Added for public tunnel

const PORT = process.env.PORT || 8002;
const USE_TUNNEL = process.env.USE_TUNNEL === 'true';
let publicUrl = '';
const DATA_FILE = path.join(__dirname, 'orders.json');

// Helper to load orders from orders.json
function loadOrders() {
  try {
    if (fs.existsSync(DATA_FILE)) {
      const data = fs.readFileSync(DATA_FILE, 'utf8');
      return JSON.parse(data || '[]');
    }
  } catch (err) {
    console.error('Error reading orders file:', err);
  }
  return [];
}

// Helper to save orders to orders.json
function saveOrders(orders) {
  try {
    fs.writeFileSync(DATA_FILE, JSON.stringify(orders, null, 2), 'utf8');
  } catch (err) {
    console.error('Error writing orders file:', err);
  }
}

const MENU_FILE = path.join(__dirname, 'menu.json');

// Helper to load menu from menu.json
function loadMenu() {
  try {
    if (fs.existsSync(MENU_FILE)) {
      const data = fs.readFileSync(MENU_FILE, 'utf8');
      return JSON.parse(data || '[]');
    }
  } catch (err) {
    console.error('Error reading menu file:', err);
  }
  return [];
}

// Helper to save menu to menu.json
function saveMenu(menu) {
  try {
    fs.writeFileSync(MENU_FILE, JSON.stringify(menu, null, 2), 'utf8');
  } catch (err) {
    console.error('Error writing menu file:', err);
  }
}

// Helper to parse JSON body from incoming request
function parseJsonBody(req) {
  return new Promise((resolve, reject) => {
    let body = '';
    req.on('data', chunk => { body += chunk.toString(); });
    req.on('end', () => {
      try {
        resolve(JSON.parse(body || '{}'));
      } catch (err) {
        reject(err);
      }
    });
  });
}

// MIME types lookup
const MIME_TYPES = {
  '.html': 'text/html',
  '.css': 'text/css',
  '.js': 'text/javascript',
  '.json': 'application/json',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.gif': 'image/gif',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.wav': 'audio/wav',
  '.mp3': 'audio/mpeg'
};

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://${req.headers.host}`);
  const pathname = url.pathname;

  // Add CORS headers for simplicity
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  if (req.method === 'OPTIONS') {
    res.writeHead(204);
    res.end();
    return;
  }

  // --- API Routes ---

  // 1. GET /api/menu (Retrieve menu products)
  if (pathname === '/api/menu' && req.method === 'GET') {
    const menu = loadMenu();
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify(menu));
    return;
  }

  // 2. POST /api/menu (Add new product)
  if (pathname === '/api/menu' && req.method === 'POST') {
    try {
      const body = await parseJsonBody(req);
      const { name, price, category, description, tags, abv } = body;

      if (!name || !price || !category) {
        res.writeHead(400, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ success: false, error: 'name, price and category are required' }));
        return;
      }

      const menu = loadMenu();
      const newProduct = {
        id: 'p_' + Date.now(),
        name,
        category,
        price: Number(price),
        description: description || '',
        tags: Array.isArray(tags) ? tags : (tags ? tags.split(',').map(t => t.trim()) : []),
        abv: abv || null,
        available: true
      };

      menu.push(newProduct);
      saveMenu(menu);

      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ success: true, product: newProduct }));
    } catch (err) {
      res.writeHead(400, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ success: false, error: 'Bad JSON body' }));
    }
    return;
  }

  // 3. POST /api/menu/delete (Remove product)
  if (pathname === '/api/menu/delete' && req.method === 'POST') {
    try {
      const body = await parseJsonBody(req);
      const { id } = body;

      if (!id) {
        res.writeHead(400, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ success: false, error: 'id is required' }));
        return;
      }

      let menu = loadMenu();
      const initialLength = menu.length;
      menu = menu.filter(item => item.id !== id);

      if (menu.length < initialLength) {
        saveMenu(menu);
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ success: true }));
      } else {
        res.writeHead(404, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ success: false, error: 'Product not found' }));
      }
    } catch (err) {
      res.writeHead(400, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ success: false, error: 'Bad JSON body' }));
    }
    return;
  }

  // 4. POST /api/menu/toggle (Toggle stock availability)
  if (pathname === '/api/menu/toggle' && req.method === 'POST') {
    try {
      const body = await parseJsonBody(req);
      const { id } = body;

      if (!id) {
        res.writeHead(400, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ success: false, error: 'id is required' }));
        return;
      }

      const menu = loadMenu();
      const idx = menu.findIndex(item => item.id === id);

      if (idx !== -1) {
        menu[idx].available = (menu[idx].available === undefined) ? false : !menu[idx].available;
        saveMenu(menu);
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ success: true, available: menu[idx].available }));
      } else {
        res.writeHead(404, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ success: false, error: 'Product not found' }));
      }
    } catch (err) {
      res.writeHead(400, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ success: false, error: 'Bad JSON body' }));
    }
    return;
  }

  // 5. POST /api/menu/update (Edit product)
  if (pathname === '/api/menu/update' && req.method === 'POST') {
    try {
      const body = await parseJsonBody(req);
      const { id, name, price, category, description, tags, abv, available } = body;
      if (!id) {
        res.writeHead(400, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ success: false, error: 'id is required' }));
        return;
      }
      const menu = loadMenu();
      const idx = menu.findIndex(item => item.id === id);
      if (idx === -1) {
        res.writeHead(404, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ success: false, error: 'Product not found' }));
        return;
      }
      // Update fields if provided
      menu[idx] = {
        ...menu[idx],
        name: name ?? menu[idx].name,
        price: price !== undefined ? Number(price) : menu[idx].price,
        category: category ?? menu[idx].category,
        description: description ?? menu[idx].description,
        tags: Array.isArray(tags) ? tags : (tags ? tags.split(',').map(t => t.trim()) : menu[idx].tags),
        abv: abv ?? menu[idx].abv,
        available: available !== undefined ? available : menu[idx].available,
      };
      saveMenu(menu);
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ success: true, product: menu[idx] }));
    } catch (err) {
      res.writeHead(400, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ success: false, error: 'Bad JSON body' }));
    }
    return;
  }

  // 1. GET /api/orders
  if (pathname === '/api/orders' && req.method === 'GET') {
    const orders = loadOrders();
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify(orders));
    return;
  }

  // 2. POST /api/orders (Create new order)
  if (pathname === '/api/orders' && req.method === 'POST') {
    try {
      const order = await parseJsonBody(req);
      if (!order.id || !order.table || !order.items) {
        res.writeHead(400, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ success: false, error: 'Invalid order structure' }));
        return;
      }

      const orders = loadOrders();
      // Avoid duplicates
      if (!orders.some(o => o.id === order.id)) {
        orders.push(order);
        saveOrders(orders);
      }

      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ success: true, order }));
    } catch (err) {
      res.writeHead(400, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ success: false, error: 'Bad JSON body' }));
    }
    return;
  }

  // 3. POST /api/orders/update (Update status of an order)
  if (pathname === '/api/orders/update' && req.method === 'POST') {
    try {
      const body = await parseJsonBody(req);
      const { id, status } = body;

      if (!id || !status) {
        res.writeHead(400, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ success: false, error: 'id and status are required' }));
        return;
      }

      const orders = loadOrders();
      const idx = orders.findIndex(o => o.id === id);

      if (idx !== -1) {
        orders[idx].status = status;
        if (body.paymentStatus) {
          orders[idx].paymentStatus = body.paymentStatus;
        } else if (status === 'completed') {
          orders[idx].paymentStatus = 'paid';
        }
        saveOrders(orders);
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ success: true }));
      } else {
        res.writeHead(404, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ success: false, error: 'Order not found' }));
      }
    } catch (err) {
      res.writeHead(400, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ success: false, error: 'Bad JSON body' }));
    }
    return;
  }

  // 4. POST /api/orders/clear (Clear order list)
  if (pathname === '/api/orders/clear' && req.method === 'POST') {
    saveOrders([]);
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ success: true }));
    return;
  }

  // 6. GET /api/public-url (Expose ngrok public URL)
  if (pathname === '/api/public-url' && req.method === 'GET') {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ url: publicUrl }));
    return;
  }

  // 7. GET /api/local-ip (Return local network IP)
  if (pathname === '/api/local-ip' && req.method === 'GET') {
    const ip = getLocalIPAddress();
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ ip }));
    return;
  }

  // --- Static File Serving ---

  // Clean path to prevent directory traversal
  let safePath = path.normalize(pathname).replace(/^(\.\.[\/\\])+/, '');
  const routeMap = {
    '/dashboard': '/dashboard.html',
    '/dashboard/': '/dashboard.html',
    '/admin': '/admin.html',
    '/admin/': '/admin.html',
    '/qr-generator': '/qr-generator.html',
    '/qr-generator/': '/qr-generator.html',
    '/owner': '/owner.html',
    '/owner/': '/owner.html'
  };

  if (routeMap[safePath]) {
    safePath = routeMap[safePath];
  } else if (safePath === '/' || safePath === '\\') {
    safePath = '/index.html';
  }

  const filePath = path.join(__dirname, safePath);

  fs.stat(filePath, (err, stats) => {
    if (err || !stats.isFile()) {
      res.writeHead(404, { 'Content-Type': 'text/plain' });
      res.end('404 Not Found');
      return;
    }

    const ext = path.extname(filePath).toLowerCase();
    const contentType = MIME_TYPES[ext] || 'application/octet-stream';

    res.writeHead(200, { 'Content-Type': contentType });

    // Stream file contents
    const stream = fs.createReadStream(filePath);
    stream.pipe(res);
  });
});




function getLocalIPAddress(){
  const nets = os.networkInterfaces();
  for (const name of Object.keys(nets)) {
    for (const net of nets[name]) {
      // skip over non-IPv4 and internal (i.e. 127.0.0.1) addresses
      if (net.family === 'IPv4' && !net.internal) {
        return net.address;
      }
    }
  }
  return '127.0.0.1';
}

server.listen(PORT, '0.0.0.0', async () => {
  const localIP = getLocalIPAddress();
  console.log(`Amruth Bar Server running at http://localhost:${PORT}/`);
  console.log(`Local network URL: http://${localIP}:${PORT}/`);

  if (USE_TUNNEL) {
    try {
      const tunnel = await localtunnel({ port: PORT, host: 'https://loca.lt' });
      publicUrl = tunnel.url;
      console.log(`Public URL (localtunnel): ${publicUrl}`);
      tunnel.on('close', () => {
        publicUrl = '';
        console.log('Public tunnel closed');
      });
    } catch (e) {
      console.error('Local tunnel error:', e);
    }
  }
});
